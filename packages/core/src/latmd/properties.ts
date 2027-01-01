import { parseProps, PropsSyntaxError, type Props } from '../edges/props.js';
import { blankSpan } from '../edges/tables.js';
import { tgComments } from './comments.js';

/** Properties a node gets from `@tg:` comments: a section, requirement, scenario, element, note or piece of code. */
export interface SectionProps {
  /** 1-based line of the heading, element or declaration that carries them; 0 for a whole file. */
  heading: number;
  values: Props;
  /** 1-based line of the comment that sets each property. */
  lines: Record<string, number>;
  /** What each comment sets, in file order; `values` and `lines` are these added up. */
  blocks: { line: number; values: Props }[];
}

/** Something in a property comment that keeps it, or a part of it, from being read. */
export interface PropertyIssue {
  /** 1-based. */
  line: number;
  message: string;
}

/** The properties one comment sets, before it is known which node carries them. */
export interface PropertyBlock {
  /** 1-based line of the comment. */
  line: number;
  /** 1-based lines of the headings of the sections around it, innermost first; empty above the first heading. */
  sections: number[];
  /** 1-based lines of the list items it is indented below, innermost first. */
  items: number[];
  /** True for a comment in a cell of a table, whose row may be a requirement. */
  row?: true;
  values: Props;
}

export interface SectionPropsReading {
  /** The text with the comments that were read blanked out, line for line, so no reader takes them for prose. */
  text: string;
  /** What each comment sets, in file order. */
  blocks: PropertyBlock[];
  issues: PropertyIssue[];
}

/**
 * Read the `<!-- @tg: {key: value} -->` comments of a Markdown text. Other comments, `@tg:` ones without a property
 * block among them, are left as they are.
 */
// @tg: implements:: [[openspec:section-properties#Property comment]]
// @tg: implements:: [[openspec:section-properties#Properties in table cells]]
export function readSectionProps(text: string): SectionPropsReading {
  const blocks: PropertyBlock[] = [];
  const issues: PropertyIssue[] = [];
  const comments = tgComments(text).filter((c) => c.body.startsWith('{'));
  if (!comments.length) return { text, blocks, issues };
  const lines = text.split(/\r?\n/);
  for (const c of comments) {
    if (!c.closed) {
      issues.push({ line: c.line, message: 'property comment is never closed with -->' });
      continue;
    }
    if (c.cell) lines[c.line - 1] = blankSpan(lines[c.line - 1]!, c.cell);
    else for (let n = c.line; n <= c.endLine; n++) lines[n - 1] = '';
    if (c.tail) issues.push({ line: c.endLine, message: `text after --> on the same line is part of the comment and not read: "${c.tail}"; put it on its own line` });
    const r = readPropertyBlock(c.body);
    if (r.issue) issues.push({ line: c.bodyLine + r.issue.line, message: r.issue.message });
    if (r.values) blocks.push({ line: c.line, sections: c.sections, items: c.items, ...(c.cell ? { row: true as const } : {}), values: r.values });
  }
  return { text: lines.join('\n'), blocks, issues };
}

/** The properties of a comment's `{…}`, which has to be all it holds; `issue.line` counts from the start of `body`. */
export function readPropertyBlock(body: string): { values: Props | null; issue: PropertyIssue | null } {
  const lineAt = (offset: number) => body.slice(0, offset).split('\n').length - 1;
  try {
    const { props, end } = parseProps(body);
    const rest = body.slice(end).trim();
    return { values: props, issue: rest ? { line: lineAt(end), message: `unexpected text after the properties: "${rest}"` } : null };
  } catch (e) {
    if (!(e instanceof PropsSyntaxError)) throw e;
    return { values: null, issue: { line: lineAt(e.offset), message: `malformed property comment: ${e.message}` } };
  }
}

/** Several comments that belong to one node, added up: the last value of a property wins. Undefined for none. */
export function mergeBlocks(heading: number, blocks: readonly { line: number; values: Props }[]): SectionProps | undefined {
  const out: SectionProps = { heading, values: {}, lines: {}, blocks: blocks.filter((b) => Object.keys(b.values).length).map(({ line, values }) => ({ line, values })) };
  for (const b of blocks) {
    for (const [k, v] of Object.entries(b.values)) {
      out.values[k] = v;
      out.lines[k] = b.line;
    }
  }
  return Object.keys(out.values).length ? out : undefined;
}

/** Graph properties every node gets from tg. */
const NODE_PROPS = ['type', 'types', 'path', 'title', 'file'];
export const SECTION_DERIVED: readonly string[] = [...NODE_PROPS, 'section', 'depth', 'startLine', 'endLine', 'summary'];
export const REQUIREMENT_DERIVED: readonly string[] = [...NODE_PROPS, 'requirement', 'framework', 'capability', 'name', 'text', 'line', 'status', 'change', 'removedBy'];
export const SCENARIO_DERIVED: readonly string[] = [...NODE_PROPS, 'scenario', 'requirement', 'name', 'line'];
export const ELEMENT_DERIVED: readonly string[] = [...NODE_PROPS, 'tag', 'element', 'line', 'endLine', 'text', 'owner', 'description', 'section', 'stub'];
export const CODE_FILE_DERIVED: readonly string[] = [...NODE_PROPS, 'lang', 'lines'];
export const CODE_SYMBOL_DERIVED: readonly string[] = [...NODE_PROPS, 'name', 'kind', 'lang', 'symbol', 'lines', 'startLine', 'endLine', 'signature'];
/** A note's type, title and edge ends are for its frontmatter to say. */
export const NOTE_DERIVED: readonly string[] = [...NODE_PROPS, 'from', 'to', 'edgeType'];

/** Properties without the names in `taken`, each of which is reported; undefined when none are left. */
function without(p: SectionProps | undefined, taken: readonly string[], message: (name: string) => string, issues: PropertyIssue[]): SectionProps | undefined {
  if (!p) return undefined;
  const clash = Object.keys(p.values).filter((k) => taken.includes(k));
  if (!clash.length) return p;
  for (const k of clash) issues.push({ line: p.lines[k]!, message: message(k) });
  return mergeBlocks(p.heading, p.blocks.map((b) => ({ line: b.line, values: Object.fromEntries(Object.entries(b.values).filter(([k]) => !clash.includes(k))) })));
}

/** Properties without those tg derives itself, each of which is reported; undefined when none are left. */
// @tg: implements:: [[openspec:section-properties#Derived properties win]]
export function withoutDerived(p: SectionProps | undefined, derived: readonly string[], what: string, issues: PropertyIssue[]): SectionProps | undefined {
  return without(p, derived, (k) => `property "${k}" is set by tg on every ${what}, so the comment cannot set it; use another name`, issues);
}

/** Properties without those also written in a place that wins, each of which is reported. */
export function withoutWritten(p: SectionProps | undefined, names: readonly string[], where: string, issues: PropertyIssue[]): SectionProps | undefined {
  return without(p, names, (k) => `property "${k}" is also set ${where}, which wins; keep one of them`, issues);
}

/**
 * The properties of a whole Markdown note, from the comments above its first heading, where an edge starts at the note
 * too. Frontmatter wins over them.
 */
// @tg: implements:: [[openspec:section-properties#Properties of whole notes]]
export function noteProps(blocks: readonly PropertyBlock[], frontmatterKeys: readonly string[], issues: PropertyIssue[]): SectionProps | undefined {
  const own = withoutDerived(mergeBlocks(0, blocks.filter((b) => !b.sections.length)), NOTE_DERIVED, 'note', issues);
  return withoutWritten(own, frontmatterKeys, 'in the properties at the top of the note', issues);
}
