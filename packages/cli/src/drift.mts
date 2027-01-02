import { FINGERPRINT, formatProps, scanAnnotations, sha256Hex, type AnnotationEdge, type Graph } from '@typedgraph/core';
import { z } from 'zod';
import { documentEdges, intentSide, requirementSpans, requirementWithText, Sources, undocumented, type DocEdgeState, type Side } from './documents.mjs';
import { blameFile, diffSince, GitError, isWorkTree, shallowCommits, showFile, WORKING_TREE, type Diff, type FileChange, type LineOrigin } from './git.mjs';
import { fromCode, intentGraph, isSection, resolveAnnotationTarget } from './intent.mjs';
import type { Project } from './project.mjs';

// ---- output schema ------------------------------------------------------------------------------------------------

export const DRIFT_CODES = ['stale-intent', 'stale-doc', 'reviewed-invalid', 'contradiction-expired', 'until-unreadable', 'implements-superseded', 'doc-requirement-changed', 'doc-code-changed', 'doc-requirement-missing', 'doc-missing'] as const;
export type DriftCode = (typeof DRIFT_CODES)[number];

/** Short descriptions for SARIF rules. */
export const DRIFT_RULES: Record<DriftCode, string> = {
  'stale-intent': 'Code changed after the requirement or decision it implements; re-read both, then replace the @tg line with the one printed',
  'stale-doc': 'A code symbol changed after the docs section that describes it; update the section',
  'reviewed-invalid': 'A reviewed marker is not of the form fp: and 12 hex digits; use the one printed',
  'contradiction-expired': 'A known contradiction is past its until deadline',
  'until-unreadable': 'An until deadline is not a date, month or quarter',
  'implements-superseded': 'Code implements a decision another decision supersedes',
  'doc-requirement-changed': 'A requirement changed after the documentation that describes it was confirmed',
  'doc-code-changed': 'Code that implements a requirement changed after the documentation that describes it was confirmed',
  'doc-requirement-missing': 'Documentation describes a requirement that does not exist (any more)',
  'doc-missing': 'A requirement or section is marked docs: required, and no documentation describes it',
};

const finding = z.object({
  code: z.enum(DRIFT_CODES),
  severity: z.enum(['error', 'warning']),
  message: z.string(),
  /** Where to act: the annotation line for code edges, the edge line for doc edges. */
  file: z.string().nullable(),
  line: z.number().nullable(),
  source: z.string(),
  target: z.string(),
  /** The newest commit on the source and target side, or `working tree`; null for checks without history. */
  sourceCommit: z.string().nullable(),
  targetCommit: z.string().nullable(),
  /** The declaration's current fingerprint and the annotation that records a review of it (`stale-intent`). */
  fingerprint: z.string().nullable(),
  suggestion: z.string().nullable(),
  ticket: z.string().nullable(),
  until: z.string().nullable(),
  supersededBy: z.array(z.string()),
  /** The declarations that changed under the documentation (`doc-code-changed`); all that implement it when history cannot tell. */
  declarations: z.array(z.string()),
});

/** The `--json` output of `tg drift`, version 1; the MCP tool publishes it as `outputSchema`. */
export const driftShape = {
  version: z.literal(1),
  asOf: z.string(),
  base: z.string().nullable(),
  /** `full`, `shallow` (history checks skip edges at the cut) or `none` (no git work tree: no history checks). */
  history: z.enum(['full', 'shallow', 'none']),
  /** Edges a shallow history could not judge. */
  skipped: z.number(),
  checked: z.object({ implements: z.number(), docLinks: z.number(), contradictions: z.number(), describes: z.number() }),
  counts: z.object({ error: z.number(), warning: z.number() }),
  findings: z.array(finding),
};
export const driftSchema = z.object(driftShape);
export type Drift = z.infer<typeof driftSchema>;
export type DriftFinding = z.infer<typeof finding>;

export class DriftInputError extends Error {}

