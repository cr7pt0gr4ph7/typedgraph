import { docsNeed, FINGERPRINT, isSpecTarget, noteMarkdown, parseEdges, scanFile, specEntries, symbolFingerprint, type Annotation, type Diagnostic, type DocumentLink, type Finding, type Graph, type GraphEdge, type Props, type RequirementTrace, type TraceDoc } from '@typedgraph/core';
import type { LineRange } from './git.mjs';
import { annotationSymbol, resolveAnnotationTarget } from './intent.mjs';
import type { Project } from './project.mjs';

/** The edge type by which a part of the documentation describes a requirement to its readers. */
export const DESCRIBES = 'describes';

/** Some lines of a file, with the node they belong to. */
export interface Side {
  id: string;
  file: string;
  /** The lines the side's age is read from, 1-based, annotation comments left out. */
  lines: number[];
}

export const span = ([a, b]: LineRange): number[] => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

/** Reads files and symbol scans once per run. */
export class Sources {
  private scans = new Map<string, ReturnType<typeof scanFile>>();
  private annotationLines = new Map<string, Set<number>>();
  private lineCache = new Map<string, string[]>();
  private declarations = new Map<string, Side>();
  private fingerprints = new Map<string, string>();
  constructor(private project: Project, annotations: Annotation[]) {
    for (const a of annotations) {
      const set = this.annotationLines.get(a.file) ?? new Set<number>();
      set.add(a.line);
      this.annotationLines.set(a.file, set);
    }
  }
  text(path: string): string | null {
    return this.project.text(path);
  }
  /** The lines of a file, split once: many edges end in the same few spec files. */
  lines(path: string): string[] {
    let l = this.lineCache.get(path);
    if (!l) this.lineCache.set(path, (l = (this.text(path) ?? '').split('\n')));
    return l;
  }
  /** Lines of a range without annotation comments, so recording a review does not change what it reviewed. */
  codeLines(path: string, range: LineRange): number[] {
    const skip = this.annotationLines.get(path) ?? new Set<number>();
    return span(range).filter((l) => !skip.has(l));
  }
  /** A declaration's range: the symbol an annotation is attached to, or the whole file for a file-level one. */
  declaration(a: Annotation): Side {
    const symbol = annotationSymbol(a);
    const id = symbol ? `${a.file}#${symbol}` : a.file;
    let side = this.declarations.get(id);
    if (!side) this.declarations.set(id, (side = this.declare(a, id, symbol)));
    return side;
  }
  private declare(a: Annotation, id: string, symbol: string | null): Side {
    const whole: LineRange = [1, this.lines(a.file).length];
    if (!symbol) return { id, file: a.file, lines: this.codeLines(a.file, whole) };
    if (!this.scans.has(a.file)) this.scans.set(a.file, scanFile(a.file, this.text(a.file)));
    const s = this.scans.get(a.file)?.symbols.find((x) => (x.parent ? `${x.parent}#${x.name}` : x.name) === symbol);
    return { id, file: a.file, lines: this.codeLines(a.file, s ? [s.startLine, s.endLine] : whole) };
  }
  /** The fingerprint of a declaration this class returned. */
  fingerprint(side: Side): string {
    let fp = this.fingerprints.get(side.id);
    if (fp === undefined) {
      const all = this.lines(side.file);
      this.fingerprints.set(side.id, (fp = symbolFingerprint(side.lines.map((l) => all[l - 1] ?? ''))));
    }
    return fp;
  }
}

/** The lines of every requirement's block, by id: up to the line before the next requirement of its file. */
export function requirementSpans(project: Project, sources: Sources): Map<string, { file: string; range: LineRange }> {
  const byFile = new Map<string, { id: string; line: number }[]>();
  for (const r of project.specIndex()?.requirements() ?? []) {
    const list = byFile.get(r.file);
    if (list) list.push(r);
    else byFile.set(r.file, [r]);
  }
  const out = new Map<string, { file: string; range: LineRange }>();
  for (const [file, reqs] of byFile) {
    reqs.sort((a, b) => a.line - b.line);
    for (const [i, r] of reqs.entries()) {
      const next = reqs.slice(i + 1).find((q) => q.line > r.line);
      if (!out.has(r.id)) out.set(r.id, { file, range: [r.line, next ? next.line - 1 : sources.lines(file).length] });
    }
  }
  return out;
}

