import { parseEdges, type Diagnostic, type Sign } from '../edges/parse.js';
import type { Props } from '../edges/props.js';
import { CODE_FILE_DERIVED, CODE_SYMBOL_DERIVED, mergeBlocks, readPropertyBlock, withoutDerived, type PropertyIssue, type SectionProps } from '../latmd/properties.js';
import type { LatIndex, LinkResult } from '../latmd/index.js';
import { edgeNames, type TypeSchema } from '../schema/schema.js';
import { scanFile, type CodeSymbol } from './symbols.js';

export interface AnnotationEdge {
  type: string;
  sign: Sign;
  /** Full link target including any `#subpath`, as written. */
  target: string;
  props: Props;
}

export type AnnotationSource = { kind: 'symbol'; name: string; parent: string | null; symbolPath: string; line: number } | { kind: 'file' };

export interface Annotation {
  /** `lat` for `@lat:` links, `tg` for `@tg:` typed edges or properties. */
  kind: 'lat' | 'tg';
  file: string;
  /** 1-based line of the annotation comment. */
  line: number;
  /** Empty for an annotation that sets properties. */
  edges: AnnotationEdge[];
  source: AnnotationSource;
  /** Properties of the source, from `@tg: {key: value}`. */
  props?: SectionProps;
  /** What keeps the properties, or some of them, from being read. */
  issues?: PropertyIssue[];
}

export interface AnnotationScan {
  annotations: Annotation[];
  diagnostics: Diagnostic[];
}

/** How far after a comment run a declaration may start and still be annotated. */
// @tg: implements:: [[openspec:tg-annotations#Edge source]]
export const ATTACH_WINDOW = 3;

