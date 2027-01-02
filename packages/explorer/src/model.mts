import { realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, posix, relative, sep } from 'node:path';
import {
  designIntent, isSpecTarget, locateSpecFile, parseEdges, scanFile, SpecIndex, specEntries, traceRequirements,
  type Annotation, type ElementSchema, type LinkResult, type ParsedEdge, type RequirementIntent, type RequirementTrace, type Section, type SpecRequirement, type SpecScenario, type TraceLink,
} from '@typedgraph/core';
import { Project } from '../../cli/src/project.mjs';
import { capabilityOf, docHref, requirementHref, sourceHref } from './links.js';
import { edgeLabel, linkedBy } from './edges.js';
import { factsOf, FRAMEWORK_IDS, frameworkOf, gistOf, groupOf, kindOf, requirementText, scenarioText, stepsOf, titleOf } from './frameworks.js';
import { highlightLines, linkComments, markdownLines } from './highlight.mjs';
import { sectionIcon, symbolIcon, typeIcon } from './icons.js';
import { renderMarkdown, type LinkTargets } from './markdown.js';
import { quoteAt } from './quote.js';
import { NameSearch } from './search.js';
import { runningText, TextSearch, type FullText, type Passage } from './text.js';
import { closest, docsNotShown, excerpt, markdownAt, noCapability, noMarkdown, noRequirement, noSection, notShown, noWord } from './source.js';
import { MARKER } from './folder.js';
import { areasOf, limited, SHOW_ALL } from './show.js';
import { linkWords, mentions, type Word } from './words.js';
import { IN_TEXT } from './types.js';
import type { Answer, Area, Capability, CapabilityView, Change, Doc, Declared, DocFile, FileView, Index, IntentLink, MarkdownFile, Place, QuotePart, Requirement, RequirementItem, Scenario, SearchGroup, SearchHit, SearchPart, SectionLink, Show, Source, Totals, WordUse } from './types.js';

const MAX_SOURCE_BYTES = 1_500_000;
/** The opening line of a test or a suite, with its name. */
const TEST_NAME = /^\s*(?:it|test|describe)(?:\.\w+)*\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/;

/** Annotations that belong together: on one declaration, or in one run of comment lines. */
interface Run {
  file: string;
  line: number;
  symbol: string | null;
  /** Lines of the annotations, ascending. */
  lines: number[];
  annotations: Annotation[];
}

const add = <K, V>(map: Map<K, V[]>, key: K, value: V): void => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

const changeOf = (file: string): string | null => locateSpecFile(file)?.change ?? null;
const isRecord = (r: SpecRequirement): boolean => r.framework === 'adr';

/**
 * One reading of a project's files, with everything the pages show. It never changes; a new reading replaces it.
 * What `show` leaves out is left out here, so that neither the server nor a static build can give it away.
 */
// @tg: implements:: [[openspec:explorer-static-site#Areas left out]] {reviewed: "fp:dd72660f3a9b"}
// @tg: implements:: [[explorer#Left out in the model]] {reviewed: "fp:dd72660f3a9b"}
// @lat: [[explorer#Left out in the model]]
export class Model {
  private readonly specs: SpecIndex;
  /** The requirements of every spec framework, by id. */
  private readonly rows = new Map<string, RequirementTrace>();
  /** Decision records, by id. They are design docs, and no requirements. */
  private readonly records = new Map<string, RequirementTrace>();
  private readonly intent: Map<string, RequirementIntent>;
  /** Requirements of each change's own delta files, by change and id: the new text of a modified requirement is only here. */
  private readonly deltas = new Map<string, Map<string, { specs: SpecIndex; requirement: SpecRequirement }>>();
  private readonly runs = new Map<string, Run[]>();
  private readonly annotated = new Map<string, { type: string; run: Run }[]>();
  private readonly explained = new Map<string, { id: string; direct: boolean; through: string[] }[]>();
  /** For each section, the sections that link to it, with what the links mean and where the first one is. */
  private readonly backlinks = new Map<string, Map<string, { how: Set<string>; line: number; target: string; edge: ParsedEdge | null }>>();
  private readonly declared = new Map<string, Map<string, { kind: string; line: number }>>();
  private readonly elements: ReadonlySet<string>;
  private readonly servable: Set<string>;
  private readonly areas: (file: string) => Area[];
  private readonly capabilities: Capability[];
  private readonly changes: Change[];
  private readonly resolved = new Map<string, LinkResult>();
  /** Whether more than one spec framework has requirements here. */
  private readonly several: boolean;
  private searchCache: NameSearch | null = null;
  private textCache: TextSearch | null = null;