// ---- deadlines --------------------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The last day an `until` covers, as `YYYY-MM-DD`: a date, the end of a month or of a quarter; null when unreadable. */
// @tg: implements:: [[openspec:tg-drift#Expired contradictions]]
export function untilEnd(until: string): string | null {
  const s = until.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return mo >= 1 && mo <= 12 && d >= 1 && d <= lastDay(y, mo) ? s : null;
  }
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) {
    const [y, mo] = [Number(m[1]), Number(m[2])];
    return mo >= 1 && mo <= 12 ? `${y}-${pad(mo)}-${pad(lastDay(y, mo))}` : null;
  }
  m = /^(\d{4})-Q([1-4])$/i.exec(s);
  if (m) {
    const [y, q] = [Number(m[1]), Number(m[2])];
    return `${y}-${pad(q * 3)}-${pad(lastDay(y, q * 3))}`;
  }
  return null;
}

/** Today in UTC, the default `--as-of`. */
export const todayUtc = (): string => new Date().toISOString().slice(0, 10);

/** The newest origin over some lines; a working-tree line is newest of all. */
function newest(blame: LineOrigin[] | null | undefined, lines: number[]): LineOrigin | null {
  if (!blame) return null;
  let best: LineOrigin | null = null;
  for (const l of lines) {
    const o = blame[l - 1];
    if (o && (!best || o.time > best.time)) best = o;
  }
  return best;
}

// ---- the run ------------------------------------------------------------------------------------------------------

interface HistoryPair {
  code: 'stale-intent' | 'stale-doc';
  source: Side;
  target: Side;
  file: string;
  line: number;
  fingerprint: string | null;
  suggestion: string | null;
}

const BLAME_CONCURRENCY = 8;

async function blameAll(root: string, files: string[], shallow: ReadonlySet<string>): Promise<Map<string, LineOrigin[] | null>> {
  const out = new Map<string, LineOrigin[] | null>();
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f !== undefined; f = queue.shift()) out.set(f, await blameFile(root, f, shallow));
  };
  await Promise.all(Array.from({ length: Math.min(BLAME_CONCURRENCY, files.length) }, worker));
  return out;
}

/** Blames the files not blamed yet, so a file two checks read is walked once. */
async function blameMore(blames: Map<string, LineOrigin[] | null>, root: string, files: string[], shallow: ReadonlySet<string>): Promise<void> {
  for (const [f, b] of await blameAll(root, [...new Set(files)].filter((f) => !blames.has(f)).sort(), shallow)) blames.set(f, b);
}

const ERRORS: ReadonlySet<DriftCode> = new Set(['contradiction-expired', 'doc-requirement-missing', 'doc-missing']);
const severity = (code: DriftCode): 'error' | 'warning' => (ERRORS.has(code) ? 'error' : 'warning');
const short = (c: string) => (c === WORKING_TREE ? c : c.slice(0, 7));

function blank(code: DriftCode, rest: Partial<DriftFinding> & Pick<DriftFinding, 'message' | 'source' | 'target'>): DriftFinding {
  return { code, severity: severity(code), file: null, line: null, sourceCommit: null, targetCommit: null, fingerprint: null, suggestion: null, ticket: null, until: null, supersededBy: [], declarations: [], ...rest };
}

/** Built from parts so the annotation scanner never reads this file's own source as an annotation. */
const TG = '@' + 'tg:';

/** The annotation text that records a review: the same edge with `reviewed` set to the current fingerprint. */
function reviewedAnnotation(e: AnnotationEdge, fp: string): string {
  const props = formatProps({ ...e.props, reviewed: fp });
  return `${TG} ${e.sign < 0 ? '-' : ''}${e.type}:: [[${e.target}]] ${props}`;
}

/** A shell word, quoted when it has to be. */
const word = (s: string): string => (/^[\w./:@-]+$/.test(s) ? s : `'${s.split("'").join("'\\''")}'`);
/** The command that records that a part of the docs was re-read. */
export const confirmCommand = (source: string, target: string): string => `tg confirm ${word(source)} ${word(target)} --write`;

interface DocDriftInput {
  touched: (side: { file: string; lines: number[] }) => boolean;
  /** Requirements that lost an implementer since the base; a declaration that is gone has no lines to be touched. */
  lostCode: ReadonlySet<string>;
  blame: (files: string[]) => Promise<Map<string, LineOrigin[] | null> | null>;
}

/**
 * Documentation whose requirement, or the code behind it, is no longer what it was confirmed against. An edge with a
 * marker is judged by its text alone; one never confirmed is judged by age, like code and its intent.
 */
