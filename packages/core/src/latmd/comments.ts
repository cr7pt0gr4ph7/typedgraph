import { frontmatterClose } from '../schema/frontmatter.js';

/** An HTML comment that opens with `@tg:`. */
export interface TgComment {
  /** 1-based lines of the comment. */
  line: number;
  endLine: number;
  /** 1-based line of the heading it stands directly below (the underline of a setext heading), or null. */
  heading: number | null;
  /** 1-based lines of the headings of the sections around it, innermost first. */
  sections: number[];
  /** What follows `@tg:` up to the end of the comment, as written, and the line it starts on. */
  body: string;
  bodyLine: number;
  /** Text after `-->` on its last line. */
  tail: string;
  closed: boolean;
}

// As in parseEdges: a backtick fence has no backtick after it, so ```code``` at the start of a line opens nothing.
const FENCE = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
/** A line that starts a list item, quote, table or HTML block, so an underline below it makes no heading. */
const NO_SETEXT = /^ {0,3}(?:[-*+>|<]|\d+[.)]|$)/;
const COMMENT = /^ {0,3}<!--/;
const TG = /^\s*@tg:\s*/;

/**
 * The `<!-- @tg: … -->` comments of a Markdown text that start a line outside fenced code and frontmatter, whatever
 * they carry; `readSectionProps` reads the ones that hold a property block.
 */
export function tgComments(text: string): TgComment[] {
  if (!text.includes('@tg:')) return [];
  const lines = text.split(/\r?\n/);
  const out: TgComment[] = [];
  let fence: string | null = null;
  // The heading above, as long as only blank lines and comments follow it.
  let heading: number | null = null;
  let paragraph = false;
  const open: { line: number; depth: number }[] = [];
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
      if (tg !== undefined) out.push({ line: start + 1, endLine: last + 1, heading, sections: open.map((h) => h.line).reverse(), body: content.slice(tg.length), bodyLine: start + tg.split('\n').length, tail: closed ? inside.slice(close + 3).trim() : '', closed });
      paragraph = false;
      n = last;
      continue;
    }
    if (HEADING.test(line) || (paragraph && SETEXT.test(line))) {
      heading = n + 1;
      const depth = HEADING.test(line) ? /#+/.exec(line)![0].length : line.trim()[0] === '=' ? 1 : 2;
      while (open.length && open.at(-1)!.depth >= depth) open.pop();
      open.push({ line: heading, depth });
      paragraph = false;
      continue;
    }
    if (line.trim()) heading = null;
    paragraph = paragraph ? !!line.trim() : !NO_SETEXT.test(line);
  }
  return out;
}

/**
 * The text with its closed `<!-- @tg: … -->` comments blanked, line for line, for readers of prose: an edge in a comment
 * is no part of what a requirement or an element says. Text after the `-->` stays.
 */
export function withoutTgComments(text: string): string {
  const comments = tgComments(text).filter((c) => c.closed);
  if (!comments.length) return text;
  const lines = text.split(/\r?\n/);
  for (const c of comments) {
    for (let n = c.line; n <= c.endLine; n++) lines[n - 1] = '';
    lines[c.endLine - 1] = c.tail;
  }
  return lines.join('\n');
}