  constructor(private readonly project: Project, private readonly words: Word[] = [], readonly show: Show = SHOW_ALL, private readonly fullText: FullText = 'off') {
    this.specs = project.specIndex() ?? new SpecIndex();
    const index = project.index();
    // An unreadable docs or spec file would silently drop its requirements.
    for (const f of [...project.mdFiles(), ...project.specPaths()]) {
      if (project.text(f) === null && isFile(join(project.root, f))) throw new Error(`cannot read ${f}`);
    }
    const listed = [...new Set([...project.mdFiles(), ...project.specPaths(), ...project.sourceFiles()])];
    // A static build in the project is a copy of it, not a part.
    const copies = listed.flatMap((f) => (f.endsWith(`/${MARKER}`) ? [f.slice(0, -MARKER.length)] : []));
    const isSpec = (f: string): boolean => locateSpecFile(f)?.framework !== 'adr';
    const known = { specs: new Set(project.specPaths().filter(isSpec)), docs: new Set([...project.mdFiles(), ...project.specPaths().filter((f) => !isSpec(f))]) };
    const areas = (this.areas = (f: string): Area[] => areasOf(f, known, () => project.text(f)));
    this.servable = new Set(listed.filter((f) => !copies.some((c) => f.startsWith(c)) && (!limited(show) || areas(f).every((a) => show[a] === 'full'))));
    const annotations = limited(show) ? linksShown(project.annotations().annotations, areas, show) : project.annotations().annotations;
    const docs = [...index.files].flatMap(([file, p]) => {
      const openspec = specEntries(p.frontmatter).map((e) => e.entry);
      return openspec.length ? [{ file, openspec }] : [];
    });
    for (const r of traceRequirements(this.specs, annotations, docs)) (isRecord(r.requirement) ? this.records : this.rows).set(r.requirement.id, r);
    this.intent = designIntent(this.specs, index, annotations, docs);

    for (const path of project.specPaths()) {
      const change = changeOf(path);
      if (!change) continue;
      const specs = new SpecIndex([{ path, text: project.text(path) ?? '' }]);
      let of = this.deltas.get(change);
      if (!of) this.deltas.set(change, (of = new Map()));
      for (const requirement of specs.requirements()) {
        const known = this.specs.resolve(requirement.id);
        of.set(known.kind === 'missing' ? requirement.id : known.requirement.id, { specs, requirement });
      }
    }
    this.readRuns(annotations);
    for (const [id, i] of this.intent) {
      if (!this.rows.has(id)) continue;
      for (const s of i.sections) add(this.explained, s.id, { id, direct: s.direct, through: this.readable(s.code).map((c) => c.symbol) });
    }
    this.elements = new Set([...project.schemas().schemas.values()].flatMap((t) => tags(t.elements ?? [])));
    const typed = new Map<string, ParsedEdge[]>();
    for (const file of index.files.keys()) for (const e of parseEdges(project.text(file) ?? '').edges) add(typed, `${file}:${e.line + 1}:${e.target}${e.subpath ? `#${e.subpath}` : ''}`, e);
    for (const ref of index.refs()) {
      if (isSpecTarget(ref.target)) continue;
      const to = this.sectionId(ref.target);
      const from = index.section(ref.fromSection)?.id;
      if (!to || !from || to === from) continue;
      let links = this.backlinks.get(to);
      if (!links) this.backlinks.set(to, (links = new Map()));
      const edges = typed.get(`${index.section(from)!.filePath}:${ref.line}:${ref.target}`) ?? [];
      let link = links.get(from);
      if (!link) links.set(from, (link = { how: new Set(), line: ref.line, target: ref.target, edge: edges[0] ?? null }));
      for (const e of edges) link.how.add(plain(linkedBy(e)));
    }
    this.several = new Set([...this.rows.keys()].map((id) => frameworkOf(id).id)).size > 1;
    this.capabilities = this.readCapabilities();
    this.changes = this.readChanges();
  }

  /** Group annotations into places, and note which place links to which section. */
  private readRuns(annotations: Annotation[]): void {
    for (const a of annotations) {
      const symbol = a.source.kind === 'symbol' ? a.source.symbolPath : null;
      const list = this.runs.get(a.file) ?? [];
      this.runs.set(a.file, list);
      const last = list[list.length - 1];
      const near = last && a.line - last.lines[last.lines.length - 1]! <= 1;
      if (last && (near || (symbol !== null && last.symbol === symbol))) {
        last.annotations.push(a);
        if (last.lines[last.lines.length - 1] !== a.line) last.lines.push(a.line);
        last.symbol ??= symbol;
      } else list.push({ file: a.file, line: a.line, symbol, lines: [a.line], annotations: [a] });
    }
    for (const run of [...this.runs.values()].flat()) {
      const seen = new Set<string>();
      // A typed edge says more than the plain `lat` link next to it.
      for (const a of [...run.annotations].sort((x, y) => Number(x.kind === 'lat') - Number(y.kind === 'lat'))) {
        for (const e of a.edges) {
          const to = isSpecTarget(e.target) ? null : this.sectionId(e.target);
          if (!to || seen.has(to)) continue;
          seen.add(to);
          add(this.annotated, to, { type: edgeLabel(e.sign, e.type), run });
        }
      }
    }
  }

  /** Where a wiki link leads. The same few targets are linked thousands of times, and a missing one is slow to look up. */
  private resolve(target: string): LinkResult {
    let r = this.resolved.get(target);
    if (!r) this.resolved.set(target, (r = this.project.index().resolve(target)));
    return r;
  }

  private sectionId(target: string): string | null {
    const r = this.resolve(target);
    if (r.kind === 'section') return r.id;
    if (r.kind !== 'element') return null;
    return this.sectionAt(r.file, r.element.line)?.id ?? null;
  }

  /** The innermost section of a docs file at a line. */
  private sectionAt(file: string, line: number): Section | null {
    return this.project.index().sections().filter((s) => s.filePath === file && s.startLine <= line).sort((a, b) => b.startLine - a.startLine)[0] ?? null;
  }

  // @tg: implements:: [[openspec:explorer#Overview page]] {confidence: partial}
  // @tg: implements:: [[openspec:explorer#Requirement list]] {confidence: partial}
  private readCapabilities(): Capability[] {
    const by = new Map<string, Capability>();
    const of = ({ id: requirement, capability: name }: SpecRequirement): Capability => {
      const id = groupOf(requirement);
      let c = by.get(id);
      if (!c) by.set(id, (c = { id, name, purpose: this.purpose(id), totals: emptyTotals(this.show), items: [] }));
      return c;
    };
    const rows = [...this.rows.values()];
    for (const r of rows.filter((x) => x.requirement.status === 'active')) {
      const c = of(r.requirement);
      c.items.push(this.itemOf(r));
      count(c.totals, r, this.show);
    }
    for (const r of rows.filter((x) => x.requirement.status === 'pending')) of(r.requirement).items.push(this.itemOf(r));
    for (const [change, list] of this.deltas) {
      for (const id of list.keys()) {
        const r = this.rows.get(id);
        if (r?.requirement.status === 'active') of(r.requirement).items.push(this.itemOf(r, change));
      }
    }
    for (const r of rows.filter((x) => x.requirement.status === 'retired')) of(r.requirement).items.push(this.itemOf(r));
    const order = (c: Capability): number => FRAMEWORK_IDS.indexOf(frameworkOf(c.id).id);
    return [...by.values()].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  }

  /** What a capability is for: the first paragraph of its purpose, in its spec or in the change that adds it. */
  private purpose(id: string): string {
    for (const file of this.filesOf([...this.rows.values()].map((r) => r.requirement).filter((r) => groupOf(r.id) === id))) {
      const text = this.purposeIn(file, id).split(/\n\s*\n/)[0]!;
      if (text && !/^#/.test(text)) return inline(text);
    }
    return '';
  }

  /** The text below the heading that the framework of `id` has for the purpose; empty without one. */
  private purposeIn(file: string, id: string): string {
    const { purpose } = frameworkOf(id);
    if (!purpose) return '';
    const lines = (this.project.text(file) ?? '').split(/\r?\n/);
    const from = lines.findIndex((l) => /^##\s/.test(l) && purpose.test(l.replace(/^##\s+/, '').trim()));
    if (from < 0) return '';
    const end = lines.findIndex((l, i) => i > from && /^#{1,2}\s/.test(l));
    return lines.slice(from + 1, end < 0 ? undefined : end).join('\n').trim();
  }

  private filesOf(requirements: SpecRequirement[]): string[] {
    return [...new Set(requirements.map((r) => r.file))];
  }

  /** The name of a requirement's capability; with the framework's scheme when the project uses several. */
  private label(r: SpecRequirement): string {
    return this.several ? groupOf(r.id) : r.capability;
  }

  private readChanges(): Change[] {
    const names = new Set([...this.deltas.keys(), ...[...this.rows.values()].flatMap((r) => r.requirement.removedBy)]);
    return [...names].sort().map((name) => {
      const out: Change = { name, added: [], modified: [], removed: [] };
      for (const id of this.deltas.get(name)?.keys() ?? []) {
        const r = this.rows.get(id);
        if (r?.requirement.status === 'active') out.modified.push(this.itemOf(r, name));
        else if (r) out.added.push(this.itemOf(r));
      }
      for (const r of this.rows.values()) if (r.requirement.removedBy.includes(name)) out.removed.push(this.itemOf(r));
      return out;
    }).filter((c) => c.added.length + c.modified.length + c.removed.length > 0);
  }

  // @tg: implements:: [[openspec:explorer-frameworks#Figures per framework]] {confidence: partial}
  index(stamp: number, error: string | null): Index {
    const frameworks = FRAMEWORK_IDS.flatMap((id) => {
      const own = this.capabilities.filter((c) => frameworkOf(c.id).id === id);
      const totals = emptyTotals(this.show);
      for (const c of own) for (const k of Object.keys(totals) as (keyof Totals)[]) if (totals[k] !== null) totals[k] += c.totals[k] ?? 0;
      return own.length ? [{ id, totals }] : [];
    });
    return {
      project: basename(this.project.root), show: this.show, docsDir: this.docsShown ? this.project.latDirName : '', stamp,
      // The reason may name a file that is left out.
      error: error && limited(this.show) ? 'some files cannot be read' : error,
      frameworks, capabilities: this.capabilities, changes: this.changes, docs: this.docsShown ? this.docFiles() : [],
    };
  }

  private get docsShown(): boolean {
    return this.show.docs === 'full';
  }

  private readable<T extends { file: string }>(places: T[]): T[] {
    return places.filter((p) => this.servable.has(p.file));
  }

  private itemOf(r: RequirementTrace, change: string | null = r.requirement.change): RequirementItem {
    const q = r.requirement;
    const gist = gistOf(q);
    const [code, test] = [this.show.code !== 'off', this.show.test !== 'off'];
    return {
      id: q.id, name: titleOf(q), ...(gist && { gist }), status: change === null ? q.status : 'pending', change, code: code ? r.implemented : null, tested: test ? r.verified : null,
      places: code ? uniquePlaces(r.implementedBy.map((l) => this.place(l))).length : null,
      scenarios: r.scenarios.length, testedScenarios: test ? r.scenarios.filter((s) => s.verifiedBy.length).length : null,
    };
  }

  // @tg: implements:: [[openspec:explorer-frameworks#Decisions among the design docs]]
  private docFiles(): DocFile[] {
    const home = `${this.project.latDirName}/${this.project.latDirName}`;
    const depth = (f: string): number => f.split('/').length;
    const folder = this.project.latDirName;
    const docs = [...this.project.index().files].flatMap(([file, p]): DocFile[] => {
      const first = p.flat[0];
      return first ? [{ folder, file, id: first.id, title: first.heading, sections: p.flat.slice(1).map((s) => ({ id: s.id, title: s.heading, depth: s.depth })) }] : [];
    }).sort((a, b) => Number(b.file === home) - Number(a.file === home) || depth(a.file) - depth(b.file) || a.file.localeCompare(b.file));
    const records = [...this.records.values()].map(({ requirement: r }): DocFile => ({ folder: dirname(r.file), file: r.file, id: r.id, title: titleOf(r), sections: [] }));
    return [...docs, ...records.sort((a, b) => a.file.localeCompare(b.file))];
  }

  /** A requirement as it is, or as `change` would make it. */
  // @tg: implements:: [[openspec:explorer#Requirement page]] {confidence: partial, reviewed: "fp:4165abf8de72"}
  // @tg: implements:: [[openspec:explorer#Pending requirements]] {reviewed: "fp:4165abf8de72"}
  requirement(id: string, change: string | null): Answer<Requirement> {
    const hit = this.specs.resolve(id);
    const row = hit.kind === 'missing' ? undefined : this.rows.get(hit.requirement.id);
    const delta = change && row ? this.deltas.get(change)?.get(row.requirement.id) : undefined;
    if (!row || (change && !delta)) {
      const near = row?.requirement ?? closest([...this.rows.values()].map((r) => r.requirement), id);
      return noRequirement(id, row ? change : null, near && { id: near.id, title: titleOf(near) });
    }
    const active = row.requirement;
    const shown = delta?.requirement ?? active;
    const specs = delta?.specs ?? this.specs;
    const targets = this.targets(shown.file);
    const testsOf = (s: SpecScenario): TraceLink[] => row.scenarios.find((x) => sameName(x.scenario.name, s.name))?.verifiedBy ?? [];
    const intent = this.intent.get(active.id);
    const index = this.project.index();
    const code = uniquePlaces(row.implementedBy.map((l) => this.place(l)));
    const tests = (links: TraceLink[]): { tests: Place[]; testCount: number | null } => ({ tests: this.readable(links.map((l) => this.place(l))), testCount: this.show.test === 'off' ? null : links.length });
    const fileLinks = (files: string[]): SectionLink[] => files.flatMap((f) => {
      const first = index.files.get(f)?.flat[0];
      return first ? [this.sectionLink(first)] : [];
    });
    const sections = (intent?.sections ?? []).flatMap((s): IntentLink[] => {
      const section = index.section(s.id);
      return section ? [{ ...this.sectionLink(section), direct: s.direct, through: [...new Set(this.readable(s.code).map((c) => c.symbol))] }] : [];
    });
    const files = fileLinks(intent?.files ?? []);
    return {
      ok: {
        id: active.id,
        name: titleOf(shown),
        capability: this.label(active),
        kind: kindOf(shown),
        status: shown.status,
        facts: factsOf(shown),
        file: shown.file,
        line: shown.line,
        change: shown.change,
        replacesActive: shown.status === 'pending' && active.status === 'active',
        html: this.render(textOf(specs, shown), targets),
        scenarios: shown.scenarios.map((s): Scenario => {
          const from = this.project.text(s.file) !== null && s.file !== shown.file ? this.deltaSpecs(s.file) ?? specs : specs;
          const text = scenarioText(shown, linesOf(from, s.id, `${active.id}#${s.name}`));
          return { id: `${active.id}#${s.name}`, name: s.name, file: s.file, line: s.line, steps: stepsOf(text)?.map((x) => ({ word: x.word, html: this.render(x.text, targets) })) ?? null, html: this.render(text, targets), ...tests(testsOf(s)), change: shown.status === 'active' ? changeOf(s.file) : null };
        }),
        ...tests(row.verifiedBy),
        code: this.readable(code),
        codeCount: this.show.code === 'off' ? null : code.length,
        other: this.readable(row.other).map((l) => ({ type: edgeLabel(1, l.type), place: this.place(l) })),
        intent: this.docsShown ? sections : [],
        files: this.docsShown ? files : [],
        explained: this.show.docs === 'off' ? null : sections.length + files.length,
        capabilityFiles: !this.docsShown ? [] : fileLinks((intent?.groupFiles ?? []).filter((f) => !intent!.files.includes(f))),
        changedBy: shown.status === 'active' ? this.changes.flatMap((c) => [...(c.modified.some((m) => m.id === active.id) ? [{ change: c.name, kind: 'modifies' as const }] : []), ...(c.removed.some((m) => m.id === active.id) ? [{ change: c.name, kind: 'removes' as const }] : [])]) : [],
        // Split so that tg does not read this line as an annotation.
        annotation: this.show.code === 'full' ? `// ${'@'}tg: implements:: [[${active.id}]]` : null,
      },
    };
  }

  /** A capability as a whole: its purpose, its requirements in short, and the docs on it. */
  // @tg: implements:: [[openspec:explorer#Capability page]] {confidence: partial, reviewed: "fp:ae784d7b765b"}
  capability(id: string): Answer<CapabilityView> {
    const wanted = capabilityOf(id) ?? id;
    const c = this.capabilities.find((x) => x.id.toLowerCase() === wanted.toLowerCase());
    if (!c) {
      const near = closest(this.capabilities, id);
      return noCapability(wanted, near && { id: near.id, title: near.name });
    }
    // The new version of an active requirement belongs to the page of that requirement.
    const own = c.items.filter((i) => !i.change || this.rows.get(i.id)!.requirement.status === 'pending');
    const active = own.filter((i) => i.status === 'active');
    const files = this.filesOf((active.length ? active : own).map((i) => this.rows.get(i.id)!.requirement));
    const file = files.find((f) => this.purposeIn(f, c.id)) ?? files[0]!;
    const index = this.project.index();
    const how = new Map<string, Set<string>>();
    const found = (section: string, text: string): void => void how.set(section, (how.get(section) ?? new Set()).add(text));
    const first = (f: string): string[] => index.files.get(f)?.flat.slice(0, 1).map((s) => s.id) ?? [];
    for (const i of own) for (const f of this.intent.get(i.id)?.groupFiles ?? []) for (const s of first(f)) found(s, `Names this ${frameworkOf(c.id).group.toLowerCase()} in its frontmatter`);
    for (const i of own) {
      const intent = this.intent.get(i.id);
      for (const f of intent?.files ?? []) for (const s of first(f)) found(s, `Names ${i.name} in its frontmatter`);
      for (const s of intent?.sections ?? []) if (s.direct) found(s.id, `Links to ${i.name}`);
    }
    const intent = [...how].flatMap(([s, texts]) => {
      const section = index.section(s);
      return section ? [{ ...this.sectionLink(section), how: [...texts] }] : [];
    });
    return {
      ok: {
        id: c.id,
        name: c.name,
        files,
        html: this.render(this.purposeIn(file, c.id), this.targets(file)),
        requirements: own.map((i) => ({ ...i, about: inline(textOf(this.specs, this.rows.get(i.id)!.requirement).trim().split(/\n\s*\n/).find((p) => !/^#/.test(p)) ?? '') })),
        intent: this.docsShown ? intent : [],
        explained: this.show.docs === 'off' ? null : intent.length,
      },
    };
  }

  private deltaSpecs(file: string): SpecIndex | null {
    for (const list of this.deltas.values()) for (const d of list.values()) if (d.requirement.file === file) return d.specs;
    return null;
  }

  // @tg: implements:: [[openspec:explorer#Design doc pages]] {confidence: partial, reviewed: "fp:c8f3cc596bfa"}
  doc(id: string): Answer<Doc> {
    if (!this.docsShown) return docsNotShown();
    const record = this.recordOf(id);
    if (record) return { ok: this.recordView(record) };
    const index = this.project.index();
    const r = index.resolve(id);
    if (r.kind !== 'section') {
      const near = r.kind === 'missing' ? r.suggestion : r.kind === 'ambiguous' ? (r.suggested ?? r.candidates[0] ?? null) : null;
      const s = near ? index.section(near) : undefined;
      return noSection(id, s ? { id: s.id, title: s.heading } : null);
    }
    const s = r.section;
    const text = (this.project.text(s.filePath) ?? '').split(/\r?\n/).slice(s.startLine, s.endLine).join('\n');
    const links = this.annotated.get(s.id) ?? [];
    const placed = links.map(({ type, run }) => ({ type, place: this.runPlace(run) }));
    const isTest = (l: { type: string; place: Place }): boolean => l.place.test || l.type === 'verifies';
    const seen = (list: typeof placed): typeof placed => list.filter((l) => this.servable.has(l.place.file));
    const first = index.files.get(s.filePath)?.flat[0]?.id === s.id;
    return {
      ok: {
        section: this.sectionLink(s),
        facts: [],
        parents: this.parents(s).map((p) => ({ id: p.id, title: p.heading })),
        html: this.render(text, this.targets(s.filePath, (at) => docHref(s.id, at))),
        children: s.children.map((c) => this.sectionLink(c)),
        capabilities: first ? this.named(s.filePath) : [],
        requirements: (this.explained.get(s.id) ?? []).map(({ id: rid, direct, through }) => {
          const q = this.rows.get(rid)!.requirement;
          const gist = gistOf(q);
          return { id: rid, name: titleOf(q), ...(gist && { gist }), capability: this.label(q), change: q.change, direct, through: [...new Set(through)] };
        }).sort((a, b) => Number(b.direct) - Number(a.direct) || a.id.localeCompare(b.id)),
        code: seen(placed.filter((l) => !isTest(l))),
        tests: seen(placed.filter(isTest)),
        codeCount: this.show.code === 'off' ? null : placed.filter((l) => !isTest(l)).length,
        testCount: this.show.test === 'off' ? null : placed.filter(isTest).length,
        backlinks: [...(this.backlinks.get(s.id) ?? [])].flatMap(([b, link]) => {
          const from = index.section(b);
          return from ? [{ ...this.sectionLink(from), how: link.how.size ? [...link.how] : ['Mentions it in the text'], quote: this.quote(from, link) }] : [];
        }).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
      },
    };
  }

  /** The capabilities that the frontmatter of a docs file names. */
  private named(file: string): string[] {
    const entries = new Set(specEntries(this.project.index().files.get(file)?.frontmatter).map((e) => capabilityOf(e.entry)?.toLowerCase()));
    return this.capabilities.filter((c) => entries.has(c.id.toLowerCase())).map((c) => (this.several ? c.id : c.name));
  }

  /** The decision record that an address or a link names. */
  private recordOf(target: string): RequirementTrace | undefined {
    const r = /^adr:/i.test(target) ? this.specs.resolve(target) : null;
    return r && r.kind !== 'missing' ? this.records.get(r.requirement.id) : undefined;
  }

  private recordLink(r: SpecRequirement): SectionLink {
    return { id: r.id, title: titleOf(r), path: [], file: r.file, line: r.line, summary: plain(r.text), types: ['Decision'] };
  }

  /** A decision record as a design doc, with the code and the docs that link to it. */
  private recordView(t: RequirementTrace): Doc {
    const r = t.requirement;
    const places = (links: TraceLink[], type: (l: TraceLink) => string): Doc['code'] => links.map((l) => ({ type: type(l), place: this.place(l) }));
    const isTest = (l: TraceLink): boolean => l.symbol === null && l.test !== null;
    const code = places([...t.implementedBy, ...t.other.filter((l) => !isTest(l))], (l) => edgeLabel(1, l.type));
    const tests = places([...t.verifiedBy, ...t.other.filter(isTest)], (l) => edgeLabel(1, l.type));
    const seen = (list: Doc['code']): Doc['code'] => list.filter((l) => this.servable.has(l.place.file));
    const index = this.project.index();
    return {
      section: this.recordLink(r),
      facts: factsOf(r),
      parents: [],
      html: this.render(linesOf(this.specs, r.id).slice(1).join('\n'), this.targets(r.file)),
      children: [],
      capabilities: [],
      requirements: [],
      code: seen(code),
      tests: seen(tests),
      codeCount: this.show.code === 'off' ? null : code.length,
      testCount: this.show.test === 'off' ? null : tests.length,
      backlinks: index.refs().filter((ref) => this.recordOf(ref.target) === t).flatMap((ref) => {
        const from = index.section(ref.fromSection);
        return from ? [{ ref, from }] : [];
      }).filter(({ from }, i, all) => all.findIndex((x) => x.from.id === from.id) === i).map(({ ref, from }) => {
        const edge = parseEdges(this.project.text(from.filePath) ?? '').edges.find((e) => e.line + 1 === ref.line && `${e.target}${e.subpath ? `#${e.subpath}` : ''}` === ref.target) ?? null;
        return { ...this.sectionLink(from), how: [edge ? plain(linkedBy(edge)) : 'Mentions it in the text'], quote: this.quote(from, { line: ref.line, target: ref.target, edge }) };
      }).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    };
  }

  /** The sentence that holds a link; for an edge, which is no sentence, what the section says first and the edge in words. */
  private quote(from: Section, link: { line: number; target: string; edge: ParsedEdge | null }): QuotePart[] {
    const lines = (this.project.text(from.filePath) ?? '').split(/\r?\n/);
    const title = (target: string): string => this.targets(from.filePath).wiki(target)?.title ?? target;
    return quoteAt(lines, link, from.startLine, title);
  }

  private parents(s: Section): Section[] {
    const parts = s.id.split('#');
    return parts.slice(2).flatMap((_, i) => this.project.index().section(parts.slice(0, i + 2).join('#')) ?? []);
  }

  private sectionLink(s: Section): SectionLink {
    return { id: s.id, title: s.heading, path: this.parents(s).map((p) => p.heading), file: s.filePath, line: s.startLine, summary: plain(s.firstParagraph), types: this.typesOf(s) };
  }

  /** The types of a section, which its file declares for every section below the title. */
  private typesOf(s: Section): string[] {
    return s.depth > 1 ? (this.project.index().files.get(s.filePath)?.frontmatter.types ?? []) : [];
  }

  /** Everything the pages show of a file. */
  // @tg: implements:: [[openspec:explorer#Source view]] {confidence: partial, reviewed: "fp:5fadbb2cea3b"}
  fileView(file: string): Answer<FileView> {
    const text = this.read(file);
    if (text === null) return notShown(file);
    if (text.includes('\0')) return { missing: { error: `${file} is not a text file.` } };
    const raw = text.split(/\r?\n/);
    const runs = this.runs.get(file) ?? [];
    const symbols = scanFile(file, text)?.symbols ?? [];
    const declared = (s: (typeof symbols)[number]): Declared => ({ kind: s.kind, about: commentAbove(raw, s.startLine), lines: [s.startLine, s.endLine] });
    const linksOf = (list: Run[]): Source['links'] => this.linkTargets(list.flatMap((r) => r.annotations).flatMap((a) => a.edges.map((e) => ({ type: edgeLabel(e.sign, e.type), target: e.target }))));
    const refs = this.project.index().files.get(file)?.refs ?? [];
    const markup = /\.(md|adoc)$/i.test(file);
    return {
      ok: {
        file,
        prose: /\.(md|adoc|txt)$/i.test(file),
        lines: this.lines(file, text),
        places: runs.map((r) => {
          const below = symbols.find((s) => s.startLine > r.lines[r.lines.length - 1]! && (s.parent ? `${s.parent}#${s.name}` : s.name) === r.symbol);
          const { title, test, kind } = this.runPlace(r);
          return { lines: r.lines, end: below?.endLine ?? 0, title, what: { kind: test ? 'test' : kind ? 'symbol' : 'file', of: kind }, links: linksOf([r]), declares: below ? declared(below) : test ? { kind: 'test', about: '', lines: null } : null };
        }),
        symbols: Object.fromEntries(symbols.map((s) => [s.startLine, declared(s)])),
        sections: this.project.index().sections().filter((s) => s.filePath === file).sort((a, b) => a.startLine - b.startLine).map((s) => ({
          from: s.startLine,
          to: s.endLine,
          title: s.heading,
          what: { kind: 'section', of: this.typesOf(s)[0] ?? null },
          links: this.linkTargets(refs.filter((r) => r.fromSection.toLowerCase() === s.id.toLowerCase()).map((r) => ({ type: 'links to', target: r.target }))),
        })),
        links: linksOf(runs),
        blocks: markup ? Object.fromEntries(raw.flatMap((l, i) => (headingLevel(l) ? [[i + 1, blockEnd(raw, i + 1)]] : []))) : null,
      },
    };
  }

  /** The source around a line, or the whole file. */
  source(file: string, line: number | null, whole: boolean): Answer<Source> {
    const view = this.fileView(file);
    return 'ok' in view ? { ok: excerpt(view.ok, line, whole) } : view;
  }

  /** A file's lines as HTML; Markdown and comments keep their links, and the words of Markdown are linked. */
  private lines(file: string, text: string): string[] {
    const targets = this.targets(file);
    const annotated = new Set((this.runs.get(file) ?? []).flatMap((r) => r.lines));
    const all = /\.md$/i.test(file) ? markdownLines(text, targets).map((l) => linkWords(l, this.words)) : linkComments(highlightLines(text, file), targets, annotated);
    if (all.length > 1 && all[all.length - 1] === '') all.pop();
    return all;
  }

  /** A spec or docs file as written, with the lines of the requirement, scenario or section that starts at `line`. */
  // @tg: implements:: [[openspec:explorer#Markdown view]]
  markdown(file: string, line: number): Answer<MarkdownFile> {
    const view = this.fileView(file);
    return 'ok' in view ? markdownAt(view.ok, line) : noMarkdown(file);
  }

  /** Where a word is explained and used. */
  // @tg: implements:: [[openspec:explorer#Linked words]] {reviewed: "fp:1f7a7383db74"}
  word(name: string): Answer<WordUse> {
    const word = this.words.find((w) => w.word.toLowerCase() === name.toLowerCase());
    if (!word) return noWord(name);
    const uses = mentions(word);
    const index = this.project.index();
    const own = word.section && this.docsShown ? this.sectionId(word.section) : null;
    const main = own ? index.section(own) : undefined;
    const texts = new Map([...(this.docsShown ? index.files.keys() : [])].map((f) => [f, (this.project.text(f) ?? '').split(/\r?\n/)]));
    const sections = !this.docsShown ? [] : index.sections().filter((s) => s.id !== own && !s.filePath.startsWith(`${this.project.latDirName}/tests/`));
    const titled = sections.filter((s) => uses(s.heading));
    return {
      ok: {
        word: word.word,
        explained: main ? this.sectionLink(main) : null,
        titled: titled.map((s) => this.sectionLink(s)),
        requirements: [...this.rows.values()].filter(({ requirement: r }) => uses(titleOf(r)) || uses(textOf(this.specs, r)) || r.scenarios.some((s) => uses(s.name) || uses(scenarioText(r, linesOf(this.specs, s.id))))).map((r) => ({ ...this.itemOf(r), capability: this.label(r.requirement) })),
        sections: sections.filter((s) => !titled.includes(s) && uses((texts.get(s.filePath) ?? []).slice(s.startLine, s.endLine).join('\n'))).map((s) => this.sectionLink(s)),
      },
    };
  }

  /** Named targets of a place, each once; a typed edge wins over a plain link to the same target. */
  private linkTargets(links: { type: string; target: string }[]): Source['links'] {
    const out = new Map<string, Source['links'][number]>();
    for (const { type, target } of links) {
      let hit: Source['links'][number] | null = null;
      if (isSpecTarget(target)) {
        const r = this.specs.resolve(target);
        if (r.kind !== 'missing' && this.rows.has(r.requirement.id)) {
          hit = r.kind === 'scenario'
            ? { type, kind: 'scenario', id: r.scenario.id, title: r.scenario.name, context: titleOf(r.requirement), types: [] }
            : { type, kind: 'requirement', id: r.requirement.id, title: titleOf(r.requirement), context: this.label(r.requirement), types: [] };
        }
        const record = this.docsShown ? this.recordOf(target)?.requirement : undefined;
        if (record) hit = { type, kind: 'section', id: record.id, title: titleOf(record), context: record.file, types: ['Decision'] };
      } else if (this.docsShown) {
        const id = this.sectionId(target);
        const s = id ? this.project.index().section(id) : undefined;
        if (s) hit = { type, kind: 'section', id: s.id, title: s.heading, context: s.filePath, types: this.typesOf(s) };
      }
      if (hit && (!out.has(hit.id) || out.get(hit.id)!.type === 'references')) out.set(hit.id, hit);
    }
    return [...out.values()];
  }

  /**
   * The text of a file the project's docs, specs or source listing holds; null for anything else, for files too large
   * to read, and for a link that leads out of the project.
   */
  // @tg: implements:: [[openspec:explorer#Served files]] {reviewed: "fp:eadf4edeeca6"}
  // @tg: implements:: [[explorer#Only files tg reads]] {reviewed: "fp:eadf4edeeca6"}
  // @lat: [[explorer#Only files tg reads]]
  private read(file: string): string | null {
    if (!this.servable.has(file)) return null;
    const path = join(this.project.root, file);
    try {
      const inside = relative(realpathSync(this.project.root), realpathSync(path));
      if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return null;
      if (statSync(path).size > MAX_SOURCE_BYTES) return null;
    } catch {
      return null;
    }
    return this.project.text(file);
  }

  search(query: string): SearchGroup[] {
    this.searchCache ??= new NameSearch(this.names());
    const named = this.searchCache.find(query);
    if (this.fullText === 'off') return named;
    this.textCache ??= new TextSearch(this.passages());
    // Also those beyond the first ten of a part: the reader finds them by typing more of the name.
    const known = new Set(this.searchCache.find(query, Infinity).flatMap((g) => g.hits.map(hitKey)));
    const { found, hits } = this.textCache.find(query, (h) => known.has(hitKey(h)));
    return found ? [...named, { name: IN_TEXT, found, hits }] : named;
  }

  /** The documents by heading: requirements and scenarios, docs sections, and the parts of other Markdown files. */
  // @tg: implements:: [[openspec:explorer#Full-text search]] {confidence: partial, reviewed: "fp:21993b78bef4"}
  private passages(): Passage[] {
    const at = new Map<string, SearchHit>();
    const put = ({ file, line }: { file: string; line: number }, hit: SearchHit): void => void at.set(`${file}:${line}`, hit);
    for (const { requirement: r } of this.rows.values()) for (const { place, hit } of this.specHits(r, r.change)) put(place, hit);
    // Also as a change rewrites them.
    for (const [change, list] of this.deltas) for (const [id, { requirement: r }] of list) for (const { place, hit } of this.specHits({ ...r, id }, change)) if (!at.has(`${place.file}:${place.line}`)) put(place, hit);
    if (this.docsShown) for (const s of this.project.index().sections()) put({ file: s.filePath, line: s.startLine }, this.sectionHit(s));
    const records = new Map([...this.records.values()].map(({ requirement: r }) => [r.file, r]));
    const out: Passage[] = [];
    const seen = new Set<string>();
    for (const file of this.servable) {
      if (!/\.(md|adoc)$/i.test(file)) continue;
      const record = records.get(file);
      if (record) {
        out.push({ text: runningText((this.read(file) ?? '').split(/\r?\n/).slice(record.line).filter((l) => !/^#+\s/.test(l))), hit: this.recordHit(record) });
        continue;
      }
      for (const { line, heading, lines } of headed((this.read(file) ?? '').split(/\r?\n/), (l) => at.has(`${file}:${l}`))) {
        const text = runningText(lines);
        const hit = at.get(`${file}:${line}`);
        // What a change removes has no page, and what it repeats is found already.
        if (!text || (!hit && changeOf(file) && /^#+\s+(Requirement|Scenario):/i.test(heading))) continue;
        const key = `${hit?.kind} ${hit?.title}\n${text}`;
        if (hit && hit.kind !== 'section' && seen.has(key)) continue;
        seen.add(key);
        out.push({ text, hit: hit ?? { part: this.part(file), kind: 'file', of: null, title: basename(file), context: `${file}:${line}`, href: sourceHref(file, line) } });
      }
    }
    return out;
  }

  private sectionHit(s: Section): SearchHit {
    return { part: this.part(s.filePath), kind: 'section', of: this.typesOf(s)[0] ?? null, title: s.heading, context: s.filePath, href: docHref(s.id) };
  }

  private recordHit(r: SpecRequirement): SearchHit {
    return { part: 'Design docs', kind: 'section', of: 'Decision', title: titleOf(r), context: r.file, href: docHref(r.id) };
  }

  /** How a requirement and its scenarios are found, with their places. */
  private specHits(r: SpecRequirement, change: string | null): { place: { file: string; line: number }; hit: SearchHit }[] {
    const hit = (kind: 'requirement' | 'scenario', title: string, context: string, id: string): SearchHit => ({ part: 'Requirements', kind, of: null, title, context, href: requirementHref(id, change) });
    const [name, of, gist] = [titleOf(r), this.label(r), gistOf(r)];
    return [
      { place: r, hit: hit('requirement', gist ? `${name}: ${gist}` : name, change ? `${of}, pending in ${change}` : of, r.id) },
      ...r.scenarios.map((s) => ({ place: s, hit: hit('scenario', s.name, `${of}, ${name}`, s.id) })),
    ];
  }

  /** The files whose text the pages can show. */
  files(): string[] {
    return [...this.servable];
  }

  wordList(): string[] {
    return this.words.map((w) => w.word);
  }

  /** The part of the search results that a file's names stand in. */
  private part(file: string): SearchPart {
    const docs = `${this.project.latDirName}/`;
    if (file.startsWith('openspec/')) return 'Requirements';
    if (file.startsWith(docs)) return /^tests(\/|\.md$)/.test(file.slice(docs.length)) ? 'Tests' : 'Design docs';
    const areas = this.areas(file);
    return areas.includes('code') ? 'Code' : areas.includes('test') ? 'Tests' : areas.includes('docs') ? 'Design docs' : 'Requirements';
  }

  /** Everything the search finds. */
  names(): SearchHit[] {
    const out: SearchHit[] = [];
    for (const { requirement: r } of this.rows.values()) out.push(...this.specHits(r, r.change).map((h) => h.hit));
    if (this.docsShown) out.push(...this.project.index().sections().map((s) => this.sectionHit(s)), ...[...this.records.values()].map((r) => this.recordHit(r.requirement)));
    for (const f of this.servable) out.push({ part: this.part(f), kind: 'file', of: null, title: basename(f), context: f, href: sourceHref(f) });
    for (const { path, text } of this.project.codeSources()) {
      if (!this.servable.has(path)) continue;
      const part = this.part(path);
      for (const s of scanFile(path, text)?.symbols ?? []) out.push({ part, kind: 'symbol', of: s.kind, title: s.parent ? `${s.parent}#${s.name}` : s.name, context: `${path}:${s.startLine}`, href: sourceHref(path, s.startLine) });
      if (this.areas(path).includes('test')) {
        for (const [i, line] of text.split(/\r?\n/).entries()) {
          const name = /^\s*describe\b/.test(line) ? undefined : TEST_NAME.exec(line)?.[2];
          if (name) out.push({ part: 'Tests', kind: 'test', of: null, title: name, context: `${path}:${i + 1}`, href: sourceHref(path, i + 1) });
        }
      }
    }
    return out;
  }

  private place(l: TraceLink): Place {
    return { file: l.file, line: l.line, title: l.symbol ?? l.test ?? basename(l.file), test: l.symbol === null && l.test !== null, kind: l.symbol && this.symbol(l.file, l.symbol)?.kind || null };
  }

  /** A declaration in a source file, by its name with what it is in, such as `Model#doc`. */
  private symbol(file: string, name: string): { kind: string; line: number } | null {
    let of = this.declared.get(file);
    if (!of) {
      of = new Map();
      for (const s of scanFile(file, this.project.text(file) ?? '')?.symbols ?? []) {
        const path = s.parent ? `${s.parent}#${s.name}` : s.name;
        if (!of.has(path)) of.set(path, { kind: s.kind, line: s.startLine });
      }
      this.declared.set(file, of);
    }
    return of.get(name) ?? null;
  }

  private runPlace(run: Run): Place {
    if (run.symbol) return { file: run.file, line: run.line, title: run.symbol, test: false, kind: this.symbol(run.file, run.symbol)?.kind ?? null };
    // A lat link on a test carries no name, so read it from the call below.
    const lines = (this.project.text(run.file) ?? '').split(/\r?\n/);
    const last = run.lines[run.lines.length - 1]!;
    const name = lines.slice(last, last + 4).map((l) => TEST_NAME.exec(l)?.[2]).find((n) => n);
    return { file: run.file, line: run.line, title: name ?? basename(run.file), test: name !== undefined, kind: null };
  }

  private render(text: string, targets: LinkTargets): string {
    return linkWords(renderMarkdown(text, targets), this.words);
  }

  /** `element` gives the address of an element in the text, when it has one of its own. */
  private targets(from: string, element?: LinkTargets['element']): LinkTargets {
    const index = this.project.index();
    return {
      elements: this.elements,
      element,
      wiki: (target) => {
        if (isSpecTarget(target)) {
          const record = this.docsShown ? this.recordOf(target)?.requirement : undefined;
          if (record) return { href: docHref(record.id), title: titleOf(record), code: false, icon: typeIcon('Decision') };
          const r = this.specs.resolve(target);
          if (r.kind === 'missing' || !this.rows.has(r.requirement.id)) return null;
          const at = r.kind === 'scenario' ? r.scenario : r.requirement;
          return { href: requirementHref(at.id, r.requirement.change), title: r.kind === 'scenario' ? at.name : titleOf(r.requirement), code: false, icon: typeIcon(r.kind === 'scenario' ? 'Scenario' : 'Requirement') };
        }
        const r = this.resolve(target);
        if (r.kind !== 'code' && !this.docsShown) return null;
        if (r.kind === 'section') return { href: docHref(r.id), title: r.section.heading, code: false, icon: sectionIcon(this.typesOf(r.section)) };
        if (r.kind === 'element') {
          const s = this.sectionAt(r.file, r.element.line);
          const id = r.element.attrs.id?.trim();
          return s && { href: docHref(s.id, id), title: id ? `${s.heading}: ${id}` : s.heading, code: false, icon: sectionIcon(this.typesOf(s)) };
        }
        if (r.kind !== 'code' || !this.servable.has(r.file)) return null;
        const s = r.symbol ? this.symbol(r.file, r.symbol) : null;
        return { href: sourceHref(r.file, s?.line ?? null), title: r.symbol ?? r.file, code: true, icon: symbolIcon(s?.kind ?? null) };
      },
      relative: (href) => {
        const [path = '', rest] = href.split('#');
        let decoded = path;
        try {
          decoded = decodeURIComponent(path);
        } catch {
          // Not an encoded path: use it as written.
        }
        const file = posix.normalize(decoded.startsWith('/') ? decoded.slice(1) : posix.join(posix.dirname(from), decoded));
        if (!this.servable.has(file)) return null;
        const first = index.files.get(file)?.flat[0] ?? [...this.records.values()].find((r) => r.requirement.file === file)?.requirement;
        return first && !rest ? docHref(first.id) : sourceHref(file);
      },
    };
  }
}

const headingLevel = (l: string): number => /^(#{1,6}|={1,6})\s/.exec(l)?.[1]!.length ?? 0;

const FENCE = /^\s*(```|~~~|----$)/;

/** The lines below each heading, up to the next one of any level; also from each line that `starts` a part of its own, such as a list item. */
function headed(lines: string[], starts: (line: number) => boolean): { line: number; heading: string; lines: string[] }[] {
  const out: { line: number; heading: string; lines: string[] }[] = [];
  let fence = false;
  for (const [i, l] of lines.entries()) {
    if (FENCE.test(l)) fence = !fence;
    if (!fence && headingLevel(l)) out.push({ line: i + 1, heading: l, lines: [] });
    else if (!fence && starts(i + 1)) out.push({ line: i + 1, heading: l, lines: [l] });
    else out[out.length - 1]?.lines.push(l);
  }
  return out;
}

/** The same for a name and a passage of the same thing; a file's passages have their lines. */
const hitKey = (h: SearchHit): string => (h.kind === 'file' ? `file ${h.context.replace(/:\d+$/, '')}` : h.href);

/** The last line of the heading's block that starts at `from`: up to the next heading of its level or above. */
function blockEnd(lines: string[], from: number): number {
  const own = headingLevel(lines[from - 1] ?? '');
  if (!own) return from;
  let end = from;
  let fence = false;
  for (let i = from; i < lines.length; i++) {
    const l = lines[i]!;
    if (FENCE.test(l)) fence = !fence;
    else if (!fence && headingLevel(l) && headingLevel(l) <= own) break;
    if (l.trim()) end = i + 1;
  }
  return end;
}

/** The first paragraph of the comment that ends above a line, without its marks and the links of `tg` and `lat`. */
function commentAbove(lines: string[], line: number): string {
  const out: string[] = [];
  for (let i = line - 2; i >= 0 && /^\s*(\/\/|\/?\*|#(?!\[|!|include|define))/.test(lines[i]!); i--) {
    const text = lines[i]!.replace(/^\s*(\/{2,}[/!]?|\/?\*+\/?|#+)\s?/, '').replace(/\s*\*\/\s*$/, '').trim();
    if (!/^@(tg|lat)\b/.test(text)) out.unshift(text);
    if (/^\s*\/\*/.test(lines[i]!)) break;
  }
  const start = out.findIndex(Boolean);
  const end = out.findIndex((l, i) => i > start && (!l || l.startsWith('@')));
  return start < 0 || out[start]!.startsWith('@') ? '' : out.slice(start, end < 0 ? undefined : end).join(' ');
}

const sameName = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').toLowerCase() === b.replace(/\s+/g, ' ').toLowerCase();

/** The tags of elements and of those inside them, in lower case. */
const tags = (elements: ElementSchema[]): string[] => elements.flatMap((e) => [e.tag.toLowerCase(), ...tags(e.elements)]);

const emptyTotals = (show: Show): Totals => ({ requirements: 0, complete: 0, codeOnly: 0, testsOnly: 0, neither: 0, scenarios: 0, testedScenarios: show.test === 'off' ? null : 0 });

/**
 * The links in source comments without those of an area that is off. A link belongs to the area its name says, so that
 * `verifies` in a code file is a test, and is gone as well when its whole file is off.
 */
function linksShown(annotations: Annotation[], areas: (file: string) => Area[], show: Show): Annotation[] {
  const of = new Map<string, Area[]>();
  return annotations.flatMap((a) => {
    let file = of.get(a.file);
    if (!file) of.set(a.file, (file = areas(a.file)));
    const own = file.includes('code') ? 'code' : (file[0] ?? 'code');
    const edges = file.length && file.every((x) => show[x] === 'off') ? [] : a.edges.filter((e) => show[e.type === 'verifies' ? 'test' : e.type === 'implements' ? 'code' : own] !== 'off');
    return edges.length ? [{ ...a, edges }] : [];
  });
}

function count(t: Totals, r: RequirementTrace, show: Show): void {
  t.requirements++;
  const code = show.code !== 'off' && r.implemented;
  const tests = show.test !== 'off' && r.verified;
  t[(code || show.code === 'off') && (tests || show.test === 'off') ? 'complete' : code ? 'codeOnly' : tests ? 'testsOnly' : 'neither']++;
  t.scenarios += r.scenarios.length;
  if (t.testedScenarios !== null) t.testedScenarios += r.scenarios.filter((s) => s.verifiedBy.length).length;
}

function uniquePlaces(places: Place[]): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    const key = `${p.file}\n${p.test ? p.line : p.title}`;
    return !seen.has(key) && !!seen.add(key);
  });
}

/** A requirement's or scenario's lines, under the first of `ids` the index knows. */
function linesOf(specs: SpecIndex, ...ids: string[]): string[] {
  for (const id of ids) {
    const s = specs.source(id);
    if (s) return s.lines.map((l) => l.text);
  }
  return [];
}

const textOf = (specs: SpecIndex, r: SpecRequirement): string => requirementText(r, linesOf(specs, r.id));

/** Text with its links by their name. */
const unlinked = (s: string): string => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t: string, alias?: string) => alias ?? t.split('#').pop()!);
/** A paragraph on one line: links by their name, and no markup but its `code`. */
const inline = (s: string): string => unlinked(s.trim().replace(/\s+/g, ' ')).replace(/\*\*/g, '');
/** A summary as plain text: links by their name, no markup. */
const plain = (s: string): string => unlinked(s).replace(/[`*]/g, '');

function isFile(p: string): boolean {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}
