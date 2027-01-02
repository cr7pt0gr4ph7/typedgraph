import { levenshtein } from '../latmd/index.js';
import { withoutTgComments } from '../latmd/comments.js';
import { elementsAround, ownElementProps, type ElementProps } from '../latmd/markdown.js';
import { mergeBlocks, readSectionProps, REQUIREMENT_DERIVED, SCENARIO_DERIVED, withoutDerived, type PropertyBlock, type PropertyIssue, type SectionProps } from '../latmd/properties.js';
import { scanElements, type ElementOccurrence } from '../elements/scan.js';
import { frameworkOfTarget, locateSpecFile, parseSpecFile, SPEC_FRAMEWORKS, specFramework, type SpecFrameworkId, type SpecFrameworkInfo, type SpecLocation } from './frameworks.js';

/** One OpenSpec file to index: project-relative posix path and text. */
export interface SpecFile {
  path: string;
  text: string;
  /** Framework and group, for files outside the conventional folders (an ADR folder named in `.adr-dir`); else read from the path. */
  at?: SpecLocation;
}

export interface SpecScenario {
  /** `<scheme>:<group>#<requirement>#<scenario>` with the names as written. */
  id: string;
  name: string;
  file: string;
  /** 1-based line of the `#### Scenario:` heading, criterion or numbered scenario. */
  line: number;
  /** Other names that resolve to it, such as a bare criterion number. */
  aliases?: string[];
  /** Graph labels beyond `Scenario`, such as `AcceptanceCriterion`. */
  labels?: string[];
  /** Framework facts such as the EARS pattern or the scenario text. */
  props?: Record<string, string>;
  /** Properties from the `<!-- @tg: {…} -->` comments below its heading. */
  own?: SectionProps;
}

export interface SpecRequirement {
  /** `<scheme>:<group>#<requirement>` (or `adr:<number>`) with the names as written. */
  id: string;
  /** The OpenSpec capability, Spec Kit feature, Kiro spec or BMAD epic folder; `adr` for decision records. */
  capability: string;
  name: string;
  /** The first paragraph under the heading, normally the SHALL sentence. */
  text: string;
  file: string;
  line: number;
  /** `active` from `openspec/specs/`, `pending` from an unarchived change or a proposed record, `retired` for superseded, deprecated or rejected decisions. */
  status: 'active' | 'pending' | 'retired';
  /** The change that adds or modifies it, for pending requirements. */
  change: string | null;
  /** Active changes that remove or rename this requirement. */
  removedBy: string[];
  scenarios: SpecScenario[];
  /** Framework it was read from (default `openspec`). */
  framework?: SpecFrameworkId;
  /** `requirement`, or `decision` for decision records, which become `Decision` nodes and need no tests. */
  kind?: 'requirement' | 'decision';
  /** Graph labels beyond the base type, such as `UserStory` or `ADR`. */
  labels?: string[];
  /** Other names that resolve to it: a user story title, an ADR number without zeros, a slug. */
  aliases?: string[];
  /** Framework facts such as priority, title or the ADR status. */
  props?: Record<string, string>;
  /** Properties from the `<!-- @tg: {…} -->` comment below its heading. */
  own?: SectionProps;
  /** Typed edges the file itself states, such as an ADR that supersedes another. */
  relations?: { type: string; target: string }[];
}

/** A block-level XML element inside a spec file, with the requirement or scenario it sits under. */
export interface SpecElement {
  /** The document it is addressed in: `adr:0003`, or `<scheme><group>` such as `openspec:auth`. */
  doc: string;
  /** `<doc>#^<id>` for an element with an `id`; else null. */
  id: string | null;
  file: string;
  element: ElementOccurrence;
  /** Id of the requirement or scenario above it in the file. */
  owner: string;
  /** The element it is nested in, if any. */
  parent: SpecElement | null;
}

export type SpecResolution =
  | { kind: 'requirement'; requirement: SpecRequirement }
  | { kind: 'scenario'; requirement: SpecRequirement; scenario: SpecScenario }
  | { kind: 'missing'; message: string; suggestion: string | null };

/** The full source of a requirement or scenario. */
export interface SpecSource {
  file: string;
  /** Its lines with their 1-based numbers; a requirement's leave out its scenarios, which have their own. */
  lines: { line: number; text: string }[];
}