/** The lines of an intent: a section's span, an element's, or a requirement up to the next one in its file. */
export function intentSide(sources: Sources, spans: ReturnType<typeof requirementSpans>, graph: Graph, id: string): Side | null {
  // Blank lines carry no intent: appending a section after this one adds a blank line inside its range.
  const written = (file: string, lines: number[]): number[] => {
    const text = sources.lines(file);
    return lines.filter((l) => (text[l - 1] ?? '').trim() !== '');
  };
  // Requirement nodes carry their heading line only; their block runs to the next requirement of the file.
  const r = spans.get(id);
  if (r) return { id, file: r.file, lines: written(r.file, span(r.range)) };
  const p = (graph.node(id)?.props ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' ? v : null);
  const start = num(p.startLine) ?? num(p.line);
  const end = num(p.endLine) ?? start;
  return typeof p.file === 'string' && start !== null && end !== null ? { id, file: p.file, lines: written(p.file, span([start, end])) } : null;
}

/** One `describes` edge with what it was confirmed against and what that is now. */
export interface DocEdgeState {
  /** The section, element or note that describes the requirement. */
  doc: Side;
  file: string;
  /** 1-based line of the edge. */
  line: number;
  /** The target as resolved; a requirement id, or what the link says when nothing has that name. */
  target: string;
  /** The requirement's text without its heading; null when the target does not exist. */
  requirement: Side | null;
  props: Props;
  /** Current fingerprint of the requirement, and of its text in each unarchived change that modifies it. */
  current: string | null;
  pending: { change: string; fingerprint: string }[];
  /** The declarations that implement the requirement or one of its scenarios, and one fingerprint over all of them. */
  code: Side[];
  currentCode: string;
}

const isNoteId = (graph: Graph, id: string) => graph.node(id)?.props.path === id && /\.(mdx?|adoc)$/i.test(id);

/** Where an edge was written: its file and 1-based line. */
function edgeAt(graph: Graph, e: GraphEdge): { file: string; line: number } {
  const note = isNoteId(graph, e.source);
  return { file: note ? e.source : fileOf(graph, e.source), line: note ? e.line + 1 : e.line };
}
const fileOf = (graph: Graph, id: string): string => {
  const file = graph.node(id)?.props.file;
  return typeof file === 'string' ? file : id.split('#')[0]!;
};

/** The `describes` edges written in the user documentation; one written elsewhere describes nothing to its readers. */
function describesEdges(project: Project, graph: Graph): { e: GraphEdge; file: string; line: number }[] {
  const isDocs = project.docsFilter();
  if (!isDocs) return [];
  return [...graph.edges()].filter((e) => e.type === DESCRIBES && e.sign > 0).map((e) => ({ e, ...edgeAt(graph, e) })).filter((x) => isDocs(x.file));
}

/** Edges whose source follows its target: what the target says decides what the source must be. */
const FOLLOWS = new Set(['implements', 'verifies', 'motivated_by', 'refines', 'depends_on']);
/** Edges whose source decides something about its target. */
const DECIDES = new Set(['constrains', 'defines', 'supersedes']);

/**
 * Intent flows from requirements, decisions and code to the user documentation, never back: an edge by which one of
 * them would follow a page is an error. A `describes` edge outside the user documentation is a warning, because no
 * command follows it. Ownership, plain links and other edge types say nothing about intent.
 */
// @tg: implements:: [[openspec:tg-docs-trace#Intent flows to the documentation]]
export function checkDocsFlow(project: Project, graph: Graph): { findings: Finding[]; warnings: Diagnostic[] } {
  const findings: Finding[] = [];
  const warnings: Diagnostic[] = [];
  const isDocs = project.docsFilter();
  const specs = new Set(project.specPaths());
  // A document that is scanned for annotations is still a document: the graph has the edges of its comments.
  const isDocument = (file: string) => /\.(mdx?|adoc)$/i.test(file);
  const code = new Set(project.sourceFiles().filter((f) => !isDocument(f)));
  const isIntent = (file: string) => file.startsWith(`${project.latDirName}/`) || specs.has(file) || code.has(file);
  const wrong = (at: { file: string; line: number }, type: string, target: string) =>
    findings.push({ kind: 'link', file: at.file, line: at.line, target, message: `${type}:: [[${target}]] takes intent from user documentation; state it in a requirement or decision, and let the page describe that` });
  for (const e of graph.edges()) {
    if (e.sign < 0) continue;
    const at = edgeAt(graph, e);
    if (e.type === DESCRIBES) {
      // Another ontology may use the name for something else, so only edges to requirements are meant.
      if (!isDocs?.(at.file) && (isSpecTarget(e.target) || graph.node(e.target)?.labels.includes('Requirement'))) {
        warnings.push({ path: at.file, line: at.line - 1, column: 0, code: 'describes-outside-docs', message: `describes:: [[${e.target}]] is not followed, because "docs" in .tg/config.json does not name this file` });
      }
      continue;
    }
    // Code is read from its annotations below, also in languages the code layer does not know.
    if (!isDocs || code.has(at.file)) continue;
    const target = fileOf(graph, e.target);
    const [follower, source] = FOLLOWS.has(e.type) ? [at.file, target] : DECIDES.has(e.type) ? [target, at.file] : [null, null];
    if (follower !== null && isDocs(source) && !isDocs(follower) && isIntent(follower)) wrong(at, e.type, e.target);
  }
  if (isDocs) {
    const index = project.index();
    for (const a of project.annotations().annotations) {
      if (isDocument(a.file)) continue;
      for (const e of a.kind === 'tg' ? a.edges : []) {
        if (e.sign < 0 || !FOLLOWS.has(e.type) || isSpecTarget(e.target)) continue;
        const r = index.resolve(e.target);
        if (isDocs(r.kind === 'section' ? r.section.filePath : e.target.split('#')[0]!)) wrong(a, e.type, e.target);
      }
    }
  }
  return { findings, warnings };
}

/** The text a requirement's explanation depends on, with fingerprints; null for a target that does not exist. */
// @tg: implements:: [[openspec:tg-docs-trace#Reviewed fingerprints]]
function requirementState(project: Project, graph: Graph, intent: (id: string) => Side | null, id: string): { side: Side; fingerprint: string; pending: { change: string; fingerprint: string }[] } | null {
  const print = (lines: readonly { text: string }[]) => symbolFingerprint(lines.map((l) => l.text));
  const c = project.specIndex()?.content(id);
  if (c) return { side: { id, file: c.file, lines: c.lines.map((l) => l.line) }, fingerprint: print(c.lines), pending: c.pending.map((p) => ({ change: p.change, fingerprint: print(p.lines) })) };
  const side = intent(id);
  if (!side) return null;
  const text = (project.text(side.file) ?? '').split('\n');
  const lines = side.lines.filter((l, i) => !(i === 0 && /^#{1,6}\s/.test(text[l - 1] ?? '')));
  return { side: { ...side, lines }, fingerprint: symbolFingerprint(lines.map((l) => text[l - 1] ?? '')), pending: [] };
}

/** The declarations behind each requirement: `implements` edges to it or to one of its scenarios. */
function implementers(project: Project, sources: Sources): Map<string, Side[]> {
  const specs = project.specIndex();
  const out = new Map<string, Map<string, Side>>();
  for (const a of project.annotations().annotations) {
    if (a.kind !== 'tg') continue;
    for (const e of a.edges) {
      if (e.type !== 'implements' || e.sign <= 0) continue;
      const r = specs?.resolve(e.target);
      const id = r && r.kind === 'scenario' ? r.requirement.id : resolveAnnotationTarget(project, e.target);
      const decl = sources.declaration(a);
      const of = out.get(id) ?? new Map<string, Side>();
      of.set(decl.id, decl);
      out.set(id, of);
    }
  }
  return new Map([...out].map(([id, of]) => [id, [...of.values()].sort((a, b) => (a.id < b.id ? -1 : 1))]));
}

/** `describes` edges to nothing: the graph leaves them out, so they are read from the text. */
function missingTargets(project: Project): DocEdgeState[] {
  const specs = project.specIndex();
  const index = project.index();
  const exists = (target: string): boolean => (isSpecTarget(target) ? specs !== null && specs.resolve(target).kind !== 'missing' : index.resolve(target).kind !== 'missing');
  return project.docsFiles().flatMap((file) => {
    const text = project.text(file);
    if (text === null || !text.includes(DESCRIBES)) return [];
    return parseEdges(noteMarkdown(file, text), file).edges.flatMap((e): DocEdgeState[] => {
      const target = e.subpath ? `${e.target}#${e.subpath}` : e.target;
      if (e.type !== DESCRIBES || e.sign < 0 || exists(target)) return [];
      const line = e.line + 1;
      // The text of a note above its first heading belongs to the note.
      const section = e.heading === null ? undefined : index.searchSections().filter((s) => s.filePath === file && s.startLine <= line && line <= s.endLine).sort((a, b) => b.startLine - a.startLine)[0];
      return [{ doc: { id: section?.id ?? file, file, lines: [line] }, file, line, target, requirement: null, props: e.props, current: null, pending: [], code: [], currentCode: '' }];
    });
  });
}

/** Every `describes` edge of the user documentation, with the state of what it describes. */
// @tg: implements:: [[openspec:tg-docs-trace#Reviewed fingerprints]]
export function documentEdges(project: Project, graph: Graph, sources = new Sources(project, project.annotations().annotations)): DocEdgeState[] {
  const edges = describesEdges(project, graph);
  const missing = missingTargets(project);
  if (!edges.length) return missing;
  const byRequirement = implementers(project, sources);
  const spans = requirementSpans(project, sources);
  const intent = (id: string) => intentSide(sources, spans, graph, id);
  const found = edges.map(({ e, file, line }): DocEdgeState => {
      const doc = intent(e.source) ?? { id: e.source, file, lines: span([1, sources.lines(file).length]) };
      const r = requirementState(project, graph, intent, e.target);
      const code = byRequirement.get(e.target) ?? [];
      // Sorted, so moving or reordering declarations is not a change; names count, because they are part of the text.
      const currentCode = symbolFingerprint(code.map((d) => sources.fingerprint(d)).sort());
      return { doc, file, line, target: e.target, requirement: r?.side ?? null, props: e.props, current: r?.fingerprint ?? null, pending: r?.pending ?? [], code, currentCode };
  });
  // The graph keeps a note's link to nothing as a stub, so such an edge is in both lists.
  const missingAt = new Set(missing.map((e) => `${e.file}:${e.line}`));
  return [...found.filter((e) => e.requirement || !missingAt.has(`${e.file}:${e.line}`)), ...missing].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || (a.target < b.target ? -1 : 1)));
}

/** Requirements and sections marked `docs: required` that no `describes` edge ends at; a change's own are not due yet. */
// @tg: implements:: [[openspec:tg-docs-trace#Required and omitted documentation]]
export function undocumented(project: Project, graph: Graph, edges: readonly DocEdgeState[]): Side[] {
  const documented = new Set(edges.filter((e) => e.requirement).map((e) => e.target));
  const specs = project.specIndex();
  const index = project.index();
  // From the graph, because the mark may belong to an element inside the section.
  const required = (id: string) => docsNeed(graph.node(id)?.props) === 'required';
  // The documentation itself needs no explanation.
  const isDocs = project.docsFilter();
  return [
    ...(specs?.requirements() ?? []).filter((r) => required(r.id) && r.status !== 'pending' && r.status !== 'retired' && !documented.has(r.id)).map((r) => ({ id: r.id, file: r.file, lines: [r.line] })),
    // A link to a section of a note ends at the note.
    ...[...index.sections(), ...index.noteSectionsWithProps(specs)].filter((s) => required(s.id) && !isDocs?.(s.filePath) && !documented.has(s.id) && !documented.has(s.filePath)).map((s) => ({ id: s.id, file: s.filePath, lines: [s.startLine] })),
  ];
}

/** The requirement whose text is what `fingerprint` was taken from: where a renamed requirement went. */
export function requirementWithText(project: Project, fingerprint: unknown): string | null {
  if (typeof fingerprint !== 'string' || !FINGERPRINT.test(fingerprint)) return null;
  const specs = project.specIndex();
  return specs?.requirements().find((r) => symbolFingerprint(specs.content(r.id)!.lines.map((l) => l.text)) === fingerprint)?.id ?? null;
}

/** What describes requirements, for the trace: frontmatter entries of lat.md files, and `describes` edges, null when the project names no documentation. */
// @tg: implements:: [[openspec:tg-docs-trace#Documentation in the trace]]
export function traceDocs(project: Project, graph: Graph): { files: TraceDoc[]; links: DocumentLink[] | null; need: (r: { id: string }) => RequirementTrace['docs'] } {
  const files = [...project.index().files].flatMap(([file, p]) => {
    const entries = specEntries(p.frontmatter).map((e) => e.entry);
    return entries.length ? [{ file, openspec: entries }] : [];
  });
  const need = (r: { id: string }) => docsNeed(graph.node(r.id)?.props);
  if (!project.docsFilter()) return { files, links: null, need };
  const links = describesEdges(project, graph)
    .map(({ e, file, line }) => ({ id: e.source, requirement: e.target, file, line, confidence: typeof e.props.confidence === 'string' ? e.props.confidence : null }))
    .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  return { files, links, need };
}
