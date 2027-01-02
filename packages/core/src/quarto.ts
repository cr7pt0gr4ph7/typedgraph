import { frontmatterClose } from './schema/frontmatter.js';

// No pattern here may try one run of spaces or colons in two ways: on a long run that takes quadratic time.
const FENCE = /^(\s*)(`{3,}(?=[^`]*$)|~{3,})(.*)$/;
/** A line that opens or closes a fenced div: `::: {.callout-note}`, `:::: columns`, `:::`. */
const DIV = /^\s*:{3,}(?!:)(?:\s*\{.*\}|\s*[^\s{}:]+)?\s*(?::+\s*)?$/;
const DIV_CLOSE = /^\s*:{3,}\s*$/;
/** Divs whose headings are titles: a callout's first one, and the tabs of a tabset. */
const TITLED = /[\s{.:](?:callout-(?:note|tip|warning|caution|important)|panel-tabset)(?![\w-])/;
const ATX = /^( {0,3}(#{1,6})[ \t]+)(.*)$/;
const UNDERLINE = /^ {0,3}(?:=+|-+)\s*$/;
const ATTR = String.raw`(?:[#.][^\s{}]+|-|[\w:.-]+=(?:"[^"]*"|'[^']*'|[^\s{}"']*))`;
/** Pandoc attributes: `{#sec-setup .unnumbered key="value"}`, `{-}`. Other braces are text. */
const ATTRS = String.raw`\{\s*(?:${ATTR}(?:\s+${ATTR})*\s*)?\}`;
const TRAILING_ATTRS = new RegExp(String.raw`${ATTRS}\s*$`);
const SPAN = new RegExp(String.raw`(?<![\]\[!])\[([^[\]]*)\]${ATTRS}`, 'g');

/** Heading text as the rendered page shows it: its attributes go, and `[New]{.badge}` is `New`. */
function headingText(text: string): string {
  const plain = text.replace(SPAN, '$1');
  const at = plain.search(TRAILING_ATTRS);
  return at < 0 ? plain : plain.slice(0, at).trimEnd();
}

/** The id a heading is given in its attributes, `{#sec-setup}` or `{id="sec-setup"}`; of several the last, as in Pandoc. */
function headingId(text: string): string | null {
  const attrs = TRAILING_ATTRS.exec(text.replace(SPAN, '$1'))?.[0].match(new RegExp(ATTR, 'g')) ?? [];
  const ids = attrs.flatMap((a) => (a.startsWith('#') ? [a.slice(1)] : a.startsWith('id=') ? [a.slice(3).replace(/^(["'])(.*)\1$/, '$2')] : []));
  return ids.at(-1) || null;
}

export interface QuartoParts {
  /** The page as Markdown, line for line. */
  text: string;
  /** Ids written on headings, by the 1-based line of the heading. The titles of callouts and tabs have none. */
  ids: Map<number, string>;
}

/**
 * A Quarto or R Markdown file as the Markdown its readers see: attributes leave the headings, the lines of fenced divs
 * (`:::`) are blank, and the headings that title a callout or the tabs of a tabset are text, since they start no section
 * in the rendered page. A fence inside a longer fence loses its marks, because the readers of edges and chunks count
 * three backticks. Every line keeps its number. Shortcodes, cross references and inline code stay as written, and
 * nothing is run or included.
 */
// @tg: implements:: [[openspec:tg-cli#Quarto syntax in notes]] {confidence: partial}
export function quartoToMarkdown(text: string): string {
  return quartoParts(text).text;
}

/** As {@link quartoToMarkdown}, with the ids of the headings. */
export function quartoParts(text: string): QuartoParts {
  const ids = new Map<number, string>();
  /** A heading without its attributes, whose id is kept. */
  const heading = (title: string, n: number): string => {
    const id = headingId(title);
    if (id) ids.set(n + 1, id);
    return headingText(title);
  };
  const lines = text.split(/\r?\n/);
  const start = frontmatterClose(lines) + 1;
  let fence: string | null = null;
  /** Open divs: the heading level that is a title there, 0 while the next heading decides it, -1 when none is. */
  const divs: { tabs: boolean; level: number }[] = [];
  const out = lines
    .map((line, n) => {
      // The section reader takes no spaces after a fence, and Pandoc does.
      if (n < start) return n === 0 || n === start - 1 ? '---' : line;
      const div = divs[divs.length - 1];
      const f = FENCE.exec(line);
      if (fence !== null) {
        if (!f) return line;
        if (f[2]![0] !== fence[0] || f[2]!.length < fence.length || f[3]!.trim()) return `${f[1]}${f[3]}`;
        fence = null;
        return line;
      }
      const h = f ? null : ATX.exec(line);
      const title = h && div ? div.level === 0 || div.level === h[2]!.length : false;
      // What stands first in a callout is its title or its text; a tabset may begin with either.
      if (div && line.trim() && !div.tabs) div.level = -1;
      else if (div && title) div.level = h![2]!.length;
      if (f) {
        fence = f[2]!;
        return line;
      }
      if (DIV.test(line)) {
        if (DIV_CLOSE.test(line)) divs.pop();
        else divs.push({ tabs: line.includes('panel-tabset'), level: TITLED.test(line) ? 0 : -1 });
        return '';
      }
      if (h) return title ? headingText(h[3]!) : h[1]! + heading(h[3]!, n);
      return line.trim() && UNDERLINE.test(lines[n + 1] ?? '') && !UNDERLINE.test(line) ? heading(line, n) : line;
    })
    .join('\n');
  return { text: out, ids };
}
