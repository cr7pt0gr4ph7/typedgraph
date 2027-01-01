/** An HTML comment inside a cell of a Markdown table that opens with `@tg:`. */
export interface CellComment {
  /** Its first and last column on the line, the last one exclusive. */
  from: number;
  to: number;
  /** What follows `@tg:` up to the end of the comment, with `\|` read as `|`. */
  body: string;
  closed: boolean;
}

const DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const isDelimiter = (line: string | undefined): boolean => !!line && line.includes('|') && DELIMITER.test(line);
/** A line that starts another block, so it ends the table above. */
const BLOCK = /^\s*(?:#{1,6}(?:\s|$)|>|[-*+]\s|\d+[.)]\s|<!--|`{3}|~{3})/;
const CODE_SPAN = /(`+)(?!`).*?[^`]\1(?!`)/g;
const OPEN = /<!--\s*@tg:\s*/g;

/**
 * Tells for the lines of a Markdown text, asked in order, whether each is a row of a table: a header with a delimiter
 * row (`| --- | --- |`) below it and every line up to a blank one or another block. Lines that are not asked about,
 * such as those of a fence, end a table.
 */
export function tableRows(lines: readonly string[]): (n: number) => boolean {
  let last = -2;
  let inside = false;
  return (n) => {
    const line = lines[n]!;
    inside = last === n - 1 && inside ? !!line.trim() && !BLOCK.test(line) : line.includes('|') && isDelimiter(lines[n + 1]);
    last = n;
    return inside;
  };
}

/** The `<!-- @tg: … -->` comments in one table row, outside code spans. */
export function cellComments(line: string): CellComment[] {
  if (!line.includes('@tg:')) return [];
  const text = line.replace(CODE_SPAN, (code) => ' '.repeat(code.length));
  const out: CellComment[] = [];
  OPEN.lastIndex = 0;
  for (let m = OPEN.exec(text); m; m = OPEN.exec(text)) {
    const close = line.indexOf('-->', OPEN.lastIndex);
    const end = close === -1 ? line.length : close;
    const to = close === -1 ? end : end + 3;
    out.push({ from: m.index, to, body: line.slice(OPEN.lastIndex, end).replace(/\\\|/g, '|'), closed: close !== -1 });
    OPEN.lastIndex = to;
  }
  return out;
}

/** The line with a span of columns replaced by spaces, so other columns stay where they are. */
export function blankSpan(line: string, { from, to }: { from: number; to: number }): string {
  return line.slice(0, from) + ' '.repeat(to - from) + line.slice(to);
}
