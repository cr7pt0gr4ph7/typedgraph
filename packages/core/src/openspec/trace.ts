import type { Annotation } from '../code/annotations.js';
import type { Props } from '../edges/props.js';
import { isSpecTarget, type SpecIndex, type SpecRequirement, type SpecScenario } from './index.js';

/** Where an annotation edge to a requirement or scenario was written. */
export interface TraceLink {
  type: string;
  file: string;
  line: number;
  /** `Class#method` or a top-level name when the annotation sits on a declaration. */
  symbol: string | null;
  /** The test name when the annotation sits on a test call. */
  test: string | null;
}

/** A part of the documentation with a `describes` edge to the requirement. */
export interface DocumentLink {
  /** The section, element or note the edge starts at. */
  id: string;
  /** The requirement it describes. */
  requirement: string;
  file: string;
  line: number;
  confidence: string | null;
}

export interface ScenarioTrace {
  scenario: SpecScenario;
  verifiedBy: TraceLink[];
}

export interface RequirementTrace {
  requirement: SpecRequirement;
  implementedBy: TraceLink[];
  /** `verifies` edges to the requirement itself. */
  verifiedBy: TraceLink[];
  /** Any other edge type to the requirement or its scenarios. */
  other: TraceLink[];
  scenarios: ScenarioTrace[];
  /** lat.md files whose `openspec:` or `specs:` frontmatter names the requirement or its group. */
  documentedIn: string[];
  /** Parts of the documentation with a `describes` edge to it. */
  documentedBy: DocumentLink[];
  /** What its `docs` property says: it needs documentation, or needs none; null when it says neither. */
  docs: 'required' | 'omit' | null;
  implemented: boolean;
  verified: boolean;
  documented: boolean;
}

export interface TraceDoc {
  /** Project-relative lattice file. */
  file: string;
  /** Frontmatter entries: `openspec:` ones as written and `specs:` ones with their scheme. */
  openspec: string[];
}

/** The `docs` property of a requirement or section, when it has one of the values the docs ontology declares. */
export function docsNeed(values: Readonly<Record<string, unknown>> | undefined): RequirementTrace['docs'] {
  const v = values?.docs;
  return v === 'required' || v === 'omit' ? v : null;
}

export type TraceGap = 'unimplemented' | 'unverified' | 'undocumented';

/** What a requirement lacks; a retired one lacks nothing, and one marked `docs: omit` no documentation. */
// @tg: implements:: [[openspec:tg-docs-trace#Required and omitted documentation]]
export function traceGapsOf(r: RequirementTrace): TraceGap[] {
  if (r.requirement.status === 'retired') return [];
  return [...(r.implemented ? [] : ['unimplemented' as const]), ...(r.verified ? [] : ['unverified' as const]), ...(r.documented || r.docs === 'omit' ? [] : ['undocumented' as const])];
}

/** Whether a requirement is unfinished: missing documentation counts only when it is marked `docs: required`. */
export const isTraceGap = (r: RequirementTrace): boolean => traceGapsOf(r).some((g) => g !== 'undocumented' || r.docs === 'required');

/**
 * The traceability matrix: for every requirement, the annotations that
 * implement or verify it and the docs that describe it: lattice files that name
 * it in their frontmatter and sections with a `describes` edge. A requirement
 * is implemented when an `implements` edge reaches it or one of its scenarios,
 * and verified when every scenario has a `verifies` edge (or, with no
 * scenarios, the requirement has one). Decision records need no test, so they
 * count as verified. Negative edges are ignored. It is documented when a
 * `describes` edge reaches it; `describes` is null in a project that does not say
 * which files are its documentation, where a lattice file's frontmatter counts. `need` reads the `docs` property of a
 * requirement where the ontology is known, since a mark inside an element may be the element's own.
 */
// @tg: implements:: [[cli#Requirement trace]] {since: "2026-10-08"}
// @lat: [[cli#Requirement trace]]
// @tg: implements:: [[openspec:tg-trace#Trace command]]
// @tg: implements:: [[openspec:spec-frameworks#Trace across frameworks]]
// @tg: implements:: [[openspec:tg-docs-trace#Documentation in the trace]]
export function traceRequirements(specs: SpecIndex, annotations: Annotation[], docs: TraceDoc[], documents: DocumentLink[] | null = null, need: (r: SpecRequirement) => RequirementTrace['docs'] = (r) => docsNeed(r.own?.values)): RequirementTrace[] {
  const rows = new Map<string, RequirementTrace>();
  const scenRows = new Map<string, ScenarioTrace>();
  for (const r of specs.requirements()) {
    const scenarios = r.scenarios.map((scenario) => ({ scenario, verifiedBy: [] as TraceLink[] }));
    for (const s of scenarios) scenRows.set(s.scenario.id, s);
    rows.set(r.id, { requirement: r, implementedBy: [], verifiedBy: [], other: [], scenarios, documentedIn: [], documentedBy: [], docs: need(r), implemented: false, verified: false, documented: false });
  }
  for (const a of annotations) {
    if (a.kind !== 'tg') continue;
    for (const e of a.edges) {
      if (e.sign < 0 || !isSpecTarget(e.target)) continue;
      const res = specs.resolve(e.target);
      if (res.kind === 'missing') continue;
      const row = rows.get(res.requirement.id)!;
      const link: TraceLink = { type: e.type, file: a.file, line: a.line, symbol: a.source.kind === 'symbol' ? a.source.symbolPath : null, test: typeof e.props.test === 'string' ? e.props.test : null };
      if (e.type === 'implements') row.implementedBy.push(link);
      else if (e.type === 'verifies' && res.kind === 'scenario') scenRows.get(res.scenario.id)!.verifiedBy.push(link);
      else if (e.type === 'verifies') row.verifiedBy.push(link);
      else row.other.push(link);
    }
  }
  for (const d of docs) {
    for (const entry of d.openspec) {
      for (const r of specs.entries(entry)) {
        const row = rows.get(r.id)!;
        if (!row.documentedIn.includes(d.file)) row.documentedIn.push(d.file);
      }
    }
  }
  for (const d of documents ?? []) rows.get(d.requirement)?.documentedBy.push(d);
  for (const row of rows.values()) {
    row.implemented = row.implementedBy.length > 0;
    row.verified = row.requirement.kind === 'decision' || (row.scenarios.length ? row.scenarios.every((s) => s.verifiedBy.length > 0) : row.verifiedBy.length > 0);
    // A lat.md file about the capability is not documentation for readers, which `docs: required` asks for.
    row.documented = documents ? row.documentedBy.length > 0 : row.docs !== 'required' && row.documentedIn.length > 0;
  }
  return [...rows.values()];
}