export const SPEC_SCHEME = 'openspec:';

/** True for targets in a spec framework's scheme (`openspec:`, `speckit:`, `kiro:`, `bmad:`, `gsd:`, `openflow:`, `adr:`), which the spec index resolves instead of the lattice. */
export function isSpecTarget(target: string): boolean {
  return frameworkOfTarget(target) !== undefined;
}

const norm = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const REQ = /^###\s+Requirement:\s*(.+?)\s*$/;
const SCEN = /^####\s+Scenario:\s*(.+?)\s*$/;
const DELTA = /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements\s*$/i;
const RENAME_FROM = /^\s*-\s*FROM:\s*`?###\s+Requirement:\s*(.+?)`?\s*$/i;

interface ParsedSpec {
  requirements: SpecRequirement[];
  /** Requirement names a change removes or renames away. */
  removed: string[];
}

/**
 * Parse one spec file. `capability` is its folder name; `change` is null for
 * `openspec/specs/` and the change name for a delta, where only ADDED and
 * MODIFIED requirements are taken and REMOVED or RENAMED names are collected.
 */
export function parseSpec(path: string, text: string, capability: string, change: string | null): ParsedSpec {
  const lines = text.split(/\r?\n/);
  const requirements: SpecRequirement[] = [];
  const removed: string[] = [];
  let fence: string | null = null;
  let delta: string | null = change ? null : 'MAIN';
  let current: SpecRequirement | null = null;
  let wantText = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const f = FENCE.exec(line);
    if (f) {
      if (!fence) fence = f[1]![0]!;
      else if (f[1]![0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const d = DELTA.exec(line);
    if (d && change) {
      delta = d[1]!.toUpperCase();
      current = null;
      continue;
    }
    if (/^##\s/.test(line)) {
      if (change) delta = null;
      current = null;
      continue;
    }
    if (delta === 'REMOVED' || delta === 'RENAMED') {
      const r = delta === 'REMOVED' ? REQ.exec(line) : RENAME_FROM.exec(line);
      if (r) removed.push(r[1]!);
      continue;
    }
    if (delta !== 'MAIN' && delta !== 'ADDED' && delta !== 'MODIFIED') continue;
    const r = REQ.exec(line);
    if (r) {
      const name = r[1]!;
      current = { id: `${SPEC_SCHEME}${capability}#${name}`, capability, name, text: '', file: path, line: i + 1, status: change ? 'pending' : 'active', change, removedBy: [], scenarios: [], framework: 'openspec' };
      requirements.push(current);
      wantText = true;
      continue;
    }
    const s = SCEN.exec(line);
    if (s && current) {
      current.scenarios.push({ id: `${current.id}#${s[1]!}`, name: s[1]!, file: path, line: i + 1 });
      wantText = false;
      continue;
    }
    if (current && wantText) {
      if (line.trim()) current.text = current.text ? `${current.text} ${line.trim()}` : line.trim();
      else if (current.text) wantText = false;
    }
  }
  return { requirements, removed };
}

const fwOf = (r: SpecRequirement): SpecFrameworkInfo => specFramework(r.framework ?? 'openspec')!;

/** A requirement's group as `tg trace` and `capabilities()` name it: bare for OpenSpec, `<scheme><group>` otherwise, `adr` for decision records. */
export function qualifiedGroup(r: SpecRequirement): string {
  const fw = fwOf(r);
  return fw.id === 'openspec' ? r.capability : fw.flat ? fw.id : `${fw.scheme}${r.capability}`;
}

/**
 * Every requirement and scenario of a project's spec frameworks, addressable as
 * `openspec:<capability>#<requirement>[#<scenario>]`, `speckit:<feature>#FR-001`,
 * `kiro:<spec>#Requirement 1#1.2`, `bmad:prd#FR1` or `adr:0003`. Lookups ignore
 * case and collapse whitespace and accept each requirement's aliases; a target
 * without a scheme is OpenSpec; a main-spec requirement wins over a pending one.
 */
// @tg: implements:: [[cli#Requirement trace]] {since: "2026-10-08"}
// @lat: [[cli#Requirement trace]]
// @tg: implements:: [[openspec:tg-trace#OpenSpec reader]]
// @tg: implements:: [[openspec:tg-trace#Requirement ids]]
// @tg: implements:: [[openspec:spec-frameworks#Framework ids]]
export class SpecIndex {
  private byKey = new Map<string, SpecRequirement>();
  /** `<scheme><group>` and, for groups like `001-auth`, `<scheme>auth`, to the group as written. */
  private caps = new Map<string, string>();
  private all: SpecRequirement[] = [];
  private elementList: SpecElement[] = [];
  private elementIdx = new Map<string, SpecElement>();
  private texts = new Map<string, string>();
  private issues: (PropertyIssue & { file: string; unowned?: true })[] = [];
  private propsAt = new Set<string>();
  private ownedByElement: (ElementProps & { file: string })[] = [];
  /** MODIFIED requirements of unarchived changes, by the id of the main requirement they will replace. */
  private modified = new Map<string, SpecRequirement[]>();
  private byIdCache: Map<string, { r: SpecRequirement; at: SpecRequirement | SpecScenario }> | null = null;

  constructor(files: SpecFile[] = []) {
    const main: SpecRequirement[] = [];
    const pending: SpecRequirement[] = [];
    const removed: { capability: string; name: string; change: string }[] = [];
    const parsedFiles: { path: string; text: string; elements: ElementOccurrence[]; at: SpecLocation; requirements: SpecRequirement[] }[] = [];
    for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
      const at = f.at ?? locateSpecFile(f.path);
      if (!at) continue;
      const comments = readSectionProps(f.text);
      const prose = withoutTgComments(comments.text);
      const p = parseSpecFile(f.path, prose, at);
      const elements = p.requirements.length && f.text.includes('<') ? scanElements(prose) : [];
      this.attachProps(f.path, comments, p.requirements, elements);
      (at.change ? pending : main).push(...p.requirements);
      for (const name of p.removed) removed.push({ capability: at.group, name, change: at.change! });
      parsedFiles.push({ path: f.path, text: f.text, elements, at, requirements: p.requirements });
    }
    for (const r of [...main, ...pending]) {
      const fw = fwOf(r);
      const key = this.key(fw, r.capability, r.name);
      const shadowed = this.byKey.get(key);
      if (shadowed) {
        // A MODIFIED requirement keeps the main one, plus any scenario the change adds.
        if (r.change) this.modified.set(shadowed.id, [...(this.modified.get(shadowed.id) ?? []), r]);
        for (const sc of r.scenarios) if (!shadowed.scenarios.some((x) => norm(x.name) === norm(sc.name))) shadowed.scenarios.push({ ...sc, id: `${shadowed.id}#${sc.name}` });
        continue;
      }
      this.byKey.set(key, r);
      for (const a of r.aliases ?? []) if (!this.byKey.has(this.key(fw, r.capability, a))) this.byKey.set(this.key(fw, r.capability, a), r);
      this.all.push(r);
      const cap = `${fw.scheme}${norm(fw.flat ? fw.id : r.capability)}`;
      if (!this.caps.has(cap)) this.caps.set(cap, fw.flat ? fw.id : r.capability);
      const short = /^\d+[-_](.+)$/.exec(r.capability);
      if (short && !fw.flat && !this.caps.has(`${fw.scheme}${norm(short[1]!)}`)) this.caps.set(`${fw.scheme}${norm(short[1]!)}`, r.capability);
    }
    for (const x of removed) this.byKey.get(this.key(specFramework('openspec')!, x.capability, x.name))?.removedBy.push(x.change);
    for (const f of parsedFiles) this.indexElements(f.path, f.text, f.elements, f.at, f.requirements);
  }

  /** Give each requirement and scenario of one file the properties written in its part of the file. */
  // @tg: implements:: [[openspec:section-properties#Properties of requirements and scenarios]]
  // @tg: implements:: [[openspec:section-properties#Properties of requirements in lists]]
  private attachProps(file: string, { blocks, issues: unread }: ReturnType<typeof readSectionProps>, requirements: SpecRequirement[], elements: ElementOccurrence[]): void {
    const issues: (PropertyIssue & { unowned?: true })[] = [...unread];
    const byItem = new Map<SpecRequirement | SpecScenario, PropertyBlock[]>();
    const starts = new Map([...requirements.flatMap((r) => r.scenarios), ...requirements].map((x) => [x.line, x] as const));
    for (const b of blocks) {
      const around = elementsAround(elements, b.line);
      const named = around.find((e) => e.attrs.id?.trim());
      const props = around.length ? ownElementProps(b, named ?? around[0]!, !named, issues) : undefined;
      if (props) this.ownedByElement.push({ file, line: b.line, props });
      if (named) {
        this.propsAt.add(`${file}:${b.line}`);
        continue;
      }
      // The innermost list item or section around it that is a requirement or scenario: a comment below `#### Notes` is the requirement's.
      const at = [...b.items, ...b.sections].flatMap((line) => starts.get(line) ?? [])[0];
      if (!at) {
        issues.push({ line: b.line, message: 'property comment belongs to no requirement or scenario, so nothing carries its properties; below a list item it has to be indented', unowned: true });
        continue;
      }
      this.propsAt.add(`${file}:${b.line}`);
      byItem.set(at, [...(byItem.get(at) ?? []), around.length ? { ...b, values: props?.values ?? {} } : b]);
    }
    for (const [at, list] of byItem) {
      const r = 'scenarios' in at;
      const own = withoutDerived(mergeBlocks(at.line, list), [...(r ? REQUIREMENT_DERIVED : SCENARIO_DERIVED), ...Object.keys(at.props ?? {})], r ? (at.kind === 'decision' ? 'decision record' : 'requirement') : 'scenario', issues);
      if (own) at.own = own;
    }
    this.issues.push(...issues.map((i) => ({ file, ...i })));
  }

  /** Properties written inside elements of the spec files; `elementProperties` finds the node each belongs to. */
  elementProps(): (ElementProps & { file: string })[] {
    return this.ownedByElement;
  }

  /** These properties of a section without the ones that belong to requirements, scenarios, decision records or their elements. */
  withoutOwned(file: string, own: SectionProps): SectionProps | undefined {
    const rest = own.blocks.filter((b) => !this.propsAt.has(`${file}:${b.line}`));
    return rest.length === own.blocks.length ? own : mergeBlocks(own.heading, rest);
  }

  /** Property comments, or parts of them, that cannot be read; `unowned` when no requirement or scenario is around it. */
  propertyIssues(): (PropertyIssue & { file: string; unowned?: true })[] {
    return this.issues;
  }

  /** Elements of one spec file, each owned by the requirement or scenario above it. */
  // @tg: implements:: [[openspec:document-elements#Elements in spec files]]
  private indexElements(path: string, text: string, elements: ElementOccurrence[], at: SpecLocation, parsed: SpecRequirement[]): void {
    this.texts.set(path, text);
    if (!elements.length) return;
    const fw = specFramework(at.framework)!;
    // Owners in file order; a requirement shadowed by an earlier one (a MODIFIED delta) maps to the one kept.
    const owners: { line: number; id: string }[] = [];
    for (const r of parsed) {
      const kept = this.byKey.get(this.key(fw, r.capability, r.name)) ?? r;
      owners.push({ line: r.line, id: kept.id });
      for (const sc of r.scenarios) owners.push({ line: sc.line, id: kept.scenarios.find((x) => norm(x.name) === norm(sc.name))?.id ?? sc.id });
    }
    owners.sort((a, b) => a.line - b.line);
    const ownerAt = (line: number) => [...owners].reverse().find((o) => o.line <= line)?.id ?? owners[0]!.id;
    const doc = fw.flat ? (this.byKey.get(this.key(fw, '', parsed[0]!.name))?.id ?? parsed[0]!.id) : `${fw.scheme}${at.group}`;
    const walk = (list: ElementOccurrence[], parent: SpecElement | null) => {
      for (const element of list) {
        const name = element.attrs.id?.trim();
        const e: SpecElement = { doc, id: name ? `${doc}#^${name}` : null, file: path, element, owner: ownerAt(element.line), parent };
        this.elementList.push(e);
        if (e.id && !this.elementIdx.has(e.id.toLowerCase())) this.elementIdx.set(e.id.toLowerCase(), e);
        walk(element.children, e);
      }
    };
    walk(elements, null);
  }

  /** Text of a spec file, for reading the elements, headings and typed edge lines inside it. */
  fileText(path: string): string | null {
    return this.texts.get(path) ?? null;
  }

  /** Every element in the spec files, parents before children. */
  elements(): SpecElement[] {
    return this.elementList;
  }

  /**
   * The element a `<doc>#^<id>` target names: `adr:3#^redis` (any alias of the
   * record), `openspec:auth#^lockout` (any spelling of the group). Null when the
   * target has no `#^` or names no element.
   */
  // @tg: implements:: [[openspec:document-elements#Addressing by id]]
  element(target: string): SpecElement | null {
    const at = target.indexOf('#^');
    if (at === -1) return null;
    const docPart = target.slice(0, at);
    const name = target.slice(at + 2).trim();
    const fw = frameworkOfTarget(docPart);
    if (!fw) return null;
    let doc: string | null = null;
    if (fw.flat) {
      const r = this.resolve(docPart);
      doc = r.kind === 'requirement' ? r.requirement.id : null;
    } else {
      const g = this.caps.get(`${fw.scheme}${norm(docPart.slice(fw.scheme.length))}`);
      doc = g ? `${fw.scheme}${g}` : null;
    }
    return doc ? (this.elementIdx.get(`${doc}#^${name}`.toLowerCase()) ?? null) : null;
  }

  /**
   * All of the text of a requirement or scenario, by its id as in the graph: every paragraph of a requirement and the
   * steps of a scenario, where the graph's `text` keeps the first paragraph only. Null for an unknown id.
   */
  // @tg: implements:: [[openspec:tg-roles#Role content]]
  source(id: string): SpecSource | null {
    this.byIdCache ??= new Map(this.all.flatMap((r) => [[r.id, { r, at: r }] as const, ...r.scenarios.map((sc) => [sc.id, { r, at: sc }] as const)]));
    const hit = this.byIdCache.get(id);
    const text = hit && this.texts.get(hit.at.file);
    if (!hit || text === undefined) return null;
    const { r, at } = hit;
    // OpenFlow writes these as data in the frontmatter, which the reader already put into words.
    if (r.framework === 'openflow' && /(?:^|\/)spec\.md$/.test(r.file)) return { file: at.file, lines: [r.props?.title, r.text].filter((t) => t).map((t) => ({ line: at.line, text: t! })) };
    const lines = text.split(/\r?\n/);
    // Where another requirement or scenario of the file starts, this one's list item or paragraph ends.
    const starts = new Set([...this.byIdCache.values()].filter((x) => x.at.file === at.file && x.at !== at).map((x) => x.at.line - 1));
    const end = r.framework === 'adr' ? lines.length : blockEnd(lines, at.line - 1, starts);
    const inner = at === r ? r.scenarios.filter((sc) => sc.file === r.file).map((sc) => [sc.line - 1, blockEnd(lines, sc.line - 1, starts)] as const) : [];
    const own = lines.slice(at.line - 1, end).map((t, i) => ({ line: at.line + i, text: t })).filter((l) => !inner.some(([from, to]) => from <= l.line - 1 && l.line - 1 < to));
    while (own.length && !own[own.length - 1]!.text.trim()) own.pop();
    return { file: at.file, lines: own };
  }

  /**
   * What a requirement says, scenarios included and its own name left out, as the text a reader's explanation of it
   * depends on; `pending` has the same for each unarchived change that modifies it. `@tg` comments are bookkeeping, not
   * content. Null for an id that names no requirement.
   */
  // @tg: implements:: [[openspec:tg-docs-trace#Reviewed fingerprints]]
  content(id: string): { file: string; lines: { line: number; text: string }[]; pending: { change: string; lines: { line: number; text: string }[] }[] } | null {
    const r = this.all.find((x) => x.id === id);
    if (!r) return null;
    return { file: r.file, lines: this.contentLines(r), pending: (this.modified.get(id) ?? []).map((m) => ({ change: m.change!, lines: this.contentLines(m) })) };
  }

  private contentLines(r: SpecRequirement): { line: number; text: string }[] {
    if (r.framework === 'openflow' && /(?:^|\/)spec\.md$/.test(r.file)) return [r.props?.title, r.text].filter((t) => t).map((t) => ({ line: r.line, text: t! }));
    // `@tg:` comments are bookkeeping that readers of the spec never see.
    const lines = withoutTgComments(this.texts.get(r.file) ?? '').split(/\r?\n/);
    const own = r.scenarios.filter((sc) => sc.file === r.file).map((sc) => sc.line - 1);
    const starts = new Set([...this.all.filter((x) => x.file === r.file).flatMap((x) => [x.line - 1, ...x.scenarios.filter((sc) => sc.file === r.file).map((sc) => sc.line - 1)])].filter((l) => l !== r.line - 1));
    const wanted = new Set<number>();
    for (const at of [r.line - 1, ...own]) {
      const end = at === r.line - 1 && r.framework === 'adr' ? lines.length : blockEnd(lines, at, starts);
      for (let i = at; i < end; i++) wanted.add(i);
    }
    // The heading is the name, which links spell out; an item or table row is name and text at once.
    if (/^#{1,6}\s/.test(lines[r.line - 1] ?? '')) wanted.delete(r.line - 1);
    return [...wanted].sort((a, b) => a - b).map((i) => ({ line: i + 1, text: lines[i]! })).filter((l) => l.text.trim());
  }

  private key(fw: SpecFrameworkInfo, group: string, name: string): string {
    return fw.flat ? `${fw.scheme}${norm(name)}` : `${fw.scheme}${norm(group)}#${norm(name)}`;
  }

  requirements(): SpecRequirement[] {
    return this.all;
  }

  /** Frameworks that contributed at least one requirement, in registry order. */
  frameworks(): SpecFrameworkId[] {
    const seen = new Set(this.all.map((r) => r.framework ?? 'openspec'));
    return SPEC_FRAMEWORKS.filter((f) => seen.has(f.id)).map((f) => f.id);
  }

  /** Groups as `qualifiedGroup` names them, sorted. */
  capabilities(): string[] {
    return [...new Set(this.all.map(qualifiedGroup))].sort();
  }

  /** The framework and group a capability argument names: `auth`, `openspec:auth`, `speckit:001-auth`, `speckit:auth` or `adr`. */
  private group(name: string): { fw: SpecFrameworkInfo; group: string } | null {
    const fw = frameworkOfTarget(name) ?? (specFramework(norm(name)) ?? specFramework('openspec'))!;
    const body = frameworkOfTarget(name) ? name.slice(fw.scheme.length) : specFramework(norm(name)) ? '' : name;
    if (fw.flat) return body === '' && this.all.some((r) => fwOf(r) === fw) ? { fw, group: fw.id } : null;
    if (!body) return null;
    const g = this.caps.get(`${fw.scheme}${norm(body)}`);
    return g ? { fw, group: g } : null;
  }

  hasCapability(name: string): boolean {
    return this.group(name) !== null;
  }

  /** Requirements of one capability, feature, spec or framework group, in file order. */
  ofCapability(name: string): SpecRequirement[] {
    const g = this.group(name);
    if (!g) return [];
    return this.all.filter((r) => fwOf(r) === g.fw && (g.fw.flat || norm(r.capability) === norm(g.group)));
  }

  /** What a frontmatter entry names: a whole group, or one requirement. */
  entries(entry: string): SpecRequirement[] {
    if (!entry.includes('#') && this.hasCapability(entry)) return this.ofCapability(entry);
    const r = this.resolve(entry);
    return r.kind === 'missing' ? [] : [r.requirement];
  }

  /** Resolve `<scheme>:<group>#<requirement>[#<scenario>]` or `adr:<record>[#...]`; without a scheme, OpenSpec. */
  resolve(target: string): SpecResolution {
    const fw = frameworkOfTarget(target) ?? specFramework('openspec')!;
    const body = frameworkOfTarget(target) ? target.slice(fw.scheme.length) : target;
    const parts = body.split('#');
    const fwReqs = () => this.all.filter((r) => fwOf(r) === fw);
    if (!this.all.some((r) => fwOf(r) === fw)) return { kind: 'missing', message: `no ${fw.name} ${fw.flat ? 'records' : 'specs'} in this project`, suggestion: null };
    let r: SpecRequirement | undefined;
    let rest: string[];
    if (fw.flat) {
      const [req = '', ...more] = parts;
      r = this.byKey.get(this.key(fw, '', req));
      rest = more;
      if (!r) {
        const near = closest(req, fwReqs().flatMap((x) => [x.name, ...(x.aliases ?? [])]));
        return { kind: 'missing', message: `no ${fw.name.toLowerCase()} "${req}"`, suggestion: near ? `${fw.scheme}${near}` : null };
      }
    } else {
      const [cap = '', req, ...more] = parts;
      const g = this.caps.get(`${fw.scheme}${norm(cap)}`);
      const label = fw.id === 'openspec' ? 'OpenSpec capability' : `${fw.name} group`;
      if (!g) {
        const near = closest(cap, [...new Set(fwReqs().map((x) => x.capability))]);
        return { kind: 'missing', message: `no ${label} "${cap}"`, suggestion: near ? `${fw.scheme}${near}` : null };
      }
      if (!req) return { kind: 'missing', message: `"${target}" names a ${fw.id === 'openspec' ? 'capability' : 'group'}; add #<requirement>`, suggestion: null };
      r = this.byKey.get(this.key(fw, g, req));
      rest = more;
      if (!r) {
        const near = closest(req, this.all.filter((x) => fwOf(x) === fw && norm(x.capability) === norm(g)).map((x) => x.name));
        return { kind: 'missing', message: `no requirement "${req}" in ${fw.id === 'openspec' ? 'capability' : fw.name} "${g}"`, suggestion: near ? `${fw.scheme}${g}#${near}` : null };
      }
    }
    if (!rest.length) return { kind: 'requirement', requirement: r };
    const scenario = rest.join('#');
    const s = r.scenarios.find((x) => norm(x.name) === norm(scenario)) ?? r.scenarios.find((x) => (x.aliases ?? []).some((a) => norm(a) === norm(scenario)));
    if (s) return { kind: 'scenario', requirement: r, scenario: s };
    const near = closest(scenario, r.scenarios.map((x) => x.name));
    return { kind: 'missing', message: `no scenario "${scenario}" in requirement "${r.name}"`, suggestion: near ? `${r.id}#${near}` : null };
  }
}

/** The candidate nearest to `query` by edit distance, if reasonably close. */
function closest(query: string, candidates: string[]): string | null {
  const q = norm(query);
  let best: string | null = null;
  let bestD = Infinity;
  for (const c of candidates) {
    const d = levenshtein(q, norm(c));
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best !== null && bestD <= Math.max(2, Math.floor(q.length * 0.4)) ? best : null;
}

/**
 * The 0-based line after the block that starts at `at`: a heading's block runs to the next heading of its level or
 * above, a list item's to the next item or unindented paragraph, a table row is one line, and a paragraph ends at a
 * blank line. `starts` are lines other blocks start on, which end an item or a paragraph too.
 */
function blockEnd(lines: readonly string[], at: number, starts: ReadonlySet<number>): number {
  const first = lines[at] ?? '';
  const level = /^(#{1,6})\s/.exec(first)?.[1]!.length ?? 0;
  if (/^\s*\|/.test(first)) return at + 1;
  const item = /^(\s*)(?:[-*+]|\d+[.)])\s/.exec(first);
  const indent = item ? item[1]!.length : 0;
  let fence: string | null = null;
  let blank = false;
  for (let i = at + 1; i < lines.length; i++) {
    const line = lines[i]!;
    const f = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]![0] ?? null;
    if (f && (fence === null || fence === f)) {
      if (!level && fence === null && blank && line.search(/\S/) <= indent) return i;
      fence = fence === null ? f : null;
      blank = false;
      continue;
    }
    if (fence) continue;
    const h = /^(#{1,6})\s/.exec(line);
    if (h && (!level || h[1]!.length <= level)) return i;
    if (level) continue;
    if (starts.has(i)) return i;
    if (!line.trim()) {
      if (!item) return i;
      blank = true;
      continue;
    }
    const col = line.search(/\S/);
    if (item && col <= indent && (blank || /^\s*(?:[-*+]|\d+[.)])\s/.test(line))) return i;
    blank = false;
  }
  return lines.length;
}