// @tg: implements:: [[openspec:tg-docs-trace#Outdated documentation]]
async function documentDrift(project: Project, edges: DocEdgeState[], { touched, lostCode, blame }: DocDriftInput): Promise<{ findings: DriftFinding[]; skipped: number }> {
  const findings: DriftFinding[] = [];
  let skipped = 0;
  const valid = (v: unknown): v is string => typeof v === 'string' && FINGERPRINT.test(v);
  const open: { e: DocEdgeState; cause: 'requirement' | 'code'; marked: boolean }[] = [];
  for (const e of edges) {
    const at = { file: e.file, line: e.line, source: e.doc.id, target: e.target };
    const { reviewed, reviewed_code: reviewedCode } = e.props;
    if (!e.requirement) {
      const now = requirementWithText(project, reviewed);
      findings.push(blank('doc-requirement-missing', { ...at, suggestion: now && `[[${now}]]`, message: now ? `${e.doc.id} describes ${e.target}, which does not exist; ${now} has the text it was confirmed against, so change the link to it` : `${e.doc.id} describes ${e.target}, which does not exist; it was removed or renamed, so change the link, or the text with it` }));
      continue;
    }
    const inDoc = touched({ file: e.file, lines: [e.line] });
    const inRequirement = inDoc || touched(e.requirement);
    const inCode = inDoc || lostCode.has(e.target) || e.code.some(touched);
    const suggestion = confirmCommand(e.doc.id, e.target);
    for (const [name, value, scope] of [['reviewed', reviewed, inRequirement], ['reviewed_code', reviewedCode, inCode]] as const) {
      if (value !== undefined && !valid(value) && scope) findings.push(blank('reviewed-invalid', { ...at, suggestion, message: `${name}: ${JSON.stringify(value)} is not a fingerprint (fp: and 12 hex digits)` }));
    }
    // Confirmed against the text of a change that is not archived yet counts: the archive makes it the current text.
    const confirmed = reviewed === e.current || e.pending.some((p) => p.fingerprint === reviewed);
    if (inRequirement && !confirmed && (reviewed === undefined || valid(reviewed))) open.push({ e, cause: 'requirement', marked: reviewed !== undefined });
    // An edge confirmed for the requirement alone does not follow the code.
    if (inCode && reviewedCode !== e.currentCode && (valid(reviewedCode) || (reviewed === undefined && reviewedCode === undefined))) open.push({ e, cause: 'code', marked: reviewedCode !== undefined });
  }
  if (!open.length) return { findings, skipped };

  const blames = await blame(open.flatMap(({ e }) => [e.file, e.doc.file, e.requirement!.file, ...e.code.map((c) => c.file)]));
  const age = (s: { file: string; lines: number[] }) => newest(blames?.get(s.file), s.lines);
  const seen = new Set<string>();
  for (const { e, cause, marked } of open) {
    const doc = age(marked ? { file: e.file, lines: [e.line] } : e.doc);
    const sides = cause === 'requirement' ? [e.requirement!] : e.code;
    const later = sides.map((side) => ({ side, at: age(side) })).filter((x) => x.at && doc && x.at.time > doc.time);
    if (!marked) {
      if (!blames || !doc) continue;
      if (doc.boundary || sides.some((s) => age(s)?.boundary)) {
        // Both causes of one edge are one edge to the reader.
        if (!seen.has(`${e.file}|${e.line}|${e.target}`)) skipped++;
        seen.add(`${e.file}|${e.line}|${e.target}`);
        continue;
      }
      if (!later.length) continue;
    }
    const last = later.reduce<LineOrigin | null>((best, x) => (!best || x.at!.time > best.time ? x.at : best), null);
    const when = last && !last.boundary ? ` in ${short(last.commit)}` : '';
    const since = marked ? 'was confirmed' : `was last changed${doc && !doc.boundary ? ` (${short(doc.commit)})` : ''}`;
    const declarations = cause === 'code' ? (later.length ? later.map((x) => x.side) : e.code).map((s) => s.id) : [];
    const what = cause === 'requirement' ? `${e.target} changed${when}` : `the code of ${e.target} changed${when} (${declarations.join(', ')})`;
    findings.push(
      blank(cause === 'requirement' ? 'doc-requirement-changed' : 'doc-code-changed', {
        file: e.file,
        line: e.line,
        source: e.doc.id,
        target: e.target,
        sourceCommit: doc && !doc.boundary ? doc.commit : null,
        targetCommit: last && !last.boundary ? last.commit : null,
        fingerprint: cause === 'requirement' ? e.current : e.currentCode,
        suggestion: confirmCommand(e.doc.id, e.target),
        declarations,
        message: cause === 'code' && !e.code.length ? `no code implements ${e.target} any more, but ${e.doc.id} describes it` : `${what} after ${e.doc.id} ${since}`,
      }),
    );
  }
  return { findings, skipped };
}

