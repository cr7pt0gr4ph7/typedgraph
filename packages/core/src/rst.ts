import { oneLineYaml, type YamlParser } from './asciidoc/meta.js';
import { edgeLine, type Diagnostic } from './edges/parse.js';
import { isNoteFile, noteFile, noteNames, noteStem } from './notes.js';

/** Where the links of an `.rst` note lead, which takes every note of the project to know. */
export interface RstRefs {
  /** The note that defines a label (`.. _name:`), or null. */
  label(name: string): string | null;
  /** The file a document path written in the note `from` means, and whether it is a note. */
  doc(target: string, from: string): { path: string; found: boolean };
}

/** A wiki link whose text reStructuredText reads as a reference, such as `[[b_]]`. */
interface ReservedLink {
  line: number;
  column: number;
  written: string;
  escaped: string;
}

interface RstNote {
  /** The note as Markdown, line for line. */
  markdown: string;
  /** Labels it defines, normalized. */
  labels: string[];
  /** The field list before the title, as written. */
  fields: { name: string; lines: string[] }[];
  reserved: ReservedLink[];
}

/** A line of one repeated punctuation character: an underline, an overline or a transition. */
const RULE = /^([!-/:-@[-`{-~])\1*$/;
const LIST_MARKERS = /^ *(?:(?:[-+*•‣⁃]|\(?(?:\d+|[A-Za-z]|[ivxlcdmIVXLCDM]+|#)[.)]) +)*/;
const FIELD = /^:(?![: ])((?:[^:\\]|\\.|:(?![ `]|$))*(?<! )):(?: +|$)(.*)$/;
/** Lines that start another construct, so an underline below them makes no title. */
const NO_TITLE = /^(?:[-+*•‣⁃](?: |$)|>>>(?: |$)|\|(?: |$)|\+-[-+]+-\+ *$|=+(?: +=+)+ *$|\.\.(?: |$)|__(?: |$))/;
const EXPLICIT = /^\.\.(?: +|$)/;
const NAME = '(?:(?!_)[\\p{L}\\p{N}_])+';
const SIMPLE_NAME = `${NAME}(?:[-._+:]${NAME})*`;
const DIRECTIVE = new RegExp(`^(${SIMPLE_NAME}) ?::(?: +|$)(.*)$`, 'u');
const TARGET = /^_(?![ _])(?:`((?:[^`\\]|\\.)+)`|((?:\\.|[^\\:]|:(?! |$))+)):(?: +|$)(.*)$/;
const FOOTNOTE = /^\[[^\]\s]+\](?: +|$)(.*)$/;
const OPTION = /^ +:([^:\s][^:]*):(?: +(.*)|)$/;
/** Inline markup that matters here: literals, interpreted text with and without a role, references, wiki links and what Markdown would take for a link. */
const INLINE = /``[^]*?``|(?<![\w:`\\]):([A-Za-z][\w:.+-]*):`((?:[^`\\]|\\[^])+)`|(?<![\w`\\])`((?:[^`\\]|\\[^])+)`(__?(?!\w))?|\[\[([^\]\n]+)\]\]|\]\(/g;
/** One target at the start of an edge line's value. */
const EDGE_TARGET = / *(?:\[\[([^\]]+)\]\]|:(doc|ref):`((?:[^`\\]|\\.)+)`|`((?:[^`\\]|\\.)+)`__?|\[(?:[^[\]]|\[[^\]]*\])*\]\([^)]*\))/y;
/** `Title <target>` inside a role or a reference. */
const TITLED = /^([^]*?)\s*<([^<>]+)>$/;
/** Part of a wiki link that ends in `_` or `__`, which reStructuredText reads as a reference to another target. */
const REFERENCE_NAME = new RegExp(`((?:^|[\\s\\-/:'"<({[])${SIMPLE_NAME})(__?)(?=$|[\\s\\-/:'">)}\\].,;!?])`, 'gu');
/** `name_` or `[name]_` in a title. */
const CITED = new RegExp(`(?<![\\w\\\\])(\\[[^\\]\\s]+\\]|${SIMPLE_NAME})__?(?![\\w])`, 'gu');
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Directives whose body is code or data, by their name without a domain. */
const CODE_DIRECTIVES = new Set(['code', 'code-block', 'code-cell', 'sourcecode', 'parsed-literal', 'doctest', 'testcode', 'testsetup', 'testcleanup', 'testoutput', 'ipython', 'prompt', 'jupyter-execute', 'math', 'raw', 'productionlist', 'graphviz', 'graph', 'digraph', 'mermaid', 'uml', 'plot', 'command-output', 'literalinclude']);
/** Directives that show nothing of their own. */
const HIDDEN_DIRECTIVES = new Set(['index', 'meta', 'role', 'default-role', 'highlight', 'module', 'currentmodule', 'program', 'tabularcolumns', 'sectionauthor', 'codeauthor', 'contents', 'sectnum']);
/** Directives whose argument is a path, a class name or a condition, with a body of ordinary text. */
const SILENT_ARGUMENT = new Set(['image', 'figure', 'include', 'container', 'rst-class', 'only', 'ifconfig', 'list-table', 'hlist', 'autosummary']);

const blank = (line: string | undefined): boolean => line === undefined || !line.trim();
const indentOf = (line: string): number => line.length - line.trimStart().length;
const unescape = (text: string): string => text.replace(/\\\s/g, '').replace(/\\([^\s])/g, '$1');
const labelName = (name: string): string => unescape(name).trim().replace(/\s+/g, ' ').toLowerCase();
/** Columns a title takes: wide characters count twice, as docutils counts them. */
const width = (text: string): number => [...text].reduce((n, c) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u.test(c) ? 2 : /\p{Mn}/u.test(c) ? 0 : 1), 0);

/** The title that starts at line `i`: its text, style and length in lines, or null. */
function titleAt(lines: readonly string[], i: number): { text: string; style: string; length: number } | null {
  const line = lines[i]!;
  const next = (lines[i + 1] ?? '').trimEnd();
  const fits = (rule: string, text: string) => rule.length >= 4 || rule.length >= width(text);
  if (RULE.test(line)) {
    if (!next || RULE.test(next) || (lines[i + 2] ?? '').trimEnd() !== line || !fits(line, next)) return null;
    return { text: next.trim(), style: line[0]! + line[0]!, length: 3 };
  }
  if (!RULE.test(next) || NO_TITLE.test(line) || FIELD.test(line) || !fits(next, line)) return null;
  return { text: line, style: next[0]!, length: 2 };
}

/** A title without its inline markup, which a section id cannot hold; a link is its text and no link. */
function titleText(title: string): string {
  // An underscore in code or a role is kept from the steps that read references.
  const keep = (code: string) => code.replace(/_/g, '\0');
  const plain = title
    .replace(INLINE, (all: string, _role?: string, content?: string, text?: string) => {
      if (all.startsWith('``')) return keep(all.slice(2, -2));
      const inner = content ?? text;
      if (inner === undefined) return all;
      const shown = TITLED.exec(inner)?.[1] || inner;
      return keep(shown.startsWith('~') ? shown.slice(shown.lastIndexOf('.') + 1).replace(/^~/, '') : shown.replace(/^!/, ''));
    })
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(?<![\w*\\])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g, '$1')
    .replace(CITED, '$1')
    .replace(/\0/g, '_')
    .trim();
  return plain || title;
}

/** Text as Markdown reads it the same way: what Markdown alone would take for a heading, a fence or a comment is escaped. */
function asMarkdown(line: string): string {
  if (/^ {0,3}(?:=+|-+) *$/.test(line)) return '';
  return line.replace(/^( *)(?=#{1,6}(?: |$)|`{3}|~{3}|<!--)/, '$1\\');
}

/** Read an `.rst` file. Without `refs` the links that need other notes stay as written. */
function readRst(text: string, path = '', refs?: RstRefs): RstNote {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.replace(/\t/g, '        '));
  const n = lines.length;
  const out: string[] = new Array<string>(n).fill('');
  /** What a line of `out` still needs: inline markup of text, the same of a directive's argument, or a `toctree` entry. */
  const todo: ('text' | 'argument' | 'entry' | undefined)[] = new Array(n);
  const labels: string[] = [];
  const reserved: ReservedLink[] = [];
  const styles: string[] = [];

  /** First line after the lines below `i` that are indented deeper than `col`; blank lines at their end are not part of them. */
  const bodyEnd = (i: number, col: number): number => {
    let end = i + 1;
    for (let j = end; j < n && (blank(lines[j]) || indentOf(lines[j]!) > col); j++) if (!blank(lines[j])) end = j + 1;
    return end;
  };

  /** Write lines as fenced code. The fences take the blank lines around them, so every line keeps its number. */
  const fenced = (from: number, to: number, openAt: number): number => {
    const code = lines.slice(from, to);
    const fence = '`'.repeat(Math.max(3, ...code.map((l) => (/^ *(`{3,})/.exec(l)?.[1]!.length ?? 0) + 1)));
    for (let j = from; j < to; j++) out[j] = lines[j]!;
    const open = openAt >= 0 && (out[openAt] === '' || openAt < from - 1) ? openAt : from;
    out[open] = fence;
    if (to >= n) return to;
    const close = blank(lines[to]) ? to : to - 1;
    if (close > open) out[close] = fence;
    else out[open] = '';
    return Math.max(close + 1, to);
  };

  const { fields, from, to } = readFields(lines, bodyEnd);
  /** Indentation of the paragraph the last line belongs to, or null between blocks. */
  let paragraph: number | null = null;
  for (let i = 0; i < n; ) {
    const line = lines[i]!;
    if (i === from && to > from) {
      i = to;
      continue;
    }
    if (blank(line)) {
      paragraph = null;
      i++;
      continue;
    }
    const indent = indentOf(line);
    let col = indent;
    if (paragraph !== indent) {
      const trimmed = line.trimEnd();
      const title = indent === 0 ? titleAt(lines.slice(i, i + 3).map((l) => l.trimEnd()), 0) : null;
      if (title) {
        if (!styles.includes(title.style)) styles.push(title.style);
        out[i] = `${'#'.repeat(Math.min(6, styles.indexOf(title.style) + 1))} ${titleText(title.text)}`;
        i += title.length;
        paragraph = null;
        continue;
      }
      if (indent === 0 && RULE.test(trimmed) && trimmed.length >= 4 && blank(lines[i + 1])) {
        i++;
        continue;
      }
      col = LIST_MARKERS.exec(line)![0].length;
      const rest = line.slice(col).trimEnd();
      if (EXPLICIT.test(rest)) {
        paragraph = null;
        i = explicit(i, col, rest.slice(2).trimStart());
        continue;
      }
      if (/^>>>(?: |$)/.test(rest)) {
        let end = i + 1;
        while (!blank(lines[end])) end++;
        i = fenced(i, end, i - 1);
        paragraph = null;
        continue;
      }
      paragraph = FIELD.test(rest) ? null : col;
    }
    out[i] = line.trimEnd();
    todo[i] = 'text';
    if (!out[i]!.endsWith('::') || (!blank(lines[i + 1]) && indentOf(lines[i + 1]!) <= col)) {
      i++;
      continue;
    }
    // `::` at the end of a paragraph: the indented block below is literal, or an unindented one quoted with one character.
    out[i] = out[i]!.replace(/(^|\s)::$/, '').replace(/::$/, ':').trimEnd();
    let start = i + 1;
    while (start < n && blank(lines[start])) start++;
    let end = start;
    if (start < n && indentOf(lines[start]!) > col) end = bodyEnd(start, col);
    else if (start < n && indentOf(lines[start]!) === col && /[!-/:-@[-`{-~]/.test(lines[start]![col]!)) while (!blank(lines[end]) && lines[end]![col] === lines[start]![col]) end++;
    paragraph = null;
    i = end > start ? fenced(start, end, start - 1) : i + 1;
  }

  /** A comment, target, footnote, substitution or directive at line `i`; returns the line to go on with. */
  function explicit(i: number, col: number, content: string): number {
    if (!content && blank(lines[i + 1])) return i + 1;
    const end = bodyEnd(i, col);
    const directive = DIRECTIVE.exec(content);
    if (directive) {
      const name = directive[1]!.toLowerCase().replace(/^.*:/, '');
      let j = i + 1;
      for (let m; j < end && (m = OPTION.exec(lines[j]!)); j++) if (m[1] === 'name' && m[2]?.trim()) labels.push(labelName(m[2]));
      if (CODE_DIRECTIVES.has(name)) {
        while (j < end && blank(lines[j])) j++;
        return j < end ? fenced(j, end, i) : end;
      }
      if (HIDDEN_DIRECTIVES.has(name)) return end;
      if (name === 'toctree') {
        for (; j < end; j++) {
          out[j] = lines[j]!.trim();
          if (out[j]) todo[j] = 'entry';
        }
        return end;
      }
      if (!SILENT_ARGUMENT.has(name) && directive[2]) {
        out[i] = directive[2];
        todo[i] = 'argument';
      }
      // The body is ordinary text, read where it stands.
      return j;
    }
    const target = TARGET.exec(content);
    if (target) {
      if (!target[3] && end === i + 1) labels.push(labelName(target[1] ?? target[2]!));
      return end;
    }
    const note = FOOTNOTE.exec(content);
    if (note) {
      out[i] = note[1]!;
      todo[i] = 'argument';
      return i + 1;
    }
    if (content.startsWith('@tg:')) {
      for (let j = i; j < end; j++) out[j] = j === i ? `<!-- ${content}` : lines[j]!;
      out[end - 1] += ' -->';
    }
    return end;
  }

  /** A wiki link without the backslashes reStructuredText needs; one it would read as a reference is noted. */
  const wiki = (written: string, line: number, column: number): string => {
    const masked = written.replace(/\\./g, 'xx');
    if (masked.search(REFERENCE_NAME) !== -1) {
      const escaped = written.replace(REFERENCE_NAME, (_, name: string, tail: string) => name + tail.replace(/_/g, '\\_'));
      reserved.push({ line, column, written: `[[${written}]]`, escaped: `[[${escaped}]]` });
    }
    return `[[${unescape(written)}]]`;
  };

  /** A `:doc:`, `:ref:` or file link as a wiki link; null when it leads to no other note. An edge line also keeps a missing target. */
  const link = (kind: 'doc' | 'ref' | 'file', content: string, edge: boolean): string | null => {
    if (!refs || content.startsWith('!')) return null;
    const titled = TITLED.exec(content);
    if (kind === 'file' && !titled) return null;
    const target = unescape(titled?.[2] ?? content).trim().replace(/\s+/g, ' ');
    const file = target.replace(/#.*$/, '');
    if (kind !== 'ref' && (SCHEME.test(target) || (kind === 'file' && !isNoteFile(file)))) return null;
    const at = kind === 'ref' ? refs.label(labelName(target)) : refs.doc(file, path);
    const found = typeof at === 'string' ? at : at?.found ? at.path : null;
    const safe = (s: string) => s.replace(/[[\]|#\s]+/g, ' ').trim();
    if (!edge && (found === null || found === path)) return null;
    const title = titled?.[1] ? safe(unescape(titled[1])) : '';
    return `[[${found ?? (typeof at === 'object' && at ? at.path : `${REF_LINK}${safe(target)}`)}${title ? `|${title}` : ''}]]`;
  };

  /** An edge line with its targets as wiki links, or null when the line is none. */
  const edgeText = (line: string, at: number): string | null => {
    const edge = /^ *\.\. /.test(line) ? null : edgeLine(line);
    if (!edge) return null;
    let done = '';
    let end = 0;
    for (let first = true; ; first = false) {
      const comma = first ? '' : (/^ *,/.exec(edge.value.slice(end))?.[0] ?? null);
      if (comma === null) break;
      EDGE_TARGET.lastIndex = end + comma.length;
      const m = EDGE_TARGET.exec(edge.value);
      if (!m) break;
      const lead = comma + / */.exec(m[0])![0];
      const written = m[0].trimStart();
      if (m[1] !== undefined) done += lead + wiki(m[1], at, edge.valueStart + m.index + m[0].length - written.length);
      else if (m[2]) done += lead + (link(m[2] as 'doc' | 'ref', m[3]!, true) ?? written);
      else done += lead + (m[4] ? (link('file', m[4], true) ?? written) : written);
      end = EDGE_TARGET.lastIndex;
    }
    return end ? line.slice(0, edge.valueStart) + done + edge.value.slice(end) : null;
  };

  /** Inline markup of lines `from` to `to`, read as one text because a role may run over a line end. */
  const inline = (from: number, to: number) => {
    const source = out.slice(from, to).join('\n');
    const done = source.replace(INLINE, (all: string, role: string | undefined, content: string | undefined, text: string | undefined, reference: string | undefined, name: string | undefined, offset: number) => {
      // `list[T](x)` is no link here.
      if (all === '](') return ']\\(';
      if (name !== undefined) {
        const before = source.slice(0, offset);
        return wiki(name, from + before.split('\n').length - 1, offset - before.lastIndexOf('\n') - 1);
      }
      const made = role === 'doc' || role === 'ref' ? link(role, content!, false) : reference ? link('file', text!, false) : null;
      return made === null ? all : made + '\n'.repeat(all.split('\n').length - 1);
    });
    for (const [k, line] of done.split('\n').entries()) {
      // A line that starts a directive inside a paragraph, and a directive's argument, are never edge lines.
      const inert = todo[from + k] === 'argument' || /^ *\.\. /.test(line);
      out[from + k] = asMarkdown(inert && edgeLine(line) ? line.replace('::', ': :') : line);
    }
  };

  for (let i = 0; i < n; ) {
    if (todo[i] === 'entry') {
      const entry = out[i]!;
      const at = TITLED.exec(entry)?.[2] ?? entry;
      out[i] = refs ? (at === 'self' ? '' : (link('doc', entry, false) ?? '')) : asMarkdown(entry);
      i++;
    } else if (todo[i]) {
      const edge = todo[i] === 'text' ? edgeText(out[i]!, i) : null;
      if (edge !== null) {
        out[i++] = edge;
        continue;
      }
      let end = i + 1;
      while (todo[end] === 'text' && edgeLine(out[end]!) === null) end++;
      inline(i, end);
      i = end;
    } else i++;
  }
  return { markdown: out.join('\n'), labels, fields, reserved };
}

/** What a `:ref:` on an edge line that finds no label becomes: a link to this and the label. */
export const REF_LINK = ':ref:';

/** The labels an `.rst` note defines, which `:ref:` in any note can name. */
export const rstLabels = (text: string): string[] => readRst(text).labels;

/** The field list before the title, after comments and labels, with the lines it takes. */
function readFields(lines: readonly string[], bodyEnd: (i: number, col: number) => number): { fields: RstNote['fields']; from: number; to: number } {
  let i = 0;
  while (i < lines.length && (blank(lines[i]) || (EXPLICIT.test(lines[i]!) && !DIRECTIVE.test(lines[i]!.slice(2).trimStart())))) i = blank(lines[i]) ? i + 1 : bodyEnd(i, 0);
  const from = i;
  let to = i;
  const fields: RstNote['fields'] = [];
  for (let m; i < lines.length && (m = FIELD.exec(lines[i]!)); ) {
    to = bodyEnd(i, 0);
    fields.push({ name: unescape(m[1]!).trim(), lines: [m[2]!, ...lines.slice(i + 1, to)].map((l) => l.trim()).filter(Boolean) });
    i = to;
    while (i < lines.length && blank(lines[i])) i++;
  }
  return { fields, from, to };
}

/** One field value: YAML where it is written as YAML, else the text. */
function fieldValue(written: string, parseYaml?: YamlParser): unknown {
  const text = unescape(written);
  // `[[x]]` is a link, and `#` starts no comment here.
  if (written.startsWith('[[') || (!/^[[{"']/.test(written) && /\s#/.test(written))) return text;
  const value = oneLineYaml(written, parseYaml);
  if (typeof value === 'string') return /^["']/.test(written) && value !== written ? value : text;
  // `Cache: why` is a text, not a mapping.
  if (typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date) && !written.startsWith('{')) return text;
  return value;
}

/** Properties of an `.rst` note: the field list before its title. A field without a value, such as `:orphan:`, is none. */
// @tg: implements:: [[openspec:tg-cli#reStructuredText properties]]
export function rstProperties(text: string, parseYaml?: YamlParser): Record<string, unknown> | null {
  const filled = readRst(text).fields.filter((f) => f.lines.length);
  if (!filled.length) return null;
  return Object.fromEntries(filled.map((f) => {
    const items = f.lines.map((l) => /^[-*+] +(.+)$/.exec(l)?.[1]);
    const list = items.length > 0 && items.every((x): x is string => x !== undefined);
    return [f.name, list ? items.map((x) => fieldValue(x!, parseYaml)) : fieldValue(f.lines.join(' '), parseYaml)];
  }));
}

/**
 * An `.rst` file as Markdown: titles become `#` headings, literal blocks and code directives fenced code, comments,
 * targets and the field list before the title blank lines, and `.. @tg: …` the HTML comment `<!-- @tg: … -->`. With
 * `refs`, `:doc:`, `:ref:` and `toctree` entries become wiki links to the notes they name. Every line keeps its number,
 * except that a title with an overline starts at the overline.
 *
 * A light reader, not docutils: it runs no directive. Not idempotent, so each reader applies it once, to the text of the file.
 */
// @lat: [[rst#Converted before reading]]
// @tg: implements:: [[openspec:tg-cli#reStructuredText sections]] {confidence: partial}
// @tg: implements:: [[openspec:tg-cli#reStructuredText links]] {confidence: partial}
export function rstToMarkdown(text: string, path?: string, refs?: RstRefs): string {
  return readRst(text, path, refs).markdown;
}

/** Wiki links of an `.rst` note that reStructuredText reads as references, which fail or vanish when the page is built. */
// @tg: implements:: [[openspec:tg-cli#reStructuredText links]] {confidence: partial}
export function rstLinkDiagnostics(path: string, text: string): Diagnostic[] {
  return readRst(text, path).reserved.map((r) => ({ path, line: r.line, column: r.column, code: 'rst-reference', message: `reStructuredText reads the \`_\` in ${r.written} as a reference; write ${r.escaped}` }));
}

/** A path with its note extension in lower case, as the table of extensions writes it: `setup.Rmd` is `setup.rmd`. */
const lowerExt = (path: string) => noteStem(path) + (noteFile(path)?.ext ?? '');

/**
 * Where links between `.rst` notes lead. A label is looked up in every note, and the first note in path order wins. A
 * document path that starts with `/` begins at the nearest folder above the note that `isSphinxRoot` accepts, else at
 * the project root.
 */
// @lat: [[rst#Links between pages]]
// @tg: implements:: [[openspec:tg-cli#reStructuredText links]] {confidence: partial}
export function rstRefs(notes: readonly { path: string; text: string }[], isSphinxRoot: (folder: string) => boolean = () => false): RstRefs {
  const paths = new Map(notes.map((n) => [lowerExt(n.path), n.path]));
  let labels: Map<string, string> | null = null;
  const labelsOf = () => {
    if (labels) return labels;
    labels = new Map();
    const rst = notes.filter((n) => n.path.toLowerCase().endsWith('.rst') && /^\s.*:name:|\.\. +_/m.test(n.text));
    for (const note of rst.sort((a, b) => (a.path < b.path ? -1 : 1))) for (const name of readRst(note.text).labels) if (!labels.has(name)) labels.set(name, note.path);
    return labels;
  };
  const roots = new Map<string, string[]>();
  const rootOf = (folder: string[]): string[] => {
    const key = folder.join('/');
    let root = roots.get(key);
    if (!root) roots.set(key, (root = !folder.length || isSphinxRoot(key) ? folder : rootOf(folder.slice(0, -1))));
    return root;
  };
  return {
    label: (name) => labelsOf().get(labelName(name)) ?? null,
    doc: (target, from) => {
      const folder = from.split('/').slice(0, -1);
      const parts = target.startsWith('/') ? [...rootOf(folder)] : folder;
      for (const s of target.split('/')) {
        if (s === '..') parts.pop();
        else if (s && s !== '.') parts.push(s);
      }
      const path = parts.join('/');
      const found = [path, `${path}.rst`, ...noteNames(path).flat()].map((p) => paths.get(lowerExt(p))).find((p) => p !== undefined);
      return { path: found ?? (isNoteFile(path) ? path : `${path}.rst`), found: found !== undefined };
    },
  };
}
