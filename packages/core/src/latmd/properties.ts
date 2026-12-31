import { parseProps, PropsSyntaxError, type Props } from '../edges/props.js';
import { frontmatterClose } from '../schema/frontmatter.js';

/** Properties a section, requirement or scenario gets from the comment below its heading. */
export interface SectionProps {
  /** 1-based line of the heading the comment stands below. */
  heading: number;
  values: Props;
  /** 1-based line of the comment that sets each property. */
  lines: Record<string, number>;
}

/** Something in a property comment that keeps it, or a part of it, from being read. */
export interface PropertyIssue {
  /** 1-based. */
  line: number;
  message: string;
}

/** An HTML comment that opens with `@tg:`. */
export interface TgComment {
  /** 1-based lines of the comment. */
  line: number;
  endLine: number;
  /** 1-based line of the heading it stands directly below (the underline of a setext heading), or null. */
  heading: number | null;
  /** What follows `@tg:` up to the end of the comment, as written, and the line it starts on. */
  body: string;
  bodyLine: number;
  /** Text after `-->` on its last line. */
  tail: string;
  closed: boolean;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
/** A line that starts a list item, quote, table or HTML block, so an underline below it makes no heading. */
const NO_SETEXT = /^ {0,3}(?:[-*+>|<]|\d+[.)]|$)/;
const COMMENT = /^ {0,3}<!--/;
const TG = /^\s*@tg:\s*/;

/**
 * The `<!-- @tg: … -->` comments of a Markdown text that start a line outside fenced code and frontmatter, whatever
 * they carry; {@link readSectionProps} reads the ones that hold a property block.
 */
export function tgComments(text: string): TgComment[] {
  if (!text.includes('@tg:')) return [];
  const lines = text.split(/\r?\n/);
  const out: TgComment[] = [];
  let fence: string | null = null;
  // The heading above, as long as only blank lines and comments follow it.
  let heading: number | null = null;
  let paragraph = false;
  for (let n = Math.max(0, frontmatterClose(lines) + 1); n < lines.length; n++) {
    const line = lines[n]!;
    const f = FENCE.exec(line)?.[1];
    if (fence) {
      if (f && f[0] === fence[0] && f.length >= fence.length && !line.trim().replace(/^[`~]+/, '')) fence = null;
      continue;
    }
    if (f) {
      fence = f;
      heading = null;
      paragraph = false;
      continue;
    }
    if (COMMENT.test(line)) {
      const start = n;
      const from = line.indexOf('<!--') + 4;
      let end = n;
      while (end < lines.length && !lines[end]!.slice(end === start ? from : 0).includes('-->')) end++;
      const closed = end < lines.length;
      const last = closed ? end : lines.length - 1;
      const inside = [line.slice(from), ...lines.slice(start + 1, last + 1)].join('\n');
      const close = inside.indexOf('-->');
      const content = closed ? inside.slice(0, close) : inside;
      const tg = TG.exec(content)?.[0];
      if (tg !== undefined) out.push({ line: start + 1, endLine: last + 1, heading, body: content.slice(tg.length), bodyLine: start + tg.split('\n').length, tail: closed ? inside.slice(close + 3).trim() : '', closed });
      paragraph = false;
      n = last;
      continue;
    }
    if (HEADING.test(line) || (paragraph && SETEXT.test(line))) {
      heading = n + 1;
      paragraph = false;
      continue;
    }
    if (line.trim()) heading = null;
    paragraph = paragraph ? !!line.trim() : !NO_SETEXT.test(line);
  }
  return out;
}

export interface SectionPropsReading {
  /** The text with the comments that were read blanked out, line for line, so no reader takes them for prose. */
  text: string;
  /** Properties by the 1-based line of the heading they stand below. */
  byHeading: Map<number, SectionProps>;
  issues: PropertyIssue[];
}

/**
 * Read `<!-- @tg: {key: value} -->` comments directly below headings. Other comments, `@tg:` ones without a property
 * block among them, are left as they are.
 */
// @tg: implements:: [[openspec:section-properties#Property comment]]
export function readSectionProps(text: string): SectionPropsReading {
  const byHeading = new Map<number, SectionProps>();
  const issues: PropertyIssue[] = [];
  const comments = tgComments(text).filter((c) => c.body.startsWith('{'));
  if (!comments.length) return { text, byHeading, issues };
  const lines = text.split(/\r?\n/);
  for (const c of comments) {
    if (!c.closed) {
      issues.push({ line: c.line, message: 'property comment is never closed with -->' });
      continue;
    }
    if (c.heading === null) {
      issues.push({ line: c.line, message: 'property comment is not directly below a heading, so it belongs to no section; move it under the heading, or use frontmatter for the whole file' });
      continue;
    }
    for (let n = c.line; n <= c.endLine; n++) lines[n - 1] = '';
    if (c.tail) issues.push({ line: c.endLine, message: `text after --> on the same line is part of the comment and not read: "${c.tail}"; put it on its own line` });
    try {
      const { props, end } = parseProps(c.body);
      const rest = c.body.slice(end).trim();
      if (rest) issues.push({ line: c.bodyLine + c.body.slice(0, end).split('\n').length - 1, message: `unexpected text after the properties: "${rest}"` });
      const at = byHeading.get(c.heading) ?? { heading: c.heading, values: {}, lines: {} };
      for (const [k, v] of Object.entries(props)) {
        at.values[k] = v;
        at.lines[k] = c.line;
      }
      byHeading.set(c.heading, at);
    } catch (e) {
      if (!(e instanceof PropsSyntaxError)) throw e;
      issues.push({ line: c.bodyLine + c.body.slice(0, e.offset).split('\n').length - 1, message: `malformed property comment: ${e.message}` });
    }
  }
  return { text: lines.join('\n'), byHeading, issues };
}

/** Graph properties every node gets from tg. */
const NODE_PROPS = ['type', 'types', 'path', 'title', 'file'];
export const SECTION_DERIVED: readonly string[] = [...NODE_PROPS, 'section', 'depth', 'startLine', 'endLine', 'summary'];
export const REQUIREMENT_DERIVED: readonly string[] = [...NODE_PROPS, 'requirement', 'framework', 'capability', 'name', 'text', 'line', 'status', 'change', 'removedBy'];
export const SCENARIO_DERIVED: readonly string[] = [...NODE_PROPS, 'scenario', 'requirement', 'name', 'line'];

/** Properties without those tg derives itself, each of which is reported; undefined when none are left. */
// @tg: implements:: [[openspec:section-properties#Derived properties win]]
export function withoutDerived(p: SectionProps | undefined, derived: readonly string[], what: string, issues: PropertyIssue[]): SectionProps | undefined {
  if (!p) return undefined;
  const out: SectionProps = { heading: p.heading, values: {}, lines: {} };
  for (const [k, v] of Object.entries(p.values)) {
    if (derived.includes(k)) {
      issues.push({ line: p.lines[k]!, message: `property "${k}" is set by tg on every ${what}, so the comment cannot set it; use another name` });
      continue;
    }
    out.values[k] = v;
    out.lines[k] = p.lines[k]!;
  }
  return Object.keys(out.values).length ? out : undefined;
}