/** Requirements that fewer `implements` edges of a changed file reach than before the change. */
function lostImplementers(project: Project, base: string, changes: FileChange[]): Set<string> {
  const specs = project.specIndex();
  const count = (annotations: { kind: string; edges: AnnotationEdge[] }[]): Map<string, number> => {
    const n = new Map<string, number>();
    for (const e of annotations.filter((a) => a.kind === 'tg').flatMap((a) => a.edges)) {
      if (e.type !== 'implements' || e.sign <= 0) continue;
      const r = specs?.resolve(e.target);
      const id = r && r.kind === 'scenario' ? r.requirement.id : resolveAnnotationTarget(project, e.target);
      n.set(id, (n.get(id) ?? 0) + 1);
    }
    return n;
  };
  const out = new Set<string>();
  for (const c of changes) {
    if (c.status === 'added') continue;
    const text = showFile(project.root, base, c.oldPath);
    if (!text?.includes('@tg:')) continue;
    const now = count(project.annotations().annotations.filter((a) => a.file === c.path));
    for (const [id, n] of count(scanAnnotations(c.oldPath, text).annotations)) if (n > (now.get(id) ?? 0)) out.add(id);
  }
  return out;
}

/**
 * Typed relations that may no longer hold: code newer than its intent, symbols newer than their docs, contradictions
 * past their deadline, code on a superseded decision. Reads git history, never writes.
 */
