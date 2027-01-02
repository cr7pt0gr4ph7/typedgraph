import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { buildCodeLayer, DEFAULT_SCHEMA_FOLDER, Graph, langOfFile, noteFormat, pathResolver, rstLabels, rstRefs, scanAnnotations, splitTarget, trackTypeAliases, upsertCodeNode, type Annotation, type NoteInput, type NoteScope, type RstRefs } from '@typedgraph/core';
import { isNotePath, listFiles, listNotes, parseYaml, readNote } from '@typedgraph/node-vault';

const MAX_SOURCE_BYTES = 1_500_000;

export interface IndexOptions {
  /** Absolute path of the workspace folder; node ids are paths relative to it. */
  workspace: string;
  /** Folders relative to the workspace folder; `.` or empty means the whole folder. */
  roots: string[];
  /** Folder names skipped at any depth, in addition to dot folders. */
  ignore: string[];
  /** Index `.adoc` and `.asciidoc` files as notes beside Markdown; on by default. */
  asciidoc?: boolean;
  /** Index `.rst` files as notes beside Markdown; on by default. */
  rst?: boolean;
  /** Also read links in frontmatter properties as edges; on when inverse edges are written to frontmatter. */
  frontmatterEdges?: boolean;
  /** Schema folder whose type aliases relabel notes to the primary type; default `Types/`. */
  schemaFolder?: string;
}

const clean = (p: string): string => posix.normalize(p.replace(/\\/g, '/')).replace(/^\.\/?/, '').replace(/\/+$/, '');

/**
 * The typed graph of a workspace: markdown notes plus the derived code layer
 * from annotated source files, kept current per file. Read-only: the index
 * itself never writes into the indexed folders.
 */
// @tg: implements:: [[vscode#Workspace index]] {since: "2026-10-04"}
// @lat: [[vscode#Workspace index]]
// @tg: implements:: [[openspec:vscode-extension#Index the workspace in process]]
export class WorkspaceIndex {
  private readonly current: Graph;
  private readonly notes = new Set<string>();
  private readonly sources = new Map<string, string>();
  private readonly annotations = new Map<string, Annotation[]>();
  private inserted = new Set<string>();
  private readonly roots: string[];
  private readonly asciidoc: boolean;
  private readonly rst: boolean;
  private readonly scope: NoteScope;
  /** The `.rst` notes as read, with the labels they define: their links depend on the other notes. */
  private readonly rstNotes = new Map<string, { note: NoteInput; labels: string }>();
  private refs: RstRefs | null = null;

  constructor(private readonly opts: IndexOptions) {
    this.asciidoc = opts.asciidoc ?? true;
    this.roots = [...new Set((opts.roots.length ? opts.roots : ['.']).map(clean))];
    this.rst = opts.rst ?? true;
    this.scope = this.rst ? 'cli' : 'shared';
    this.current = new Graph(pathResolver(() => this.notes, this.scope), (link, sub) => (this.inserted.has(`${link}#${sub}`) ? `${link}#${sub}` : null), { parseYaml, noteScope: this.scope, frontmatterEdges: opts.frontmatterEdges ?? false });
    trackTypeAliases(this.current, () => opts.schemaFolder ?? DEFAULT_SCHEMA_FOLDER);
  }

  /**
   * The graph of the files read so far. The links of the `.rst` notes are looked up again here when a note, a label or a
   * `conf.py` came or went, so many changes in a row, such as a checkout, cost one pass.
   */
  // @tg: implements:: [[openspec:vscode-extension#reStructuredText notes]]
  get graph(): Graph {
    if (!this.refs && this.rstNotes.size) {
      this.refs = rstRefs([...this.notes].map((path) => ({ path, text: this.rstNotes.get(path)?.note.text ?? '' })), (folder) => existsSync(join(this.opts.workspace, folder, 'conf.py')));
      for (const { note } of this.rstNotes.values()) this.current.upsertNote({ ...note, refs: this.refs });
    }
    return this.current;
  }

  /** True when a workspace-relative path lies under a root and outside dot and ignored folders. */
  // @tg: implements:: [[openspec:vscode-extension#Configurable roots]]
  accepts(path: string): boolean {
    const p = clean(path);
    const inRoot = this.roots.some((r) => r === '' || p === r || p.startsWith(`${r}/`));
    return inRoot && !p.split('/').some((seg) => seg.startsWith('.') || this.opts.ignore.includes(seg));
  }

