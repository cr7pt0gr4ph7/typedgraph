import { blankSpan, cellComments, tableRows } from '../edges/tables.js';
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
  /** 1-based lines of the list items it is indented below, innermost first. */
  items: number[];
  /** What follows `@tg:` up to the end of the comment, as written, and the line it starts on. */
  body: string;
  bodyLine: number;
  /** Text after `-->` on its last line. */
  tail: string;
  closed: boolean;
  /** For a comment in a cell of a table, its first and last column on the line, the last one exclusive. */
  cell?: { from: number; to: number };
}

// As in parseEdges: a backtick fence has no backtick after it, so ```code``` at the start of a line opens nothing.
const FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
/** A line that starts a list item, quote, table or HTML block, so an underline below it makes no heading. */
const NO_SETEXT = /^ {0,3}(?:[-*+>|<]|\d+[.)]|$)/;
const COMMENT = /^\s*<!--/;
const ITEM = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:\s+|$)/;
const BREAK = /^ {0,3}([-*_])[ \t]*(?:\1[ \t]*){2,}$/;
const TG = /^\s*@tg:\s*/;

/**
 * The `<!-- @tg: … -->` comments of a Markdown text that start a line outside fenced code and frontmatter, whatever
 * they carry; `readSectionProps` reads the ones that hold a property block. A comment belongs to a list item when it is
 * indented further than the item's marker, as the item's other text is. Comments in the cells of a Markdown table are
 * read too, since a line of its own would end the table.
 */
export function tgComments(text: string): TgComment[] {
  if (!text.includes('@tg:')) return [];
  const lines = text.split(/\r?\n/);
  const out: TgComment[] = [];
  let fence: { mark: string; col: number } | null = null;
  // The heading above, as long as only blank lines and comments follow it.
  let heading: number | null = null;
  let paragraph = false;
  const open: { line: number; depth: number }[] = [];
  // The list items around the line, outermost first: the column of the marker and of the text after it.
  const items: { line: number; marker: number; text: number }[] = [];
  const isRow = tableRows(lines);
  let blank = true;
  // Whether the line above is text of an item, which a line indented by four or more continues instead of being code.
  let itemText = false;
  for (let n = Math.max(0, frontmatterClose(lines) + 1); n < lines.length; n++) {
    const line = lines[n]!;
    const col = line.search(/\S/);
    const f = FENCE.exec(line)?.[1];
    if (fence) {
      if (f && f[0] === fence.mark[0] && f.length >= fence.mark.length && col <= (fence.col > 3 ? fence.col : 0) + 3 && !line.trim().replace(/^[`~]+/, '')) fence = null;
      continue;
    }
    if (col === -1) {
      blank = true;
      itemText = false;
      paragraph = false;
      continue;
    }
    const comment = COMMENT.test(line);
    const rule = !paragraph && BREAK.test(line);
    const marker = rule ? null : ITEM.exec(line);
    const ends = blank || comment || !!f || !!marker || rule;
    while (ends && items.length && col <= items.at(-1)!.marker) items.pop();
    const code = col > (items.at(-1)?.text ?? 0) + 3 && !itemText;
    blank = false;
    if (f && !code) {
      fence = { mark: f, col };
      itemText = false;
      heading = null;
      paragraph = false;
      continue;
    }
    if (comment && !code) {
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
      if (tg !== undefined) out.push({ line: start + 1, endLine: last + 1, heading, sections: open.map((h) => h.line).reverse(), items: items.map((i) => i.line).reverse(), body: content.slice(tg.length), bodyLine: start + tg.split('\n').length, tail: closed ? inside.slice(close + 3).trim() : '', closed });
      paragraph = false;
      itemText &&= col > (items.at(-1)?.text ?? 0) + 3;
      n = last;
      continue;
    }
    if (HEADING.test(line) || (paragraph && SETEXT.test(line))) {
      heading = n + 1;
      const depth = HEADING.test(line) ? /#+/.exec(line)![0].length : line.trim()[0] === '=' ? 1 : 2;
      while (open.length && open.at(-1)!.depth >= depth) open.pop();
      open.push({ line: heading, depth });
      items.length = 0;
      itemText = false;
      paragraph = false;
      continue;
    }
    heading = null;
    paragraph ||= !NO_SETEXT.test(line);
    if (code) continue;
    if (marker) items.push({ line: n + 1, marker: col, text: marker[0].length });
    itemText = items.length > 0;
    if (!isRow(n)) continue;
    for (const { from, to, body, closed } of cellComments(line)) {
      out.push({ line: n + 1, endLine: n + 1, heading: null, sections: open.map((h) => h.line).reverse(), items: items.map((i) => i.line).reverse(), body, bodyLine: n + 1, tail: '', closed, cell: { from, to } });
    }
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
    if (c.cell) {
      lines[c.line - 1] = blankSpan(lines[c.line - 1]!, c.cell);
      continue;
    }
    for (let n = c.line; n <= c.endLine; n++) lines[n - 1] = '';
    lines[c.endLine - 1] = c.tail;
  }
  return lines.join('\n');
}

/** The text with the `<!-- @tg: … -->` comments in table cells blanked, which Markdown takes for text of the table. */
export function withoutCellComments(text: string): string {
  const cells = tgComments(text).filter((c) => c.cell && c.closed);
  if (!cells.length) return text;
  const lines = text.split(/\r?\n/);
  for (const c of cells) lines[c.line - 1] = blankSpan(lines[c.line - 1]!, c.cell!);
  return lines.join('\n');
}