// @tg: implements:: [[openspec:tg-drift#Drift command]] {reviewed: "fp:4cbb764d2aa9"}
// @tg: implements:: [[openspec:tg-drift#Stale intent]] {reviewed: "fp:4cbb764d2aa9"}
// @tg: implements:: [[openspec:tg-drift#Stale docs]] {reviewed: "fp:4cbb764d2aa9"}
// @tg: implements:: [[openspec:tg-drift#Reviewed marker]] {reviewed: "fp:4cbb764d2aa9"}
// @tg: implements:: [[openspec:tg-drift#Implements a superseded decision]] {reviewed: "fp:4cbb764d2aa9"}
// @tg: implements:: [[openspec:tg-drift#Shallow history]] {reviewed: "fp:4cbb764d2aa9"}
export async function computeDrift(project: Project, opts: { since?: string; asOf?: string; diff?: Diff } = {}, graph: Graph = intentGraph(project)): Promise<Drift> {
  const asOf = opts.asOf ?? todayUtc();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || untilEnd(asOf) === null) throw new DriftInputError(`--as-of needs a date as YYYY-MM-DD, not "${asOf}"`);
  const root = project.root;
  const git = isWorkTree(root);
  const shallow = git ? shallowCommits(root) : new Set<string>();
  const history: Drift['history'] = !git ? 'none' : shallow.size ? 'shallow' : 'full';

  let base: string | null = null;
  let changes: FileChange[] | null = null;
  if (opts.since !== undefined) {
    if (!git) throw new DriftInputError('--since needs a git work tree');
    try {
      ({ base, changes } = opts.diff ?? diffSince(root, opts.since));
    } catch (e) {
      if (e instanceof GitError) throw new DriftInputError(e.message);
      throw e;
    }
  }
  /** Whether a side changed since the base; always true without `--since`. */
  const touched = (side: { file: string; lines: number[] }): boolean => {
    if (!changes) return true;
    const c = changes.find((x) => x.path === side.file);
    if (!c) return false;
    if (c.status === 'added') return true;
    return c.newRanges.some(([a, b]) => side.lines.some((l) => l >= a && l <= b));
  };

  const annotations = project.annotations().annotations.filter((a) => a.kind === 'tg');
  const sources = new Sources(project, project.annotations().annotations);
  const spans = requirementSpans(project, sources);
  const sides = new Map<string, Side | null>();
  const intent = (id: string): Side | null => {
    let side = sides.get(id);
    if (side === undefined) sides.set(id, (side = intentSide(sources, spans, graph, id)));
    return side;
  };
  const findings: DriftFinding[] = [];
  const pairs: HistoryPair[] = [];
  const checked = { implements: 0, docLinks: 0, contradictions: 0, describes: 0 };

  // Decisions another decision supersedes, with who supersedes them.
  const supersededBy = new Map<string, string[]>();
  for (const e of graph.edges()) if (e.type === 'supersedes' && e.sign > 0) supersededBy.set(e.target, [...(supersededBy.get(e.target) ?? []), e.source]);

  // 1. implements edges: reviewed markers, superseded decisions and the pairs history must judge.
  const seen = new Set<string>();
  for (const a of annotations) {
    for (const e of a.edges) {
      if (e.type !== 'implements' || e.sign <= 0) continue;
      const decl = sources.declaration(a);
      const targetId = resolveAnnotationTarget(project, e.target);
      const key = `${decl.id}|${targetId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const target = intent(targetId);
      if (!target) continue;
      checked.implements++;
      const inScope = touched(decl) || touched(target);
      const at = { file: a.file, line: a.line, source: decl.id, target: targetId };

      const by = supersededBy.get(targetId);
      if (by && inScope) {
        const names = by.map((id) => String((graph.node(id)?.props as Record<string, unknown> | undefined)?.title ?? id));
        findings.push(blank('implements-superseded', { ...at, supersededBy: [...by].sort(), message: `${decl.id} implements ${targetId}, which ${names.join(' and ')} supersede${by.length === 1 ? 's' : ''}` }));
      }

      const reviewed = e.props.reviewed;
      if (!inScope) continue;
      const fp = sources.fingerprint(decl);
      if (reviewed !== undefined) {
        if (typeof reviewed === 'string' && FINGERPRINT.test(reviewed)) {
          if (reviewed === fp) continue; // re-read against its intent and unchanged since: no history needed
        } else {
          findings.push(blank('reviewed-invalid', { ...at, fingerprint: fp, suggestion: reviewedAnnotation(e, fp), message: `reviewed: ${JSON.stringify(reviewed)} is not a fingerprint (fp: and 12 hex digits); the current one is ${fp}` }));
        }
      }
      pairs.push({ code: 'stale-intent', source: decl, target, file: a.file, line: a.line, fingerprint: fp, suggestion: reviewedAnnotation(e, fp) });
    }
  }

  // 2. lat.md sections that link a code symbol.
  const docSeen = new Set<string>();
  for (const e of graph.edges()) {
    if (!isSection(graph, e.source) || !(graph.node(e.target)?.labels ?? []).includes('CodeSymbol')) continue;
    if (docSeen.has(`${e.source}|${e.target}`)) continue;
    docSeen.add(`${e.source}|${e.target}`);
    const section = intent(e.source);
    const p = (graph.node(e.target)?.props ?? {}) as Record<string, unknown>;
    if (!section || typeof p.path !== 'string' || typeof p.startLine !== 'number' || typeof p.endLine !== 'number') continue;
    checked.docLinks++;
    const symbol: Side = { id: e.target, file: p.path, lines: sources.codeLines(p.path, [p.startLine, p.endLine]) };
    if (touched(section) || touched(symbol)) pairs.push({ code: 'stale-doc', source: symbol, target: section, file: section.file, line: e.line, fingerprint: null, suggestion: null });
  }

  // 3. History: one blame per file, then compare the newest line of each side.
  let skipped = 0;
  const blames = new Map<string, LineOrigin[] | null>();
  if (history !== 'none' && pairs.length) {
    await blameMore(blames, root, pairs.flatMap((p) => [p.source.file, p.target.file]), shallow);
    for (const p of pairs) {
      const s = newest(blames.get(p.source.file), p.source.lines);
      const t = newest(blames.get(p.target.file), p.target.lines);
      if (!s || !t) continue;
      if (s.boundary || t.boundary) {
        skipped++;
        continue;
      }
      if (s.time <= t.time) continue;
      // An implements line written with or after the code's last change was written by someone who had just read the
      // intent: new code and its link arrive together, and that is not drift.
      if (p.code === 'stale-intent') {
        const link = blames.get(p.file)?.[p.line - 1];
        if (link && !link.boundary && link.time >= s.time) continue;
      }
      const message =
        p.code === 'stale-intent'
          ? `${p.source.id} changed in ${short(s.commit)} after ${p.target.id} (${short(t.commit)}); re-read the intent, then record the review`
          : `${p.source.id} changed in ${short(s.commit)} after ${p.target.id} described it (${short(t.commit)})`;
      findings.push(
        blank(p.code, {
          file: p.file,
          line: p.line,
          source: p.code === 'stale-doc' ? p.target.id : p.source.id,
          target: p.code === 'stale-doc' ? p.source.id : p.target.id,
          sourceCommit: s.commit,
          targetCommit: t.commit,
          fingerprint: p.fingerprint,
          suggestion: p.suggestion,
          message,
        }),
      );
    }
  }

  // 4. Contradictions with a deadline, from docs and from code. Expired debt is an error, so `--since` keeps it.
  const contradictions: { file: string; line: number; source: string; target: string; props: Record<string, unknown> }[] = [];
  for (const e of graph.edges()) {
    if (e.type !== 'contradicts' || fromCode(graph, e)) continue;
    const p = (graph.node(e.source)?.props ?? {}) as Record<string, unknown>;
    contradictions.push({ file: typeof p.file === 'string' ? p.file : e.source.split('#')[0]!, line: e.line, source: e.source, target: e.target, props: e.props });
  }
  for (const a of annotations)
    for (const e of a.edges)
      if (e.type === 'contradicts') contradictions.push({ file: a.file, line: a.line, source: sources.declaration(a).id, target: resolveAnnotationTarget(project, e.target), props: e.props });
  for (const c of contradictions) {
    if (c.props.until === undefined) continue;
    checked.contradictions++;
    const until = String(c.props.until);
    const ticket = c.props.ticket === undefined ? null : String(c.props.ticket);
    const end = untilEnd(until);
    const at = { file: c.file, line: c.line, source: c.source, target: c.target, until, ticket };
    if (end === null) {
      if (touched({ file: c.file, lines: [c.line] })) findings.push(blank('until-unreadable', { ...at, message: `until: ${JSON.stringify(until)} is not a date (YYYY-MM-DD), month (YYYY-MM) or quarter (YYYY-Qn)` }));
    } else if (end < asOf) {
      findings.push(blank('contradiction-expired', { ...at, message: `the contradiction with ${c.target}${ticket ? ` (${ticket})` : ''} was due to be gone by ${until}, which ended ${end}` }));
    }
  }

  // 5. Documentation of requirements.
  const documents = documentEdges(project, graph, sources);
  checked.describes = documents.length;
  const docs = await documentDrift(project, documents, { touched, lostCode: base && changes ? lostImplementers(project, base, changes) : new Set(), blame: async (files) => (history === 'none' ? null : (await blameMore(blames, root, files, shallow), blames)) });
  findings.push(...docs.findings);
  for (const s of undocumented(project, graph, documents)) {
    findings.push(blank('doc-missing', { file: s.file, line: s.lines[0]!, source: s.id, target: s.id, message: `${s.id} is marked docs: required, but no section documents it` }));
  }
  skipped += docs.skipped;

  findings.sort((x, y) => (x.severity === y.severity ? 0 : x.severity === 'error' ? -1 : 1) || (x.file ?? '').localeCompare(y.file ?? '') || (x.line ?? 0) - (y.line ?? 0) || x.code.localeCompare(y.code) || x.target.localeCompare(y.target));
  const counts = { error: findings.filter((f) => f.severity === 'error').length, warning: findings.filter((f) => f.severity === 'warning').length };
  return { version: 1, asOf, base, history, skipped, checked, counts, findings };
}

/** A stable identity for a finding across runs and line moves: its code, source and target. */
export const findingFingerprint = (f: DriftFinding): string => sha256Hex(`${f.code}|${f.source}|${f.target}`).slice(0, 32);