  // @tg: implements:: [[openspec:vscode-extension#Configurable roots]]
  async load(): Promise<void> {
    const seenMd = new Set<string>();
    const seenSrc = new Set<string>();
    for (const root of this.roots) {
      const dir = join(this.opts.workspace, root);
      const prefix = root === '' ? '' : `${root}/`;
      for (const f of await listNotes(dir, { ignore: this.opts.ignore, asciidoc: this.asciidoc, rst: this.rst }).catch(() => [])) seenMd.add(prefix + f.path);
      const src = await listFiles(dir, { ignore: this.opts.ignore, accept: (n) => langOfFile(n) !== null, maxBytes: MAX_SOURCE_BYTES }).catch(() => []);
      for (const f of src) seenSrc.add(prefix + f.path);
    }
    for (const path of seenMd) this.notes.add(path);
    for (const path of seenMd) await this.readMarkdown(path);
    for (const path of seenSrc) await this.readSource(path, false);
    this.rebuildCode();
  }

  /** A file changed or was created; removes it when it no longer exists. */
  async update(path: string): Promise<void> {
    const p = clean(path);
    // The root of a Sphinx project, where `/` in a `:doc:` starts.
    if (posix.basename(p) === 'conf.py') this.refs = null;
    if (!this.accepts(p)) return;
    const exists = await stat(join(this.opts.workspace, p)).then((s) => s.isFile(), () => false);
    if (!exists) return this.remove(p);
    if (isNotePath(p, [], this.asciidoc, this.rst)) {
      if (!this.notes.has(p)) this.refs = null;
      this.notes.add(p);
      await this.readMarkdown(p);
    } else if (langOfFile(p)) {
      await this.readSource(p, true);
    }
  }

  remove(path: string): void {
    const p = clean(path);
    if (posix.basename(p) === 'conf.py') this.refs = null;
    if (this.notes.has(p)) this.drop(p);
    else if (this.sources.delete(p)) {
      this.annotations.delete(p);
      this.rebuildCode();
    }
  }

  /** Annotations written in one source file. */
  annotationsIn(path: string): Annotation[] {
    return this.annotations.get(path) ?? [];
  }

  /** Every annotation edge whose link resolves to the given note, with where it was written. */
  // @tg: implements:: [[openspec:vscode-extension#Backlinks for source files]]
  annotationsTargeting(notePath: string): { file: string; line: number; target: string }[] {
    const out: { file: string; line: number; target: string }[] = [];
    for (const [file, list] of this.annotations) {
      for (const a of list) {
        for (const e of a.edges) {
          if (this.graph.resolveLink(splitTarget(e.target).file, file) === notePath) out.push({ file, line: a.line, target: e.target });
        }
      }
    }
    return out;
  }

  isNote(path: string): boolean {
    return this.notes.has(path);
  }

  isSource(path: string): boolean {
    return this.sources.has(path);
  }

  private async readMarkdown(path: string): Promise<void> {
    try {
      const { note } = await readNote(this.opts.workspace, path);
      if (noteFormat(path) === 'rst') {
        const labels = rstLabels(note.text).join('\n');
        if (this.rstNotes.get(path)?.labels !== labels) this.refs = null;
        this.rstNotes.set(path, { note, labels });
        // Without refs every `.rst` note is read again when the graph is next asked for.
        if (!this.refs) return;
        note.refs = this.refs;
      }
      this.current.upsertNote(note);
    } catch {
      this.drop(path);
    }
  }

  private drop(path: string): void {
    this.notes.delete(path);
    this.rstNotes.delete(path);
    this.refs = null;
    this.current.removeNote(path);
  }

  private async readSource(path: string, rebuild: boolean): Promise<void> {
    try {
      const text = await readFile(join(this.opts.workspace, path), 'utf8');
      this.sources.set(path, text);
      this.annotations.set(path, scanAnnotations(path, text, this.scope).annotations);
      if (rebuild) this.rebuildCode();
    } catch {
      this.sources.delete(path);
      this.annotations.delete(path);
    }
  }

  /** Recompute the derived code nodes from the cached source texts and sync the graph with them. */
  private rebuildCode(): void {
    const layer = buildCodeLayer([...this.sources].map(([path, text]) => ({ path, text })), 'annotated', (target, source) => this.current.resolveLink(splitTarget(target).file, source), [], undefined, this.scope);
    const next = new Set(layer.nodes.map((n) => n.path));
    for (const path of this.inserted) if (!next.has(path)) this.current.removeNote(path);
    this.inserted = next;
    for (const n of layer.nodes) upsertCodeNode(this.current, n);
  }
}