// Identical to lat.md's pattern so both tools see the same `@lat:` references.
// @tg: implements:: [[openspec:tg-annotations#lat annotations]]
const LAT_REF = /(?:\/\/|#)\s*@lat:\s*\[\[([^\]]+)\]\]/g;
const TG_REF = /(?:\/\/+|#+|--|\/\*+|\*+|<!--|;+)\s*@tg:\s*(.*)$/;
/** A comment that starts its line: elsewhere `@tg:` may be part of a string, whose text is no mistake to report. */
const OWN_LINE = /^\s*(?:\/\/+|#+|--|\/\*+|\*+|;+)\s*@tg:/;
const MDX_FILE = /\.mdx$/i;
const MDX_COMMENT_START = /^\s*(?:\{?\s*\/\*|\*|\/\/|<!--)/;
const MDX_COMMENT_LINE = /^\s*(?:\{\s*\/\*.*\*\/\s*\}|\/\/.*|<!--.*-->)\s*$/;
const COMMENT_LINE = /^\s*(?:\/\/|#|\*|\/\*|\*\/|--|<!--)/;
const SEGMENT_SPLIT = /,\s*(?=[+-]?[\p{L}_][\p{L}\p{N}_-]*::)/u;

/** Split `a:: [[x]], b:: [[y]] {p: 1, q: 2}` into edge segments without cutting property blocks. */
export function splitSegments(payload: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < payload.length; i++) {
    const c = payload[i];
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
    else if (c === ',' && depth === 0 && SEGMENT_SPLIT.test(payload.slice(i))) {
      out.push(payload.slice(start, i));
      start = i + 1;
    }
  }
  out.push(payload.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

// @tg: implements:: [[openspec:tg-annotations#tg annotations]]
function parsePayload(payload: string, path: string, line: number): { edges: AnnotationEdge[]; diagnostics: Diagnostic[] } {
  const edges: AnnotationEdge[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const raw of splitSegments(payload.replace(/\s*(?:\*\/\s*\}?|-->)\s*$/, ''))) {
    const seg = raw.startsWith('[[') ? `references:: ${raw}` : raw;
    const r = parseEdges(seg, path);
    for (const e of r.edges) edges.push({ type: e.type, sign: e.sign, target: e.subpath ? `${e.target}#${e.subpath}` : e.target, props: e.props });
    for (const d of r.diagnostics) diagnostics.push({ ...d, line });
    if (r.edges.length === 0 && r.diagnostics.length === 0) {
      diagnostics.push({ path, line, column: 0, message: `@tg: could not read an edge from "${raw}"; expected \`type:: [[Target]] {props}\`, \`[[Target]]\` or \`{props}\``, code: 'edge-syntax' });
    }
  }
  return { edges, diagnostics };
}

/** 0-based index of the last line of the comment run that starts at `idx`. */
function commentRunEnd(lines: string[], idx: number): number {
  let end = idx;
  while (end + 1 < lines.length && COMMENT_LINE.test(lines[end + 1]!)) end++;
  return end;
}

// @tg: implements:: [[openspec:tg-annotations#Edge source]]
function attach(symbols: CodeSymbol[] | null, runEnd1: number): AnnotationSource {
  if (!symbols) return { kind: 'file' };
  let best: CodeSymbol | null = null;
  for (const s of symbols) {
    if (s.startLine > runEnd1 && s.startLine <= runEnd1 + ATTACH_WINDOW && (!best || s.startLine < best.startLine)) best = s;
  }
  if (!best) return { kind: 'file' };
  return symbolSource(best);
}

const symbolSource = (s: CodeSymbol): AnnotationSource => ({ kind: 'symbol', name: s.name, parent: s.parent, symbolPath: s.parent ? `${s.parent}#${s.name}` : s.name, line: s.startLine });

/**
 * The part of an MDX page a comment on line `idx` (0-based) belongs to: the section, element or export right below it,
 * with only blank lines and other comments between; else the innermost part around it; else the page.
 */
// @tg: implements:: [[openspec:tg-annotations#Edge source in MDX pages]]
function attachMdx(symbols: CodeSymbol[], lines: string[], idx: number): AnnotationSource {
  if (MDX_COMMENT_START.test(lines[idx]!)) {
    let end = idx;
    if (!MDX_COMMENT_LINE.test(lines[idx]!)) while (end + 1 < lines.length && !/\*\/|-->/.test(lines[end]!)) end++;
    for (let j = end + 1, blank = 0; j < lines.length && blank < ATTACH_WINDOW; j++) {
      if (MDX_COMMENT_LINE.test(lines[j]!)) blank = 0;
      else if (!lines[j]!.trim()) blank++;
      else {
        const below = symbols.find((s) => s.startLine === j + 1);
        if (below) return symbolSource(below);
        break;
      }
    }
  }
  let around: CodeSymbol | null = null;
  for (const s of symbols) if (s.startLine <= idx + 1 && idx + 1 <= s.endLine && (!around || s.endLine - s.startLine < around.endLine - around.startLine)) around = s;
  return around ? symbolSource(around) : { kind: 'file' };
}

const TEST_CALL = /^\s*(?:it|test|describe)(?:\.(?:each|skip|only|todo|concurrent|fails)\b)*\s*\(\s*(?:(['"`])((?:\\.|(?!\1).)*)\1)?/;

/**
 * A test call (`it`, `test`, `describe`) starting on the first non-blank line
 * after a comment run, within the attach window: its name, or '' when the
 * name is not a plain string literal. Null when no test call follows.
 */
// @tg: implements:: [[openspec:tg-annotations#Edge source]]
function testCallAfter(lines: string[], runEnd1: number): string | null {
  for (let j = runEnd1; j < Math.min(lines.length, runEnd1 + ATTACH_WINDOW); j++) {
    if (!lines[j]!.trim()) continue;
    const m = TEST_CALL.exec(lines[j]!);
    return m ? (m[2] ?? '') : null;
  }
  return null;
}

const attachedToFile = (path: string, line: number): Diagnostic => ({ path, line, column: 0, message: `@tg: annotation is not followed by a declaration within ${ATTACH_WINDOW} lines; attached to the file`, code: 'annotation' });

/** The annotation of a comment that holds a property block, for the declaration or file an edge there would start at. */
// @tg: implements:: [[openspec:tg-annotations#Properties of code]]
function scanProperties(file: string, line: number, payload: string, source: AnnotationSource): Annotation {
  const issues: PropertyIssue[] = [];
  const { values, issue } = readPropertyBlock(payload.replace(/\s*(?:\*\/|-->)\s*$/, ''));
  if (issue) issues.push({ line, message: issue.message });
  // Text after the block is no comment of this form, such as a string that quotes one.
  const written = values && !issue ? mergeBlocks(source.kind === 'symbol' ? source.line : 0, [{ line, values }]) : undefined;
  const props = source.kind === 'symbol' ? withoutDerived(written, CODE_SYMBOL_DERIVED, 'declaration', issues) : withoutDerived(written, CODE_FILE_DERIVED, 'source file', issues);
  return { kind: 'tg', file, line, edges: [], source, ...(props ? { props } : {}), ...(issues.length ? { issues } : {}) };
}

/**
 * Find `@lat:` and `@tg:` annotations in one source file. `path` is
 * project-relative. Annotations attach to the declaration that follows the
 * comment within {@link ATTACH_WINDOW} lines, else to the file with a warning; in an MDX page also to the part around
 * the comment, and to the page without a warning.
 */
// @tg: implements:: [[cli#Annotations]] {since: "2026-10-04"}
// @lat: [[cli#Annotations]]
// @tg: implements:: [[openspec:tg-annotations#lat annotations]]
// @tg: implements:: [[openspec:tg-annotations#tg annotations]]
export function scanAnnotations(path: string, text: string): AnnotationScan {
  const annotations: Annotation[] = [];
  const diagnostics: Diagnostic[] = [];
  if (!text.includes('@lat:') && !text.includes('@tg:')) return { annotations, diagnostics };
  const lines = text.split(/\r?\n/);
  let symbols: CodeSymbol[] | null | undefined;
  const symbolsOf = (): CodeSymbol[] | null => (symbols === undefined ? (symbols = scanFile(path, text)?.symbols ?? null) : symbols);

  const mdx = MDX_FILE.test(path);
  const sourceAt = (i: number, runEnd1: number) => (mdx ? attachMdx(symbolsOf() ?? [], lines, i) : attach(symbolsOf(), runEnd1));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.includes('@lat:') && !line.includes('@tg:')) continue;
    const runEnd1 = commentRunEnd(lines, i) + 1;
    LAT_REF.lastIndex = 0;
    for (let m = LAT_REF.exec(line); m; m = LAT_REF.exec(line)) {
      annotations.push({ kind: 'lat', file: path, line: i + 1, edges: [{ type: 'references', sign: 1, target: m[1]!, props: {} }], source: sourceAt(i, runEnd1) });
    }
    const tg = TG_REF.exec(line);
    // In an MDX page `@tg: {…}` sets properties for its readers as a note; the scan passes over it.
    if (tg && !(mdx && tg[1]!.startsWith('{'))) {
      if (tg[1]!.startsWith('{')) {
        const r = scanProperties(path, i + 1, tg[1]!, testCallAfter(lines, runEnd1) === null ? attach(symbolsOf(), runEnd1) : { kind: 'file' });
        if (r.props || OWN_LINE.test(line)) {
          annotations.push(r);
          if (r.source.kind === 'file' && r.props) diagnostics.push(attachedToFile(path, i + 1));
          continue;
        }
      }
      const { edges, diagnostics: d } = parsePayload(tg[1]!, path, i + 1);
      diagnostics.push(...d);
      if (edges.length) {
        const testName = testCallAfter(lines, runEnd1);
        if (testName !== null) {
          if (testName) for (const e of edges) e.props = { ...e.props, test: testName };
          annotations.push({ kind: 'tg', file: path, line: i + 1, edges, source: { kind: 'file' } });
          continue;
        }
        const source = sourceAt(i, runEnd1);
        if (source.kind === 'file' && !mdx) diagnostics.push(attachedToFile(path, i + 1));
        annotations.push({ kind: 'tg', file: path, line: i + 1, edges, source });
      }
    }
  }
  return { annotations, diagnostics };
}

export type AnnotationIssue =
  | { kind: 'broken'; target: string; message: string; suggestion: string | null }
  | { kind: 'ambiguous'; target: string; candidates: string[]; suggested: string | null }
  /** A source link: the caller still has to verify the file and symbol on disk. */
  | { kind: 'code'; target: string; file: string; symbol: string | null };

/** Resolve one annotation edge against the lattice; null means it points at an existing section. */
export function checkAnnotationTarget(index: LatIndex, edge: AnnotationEdge): AnnotationIssue | null {
  const r: LinkResult = index.resolve(edge.target);
  switch (r.kind) {
    case 'section':
    case 'element':
      return null;
    case 'code':
      return { kind: 'code', target: edge.target, file: r.file, symbol: r.symbol };
    case 'ambiguous':
      return { kind: 'ambiguous', target: edge.target, candidates: r.candidates, suggested: r.suggested };
    case 'missing':
      return { kind: 'broken', target: edge.target, message: r.reason === 'unsupported-extension' ? `unsupported file extension "${r.ext}"` : r.reason === 'no-element' ? 'no element with that id' : 'no matching section found', suggestion: r.suggestion };
  }
}

/** Advisory schema check: edge types an annotated code symbol's schema does not allow. */
export function schemaIssues(schema: TypeSchema | undefined, annotation: Annotation): string[] {
  const allowed = schema ? edgeNames(schema) : null;
  if (!schema || !allowed) return [];
  return annotation.edges.filter((e) => !allowed.includes(e.type)).map((e) => `Edge type '${e.type}' is not allowed for ${schema.type} (allowed: ${allowed.join(', ') || 'none'})`);
}
