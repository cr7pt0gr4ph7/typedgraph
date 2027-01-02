import { maskCode, type Lang } from './mask.js';
import { scanMdx } from './mdx-parts.js';

export type { Lang } from './mask.js';

export type SymbolKind = 'function' | 'class' | 'method' | 'const' | 'variable' | 'type' | 'interface' | 'enum' | 'struct' | 'trait' | 'module' | 'macro' | 'field' | 'constant' | 'section' | 'element';

export interface CodeSymbol {
  name: string;
  kind: SymbolKind;
  /** Enclosing class, struct, impl type or trait, or the path of the enclosing section in MDX; null for top-level symbols. */
  parent: string | null;
  /** 1-based, inclusive. */
  startLine: number;
  endLine: number;
  signature: string;
}

export interface ScanResult {
  symbols: CodeSymbol[];
  /** False when the file's strings, comments or braces did not balance, so absence proves nothing. */
  reliable: boolean;
}

export interface SymbolProvider {
  /** Scan one file's text. Must not throw on malformed input. */
  scan(text: string, lang: Lang): ScanResult;
}

const EXT_LANG: Record<string, Lang> = {
  '.ts': 'typescript', '.tsx': 'typescript', '.mts': 'typescript', '.cts': 'typescript',
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.py': 'python', '.go': 'go', '.rs': 'rust', '.c': 'c', '.h': 'c', '.mdx': 'mdx',
};

export function langOfFile(path: string): Lang | null {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const i = base.lastIndexOf('.');
  return i <= 0 ? null : (EXT_LANG[base.slice(i)] ?? null);
}

// ---- scanning helpers -----------------------------------------------------

interface Doc {
  lines: string[];
  /** Brace depth at the start of each line. */
  depth: number[];
  /** Offset of each line start in the masked text. */
  offsets: number[];
  masked: string;
  balanced: boolean;
}

function prepare(text: string, lang: Lang): { doc: Doc; maskedOk: boolean } {
  const m = maskCode(text, lang);
  const lines = m.text.split('\n');
  const depth: number[] = [];
  const offsets: number[] = [];
  let d = 0;
  let off = 0;
  for (const l of lines) {
    depth.push(Math.max(d, 0));
    offsets.push(off);
    for (let i = 0; i < l.length; i++) {
      const c = l.charCodeAt(i);
      if (c === 123 /* { */) d++;
      else if (c === 125 /* } */) d--;
    }
    off += l.length + 1;
  }
  return { doc: { lines, depth, offsets, masked: m.text, balanced: d === 0 }, maskedOk: m.ok };
}

function lineOf(doc: Doc, offset: number): number {
  let lo = 0;
  let hi = doc.offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (doc.offsets[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** 0-based index of the line where the declaration starting on `line` ends: its matching `}` or terminating `;`. */
function declEnd(doc: Doc, line: number): number {
  const s = doc.masked;
  let parens = 0;
  for (let i = doc.offsets[line]!; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') parens++;
    else if (c === ')' || c === ']') parens--;
    else if (c === ';' && parens <= 0) return lineOf(doc, i);
    else if (c === '{' && parens <= 0) {
      let d = 0;
      for (let j = i; j < s.length; j++) {
        if (s[j] === '{') d++;
        else if (s[j] === '}' && --d === 0) return lineOf(doc, j);
      }
      return doc.lines.length - 1;
    }
  }
  return line;
}

/**
 * Like `declEnd`, for languages where a line break can end a statement: the line of the `;` outside all brackets, or the
 * last line before a break after which the statement does not go on. `goesOn` gets the last character before the break,
 * the text of the line up to it, and the next line that is not blank.
 */
function statementEnd(doc: Doc, line: number, goesOn: (last: string, before: string, next: string) => boolean): number {
  const s = doc.masked;
  let depth = 0;
  let raw = false;
  let at = line;
  /** Offset and line of the last character that is not blank. */
  let last = doc.offsets[line]!;
  let lastLine = line;
  for (let i = last; i < s.length; i++) {
    const c = s[i]!;
    if (c === '\n') {
      at++;
      if (raw || depth > 0) continue;
      let next = at;
      while (next < doc.lines.length && doc.lines[next]!.trim() === '') next++;
      if (next === doc.lines.length) return lastLine;
      if (doc.lines[next]!.trim() === ';') return next;
      if (!goesOn(s[last]!, s.slice(doc.offsets[lastLine]!, last + 1), doc.lines[next]!.trim())) return lastLine;
      at = next;
      i = doc.offsets[next]! - 1;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') continue;
    if (c === '`') raw = !raw;
    else if (!raw) {
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') {
        // The bracket closes what the statement is in, such as a class body.
        if (--depth < 0) return lastLine;
      } else if (c === ';' && depth === 0) return at;
    }
    last = i;
    lastLine = at;
  }
  return depth > 0 || raw ? doc.lines.length - 1 : lastLine;
}

function sig(src: string[], line: number): string {
  return (src[line] ?? '').trim().slice(0, 160);
}

type Push = (name: string, kind: SymbolKind, parent: string | null, line: number, end?: number) => void;

function collector(src: string[], doc: Doc): { symbols: CodeSymbol[]; push: Push; partial: (line: number, end: number) => boolean } {
  const symbols: CodeSymbol[] = [];
  let partialSeen = false;
  const push: Push = (name, kind, parent, line, end) => {
    symbols.push({ name, kind, parent, startLine: line + 1, endLine: (end ?? declEnd(doc, line)) + 1, signature: sig(src, line) });
  };
  /** A body written on its own declaration line is not scanned for members, so absence in such a file proves nothing. */
  const partial = (line: number, end: number): boolean => {
    if (end === line && /\{[^}]*\S[^}]*\}/.test(doc.lines[line]!)) partialSeen = true;
    return partialSeen;
  };
  return { symbols, push, partial };
}

// ---- TypeScript / JavaScript ---------------------------------------------

const NOT_METHOD = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'with', 'new', 'else', 'do', 'try', 'typeof', 'await', 'yield', 'super', 'throw']);
const TS_FN = /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/;
const TS_CLASS = /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/;
const TS_VAR = /^\s*(?:export\s+)?(?:declare\s+)?(const|let|var)\s+([A-Za-z_$][\w$]*)/;
const TS_TYPE = /^\s*(?:export\s+)?(?:declare\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:<|=)/;
const TS_IFACE = /^\s*(?:export\s+)?(?:declare\s+)?interface\s+([A-Za-z_$][\w$]*)/;
const TS_ENUM = /^\s*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/;
const TS_METHOD = /^\s*(?:(?:public|private|protected|static|readonly|override|abstract|async|declare|get|set|accessor)\s+)*\*?\s*([A-Za-z_$#][\w$]*)\s*(?:<[^()]*>)?\s*\(/;
const TS_PROP_FN = /^\s*(?:(?:public|private|protected|static|readonly|override|declare|accessor)\s+)*([A-Za-z_$#][\w$]*)\s*(?::[^=]*)?=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*(?::[^=]*)?=>|^\s*(?:(?:public|private|protected|static|readonly)\s+)*([A-Za-z_$#][\w$]*)\s*=\s*(?:async\s+)?function\b/;

const TS_PATTERN = /^\s*(?:export\s+)?(const|let|var)\s*(?=[{[])/;

/** An operator or keyword that needs an operand after it. A `/` may close a regex, a `>` a type argument and a `!` a type assertion. */
const TS_OPEN_END = /(?:=>|[=,.?:&|^%*<~]|(?:^|[^+])\+|(?:^|[^-])-|(?:^|[^\w$.])(?:extends|keyof|typeof|instanceof|in|of|is|as|satisfies|infer|new|await))$/;
const TS_VALUE_GOES_ON = /^(?:[.?:=&|^%*/<>,([`]|!=|\+(?!\+)|-(?!-)|(?:in|instanceof|as|satisfies|extends)\b(?!\s*[:=(]))/;
const TS_HEAD_GOES_ON = /^(?:[>,|&=:]|(?:extends|implements)\b)/;

/** The end of a variable, type or property, whose value may go on after a line break. */
const valueEnd = (doc: Doc, line: number) => statementEnd(doc, line, (_, before, next) => TS_OPEN_END.test(before) || TS_VALUE_GOES_ON.test(next));
/** The end of a function, method, class or interface, whose body may be missing or start on a line of its own. */
const bodyEnd = (doc: Doc, line: number) =>
  statementEnd(doc, line, (last, before, next) => TS_HEAD_GOES_ON.test(next) || (last !== '}' && (next.startsWith('{') || TS_OPEN_END.test(before))));

/** The parts of `s` between the commas outside all brackets. */
function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) {
      parts.push(s.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(s.slice(from));
  return parts;
}

/** Offset of the first of `chars` outside all brackets, or -1. */
function indexTopLevel(s: string, chars: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (depth === 0 && chars.includes(c)) return i;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
  }
  return -1;
}

/** The names a destructuring pattern binds; `pattern` starts at its opening bracket and may go on after the closing one. */
function patternNames(pattern: string): string[] {
  let depth = 0;
  let end = 0;
  for (; end < pattern.length; end++) {
    if ('([{'.includes(pattern[end]!)) depth++;
    else if (')]}'.includes(pattern[end]!) && --depth === 0) break;
  }
  return splitTopLevel(pattern.slice(1, end)).flatMap((part) => {
    const value = indexTopLevel(part, '=');
    let target = value === -1 ? part : part.slice(0, value);
    if (pattern[0] === '{') target = target.slice(indexTopLevel(target, ':') + 1);
    target = target.trim().replace(/^\.\.\.\s*/, '');
    if (/^[{[]/.test(target)) return patternNames(target);
    return /^[A-Za-z_$][\w$]*$/.test(target) ? [target] : [];
  });
}

function scanScript(text: string, lang: Lang): ScanResult {
  const { doc, maskedOk } = prepare(text, lang);
  const src = text.split('\n');
  const { symbols, push, partial } = collector(src, doc);
  let sawPartial = false;
  for (let i = 0; i < doc.lines.length; i++) {
    if (doc.depth[i] !== 0) continue;
    // Masked comments are long runs of blanks, on which these patterns backtrack quadratically.
    const l = doc.lines[i]!.trimEnd();
    if (!l) continue;
    let m: RegExpExecArray | null;
    if ((m = TS_FN.exec(l))) push(m[1]!, 'function', null, i, bodyEnd(doc, i));
    else if ((m = TS_CLASS.exec(l))) {
      const end = bodyEnd(doc, i);
      push(m[1]!, 'class', null, i, end);
      sawPartial = partial(i, end) || sawPartial;
      for (let j = i + 1; j <= end; j++) {
        if (doc.depth[j] !== doc.depth[i]! + 1) continue;
        const ml = doc.lines[j]!.trimEnd();
        if (!ml) continue;
        const mm = TS_METHOD.exec(ml);
        if (mm && !NOT_METHOD.has(mm[1]!)) push(mm[1]!, 'method', m[1]!, j, bodyEnd(doc, j));
        else {
          const pf = TS_PROP_FN.exec(ml);
          if (pf) push((pf[1] ?? pf[2])!, 'method', m[1]!, j, valueEnd(doc, j));
        }
      }
    } else if ((m = TS_ENUM.exec(l))) push(m[1]!, 'enum', null, i); // before TS_VAR, for `const enum`
    else if ((m = TS_VAR.exec(l))) push(m[2]!, m[1] === 'var' ? 'variable' : 'const', null, i, valueEnd(doc, i));
    else if ((m = TS_PATTERN.exec(l))) {
      const end = valueEnd(doc, i);
      const pattern = doc.masked.slice(doc.offsets[i]! + m[0].length, doc.offsets[end]! + doc.lines[end]!.length);
      for (const name of patternNames(pattern)) push(name, m[1] === 'var' ? 'variable' : 'const', null, i, end);
    } else if ((m = TS_IFACE.exec(l))) push(m[1]!, 'interface', null, i, bodyEnd(doc, i));
    else if ((m = TS_TYPE.exec(l))) push(m[1]!, 'type', null, i, valueEnd(doc, i));
  }
  return { symbols, reliable: maskedOk && doc.balanced && !sawPartial };
}

// ---- Python ---------------------------------------------------------------

/** `a = 1`, `a: int = 1` and `a, *b = c`, the names also in brackets. */
const PY_ASSIGN = /^(?:[([]\s*)?(\*?[A-Za-z_]\w*(?:\s*,\s*\*?[A-Za-z_]\w*)*)\s*,?\s*[)\]]?\s*(?::[^=]+)?=(?!=)/;

function scanPython(text: string): ScanResult {
  const m = maskCode(text, 'python');
  const lines = m.text.split('\n');
  const src = text.split('\n');
  const symbols: CodeSymbol[] = [];
  /** Open brackets and triple quotes at the start of each line; inside them a line goes on with the statement whatever its indentation. */
  const open: number[] = [];
  let brackets = 0;
  let quoted = 0;
  for (const l of lines) {
    open.push(brackets + quoted);
    for (const [c] of l.matchAll(/"""|'''|[()[\]{}]/g)) {
      if (c.length === 3) quoted = 1 - quoted;
      else if (c === '(' || c === '[' || c === '{') brackets++;
      else if (brackets > 0) brackets--;
    }
  }
  const indentOf = (l: string) => l.length - l.trimStart().length;
  const endOf = (from: number, indent: number): number => {
    let end = from;
    for (let j = from + 1; j < lines.length; j++) {
      if (lines[j]!.trim() === '') continue;
      if (open[j] === 0 && indentOf(lines[j]!) <= indent) break;
      end = j;
    }
    return end;
  };
  const valueEndOf = (from: number): number => {
    let end = from;
    while (end + 1 < lines.length && open[end + 1]! > 0) end++;
    return end;
  };
  const add = (name: string, kind: SymbolKind, parent: string | null, i: number, end: number) =>
    symbols.push({ name, kind, parent, startLine: i + 1, endLine: end + 1, signature: sig(src, i) });
  for (let i = 0; i < lines.length; i++) {
    if (open[i]! > 0) continue;
    const l = lines[i]!;
    let mm: RegExpExecArray | null;
    if ((mm = /^(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(l))) add(mm[1]!, 'function', null, i, endOf(i, 0));
    else if ((mm = /^class\s+([A-Za-z_]\w*)/.exec(l))) {
      const end = endOf(i, 0);
      add(mm[1]!, 'class', null, i, end);
      let bodyIndent = -1;
      for (let j = i + 1; j <= end; j++) {
        if (lines[j]!.trim() === '' || open[j]! > 0) continue;
        if (bodyIndent === -1) bodyIndent = indentOf(lines[j]!);
        if (indentOf(lines[j]!) !== bodyIndent) continue;
        const d = /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(lines[j]!);
        if (d) add(d[1]!, 'method', mm[1]!, j, endOf(j, bodyIndent));
      }
    } else if ((mm = PY_ASSIGN.exec(l))) {
      for (const name of mm[1]!.match(/\w+/g)!) add(name, 'variable', null, i, valueEndOf(i));
    }
  }
  return { symbols, reliable: m.ok && brackets === 0 };
}

// ---- Go -------------------------------------------------------------------

/** The kind of a type from its name and what follows, such as `Stack[T any] struct {`; `[4]struct {` is an array. */
function goTypeKind(spec: string): SymbolKind {
  return (/^\w+\s*(?:\[\w+(?:\s*,\s*\w+)*\s+(?:[^[\]]|\[[^\]]*\])+\])?\s*(struct|interface)\b/.exec(spec)?.[1] as 'struct' | 'interface' | undefined) ?? 'type';
}
/** Go ends a statement at a line break unless an operator, a comma or a dot comes before it. */
const goEnd = (doc: Doc, line: number) => statementEnd(doc, line, (_, before) => /(?:[*/%&|^<>=!,.:]|(?:^|[^+])\+|(?:^|[^-])-)$/.test(before));

function scanGo(text: string): ScanResult {
  const { doc, maskedOk } = prepare(text, 'go');
  const src = text.split('\n');
  const { symbols, push } = collector(src, doc);
  let group: 'const' | 'var' | 'type' | null = null;
  for (let i = 0; i < doc.lines.length; i++) {
    const l = doc.lines[i]!;
    if (doc.depth[i] !== 0) continue;
    let m: RegExpExecArray | null;
    if (group) {
      if (/^\s*\)/.test(l)) {
        group = null;
        continue;
      }
      const entry = l.trim();
      if ((m = /^([A-Za-z_]\w*)/.exec(entry))) {
        const end = goEnd(doc, i);
        push(m[1]!, group === 'type' ? goTypeKind(entry) : 'const', null, i, end);
        i = end;
      }
      continue;
    }
    if ((m = /^func\s*\(\s*(?:[A-Za-z_]\w*\s+)?\*?\s*([A-Za-z_]\w*)(?:\[[^\]]*\])?\s*\)\s*([A-Za-z_]\w*)/.exec(l))) push(m[2]!, 'method', m[1]!, i, goEnd(doc, i));
    else if ((m = /^func\s+([A-Za-z_]\w*)/.exec(l))) push(m[1]!, 'function', null, i, goEnd(doc, i));
    else if ((m = /^type\s+([A-Za-z_]\w*)/.exec(l))) push(m[1]!, goTypeKind(l.replace(/^type\s+/, '')), null, i, goEnd(doc, i));
    else if (/^(const|var|type)\s*\(\s*$/.test(l)) group = /^(\w+)/.exec(l)![1] as 'const' | 'var' | 'type';
    else if ((m = /^(const|var)\s+([A-Za-z_]\w*)/.exec(l))) push(m[2]!, 'const', null, i, goEnd(doc, i));
  }
  return { symbols, reliable: maskedOk && doc.balanced };
}

// ---- Rust -----------------------------------------------------------------

const VIS = '(?:pub(?:\\([^)]*\\))?\\s+)?';
const RS_FN = new RegExp(`^\\s*${VIS}(?:default\\s+)?(?:const\\s+)?(?:async\\s+)?(?:unsafe\\s+)?(?:extern\\s+(?:"[^"]*"\\s+)?)?fn\\s+([A-Za-z_]\\w*)`);
const RS_ITEM = new RegExp(`^\\s*${VIS}(struct|enum|trait|type|mod|union|static|const)\\s+(?:mut\\s+)?([A-Za-z_]\\w*)`);
const RS_IMPL = /^\s*(?:unsafe\s+)?impl\b(?:\s*<[^{]*?>)?\s+(?:[^{]*?\bfor\s+)?([A-Za-z_][\w:]*)/;
const RS_KIND: Record<string, SymbolKind> = { struct: 'struct', enum: 'enum', trait: 'trait', type: 'type', mod: 'module', union: 'struct', static: 'const', const: 'const' };

function scanRust(text: string): ScanResult {
  const { doc, maskedOk } = prepare(text, 'rust');
  const src = text.split('\n');
  const { symbols, push, partial } = collector(src, doc);
  let sawPartial = false;
  for (let i = 0; i < doc.lines.length; i++) {
    if (doc.depth[i] !== 0) continue;
    const l = doc.lines[i]!;
    let m: RegExpExecArray | null;
    if ((m = RS_FN.exec(l))) push(m[1]!, 'function', null, i);
    else if ((m = RS_IMPL.exec(l))) {
      const parent = m[1]!.split('::').pop()!;
      const end = declEnd(doc, i);
      sawPartial = partial(i, end) || sawPartial;
      for (let j = i + 1; j <= end; j++) {
        if (doc.depth[j] !== 1) continue;
        const f = RS_FN.exec(doc.lines[j]!);
        if (f) push(f[1]!, 'method', parent, j);
      }
    } else if ((m = /^\s*macro_rules\s*!\s*([A-Za-z_]\w*)/.exec(l))) push(m[1]!, 'macro', null, i);
    else if ((m = RS_ITEM.exec(l))) {
      const kind = RS_KIND[m[1]!]!;
      const end = declEnd(doc, i);
      push(m[2]!, kind, null, i, end);
      if (m[1] === 'trait' || m[1] === 'enum' || m[1] === 'struct') sawPartial = partial(i, end) || sawPartial;
      if (m[1] === 'trait') {
        for (let j = i + 1; j <= end; j++) {
          if (doc.depth[j] !== 1) continue;
          const f = RS_FN.exec(doc.lines[j]!);
          if (f) push(f[1]!, 'method', m[2]!, j);
        }
      }
    }
  }
  return { symbols, reliable: maskedOk && doc.balanced && !sawPartial };
}

// ---- C --------------------------------------------------------------------

/** A type before `(` starts a function pointer, such as `static int (*handler)(void)`. */
const C_NOT_FN = new Set(['if', 'for', 'while', 'switch', 'return', 'sizeof', 'else', 'do', 'defined', 'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned']);
const C_FN = /^\s*[A-Za-z_][\w\s*]*?[\s*]([A-Za-z_]\w*)\s*\(/;
/** What is no variable: declarations without a definition, as for prototypes, and the C++ found in headers. */
const C_NOT_VAR = /\b(?:extern|typedef)\b|^(?:return|goto|using|namespace|class|template|typename|friend)\b|^(?:(?:static|const|volatile)\s+)*(?:struct|union|enum)\s+\w+$/;
const C_MAX_HEAD = 4000;

/** The names of the variables in the declaration starting on `line`, or none when it is something else. */
function cVariables(doc: Doc, line: number): string[] {
  const from = doc.offsets[line]!;
  const s = doc.masked.slice(from, from + C_MAX_HEAD);
  const stop = indexTopLevel(s, '=;,{');
  if (stop === -1 || s[stop] === '{') return [];
  const clean = (text: string) => text.replace(/__attribute__\s*\(\(.*?\)\)/gs, ' ').replace(/\s+/g, ' ').trim();
  const head = clean(s.slice(0, stop));
  if (C_NOT_VAR.test(head)) return [];
  const first = /^[A-Za-z_][\w *]*[ *]([A-Za-z_]\w*) ?(?:\[[^\]]*\] ?)*$/.exec(head) ?? /^[A-Za-z_][\w *]*\( ?\*[ *]*([A-Za-z_]\w*) ?(?:\[[^\]]*\] ?)*\) ?\(/.exec(head);
  if (!first || C_NOT_FN.has(first[1]!)) return [];
  const rest = doc.masked.slice(from + stop);
  const end = indexTopLevel(rest, ';');
  const others = splitTopLevel(rest.slice(0, Math.max(end, 0))).slice(1).map((part) => /^[ *]*([A-Za-z_]\w*) ?(?:\[|=|$)/.exec(clean(part))?.[1]);
  return [first[1]!, ...others.filter((name) => name !== undefined)];
}

/** The line where the brackets opened on `line` close, so that parameters on lines of their own are not read as declarations. */
function parensEnd(doc: Doc, line: number): number {
  let parens = 0;
  for (let j = line; j < doc.lines.length; j++) {
    for (const c of doc.lines[j]!) {
      if (c === '(') parens++;
      else if (c === ')') parens--;
      else if (c === ';' || c === '{') return j;
    }
    if (parens <= 0) return j;
  }
  return line;
}

function scanC(text: string): ScanResult {
  const { doc, maskedOk } = prepare(text, 'c');
  const src = text.split('\n');
  const { symbols, push, partial } = collector(src, doc);
  let sawPartial = false;
  for (let i = 0; i < doc.lines.length; i++) {
    const l = doc.lines[i]!;
    let m: RegExpExecArray | null;
    if (doc.depth[i] === 0) {
      if ((m = /^\s*#\s*define\s+([A-Za-z_]\w*)/.exec(l))) {
        let end = i;
        while (end + 1 < doc.lines.length && /\\\s*$/.test(doc.lines[end]!)) end++;
        push(m[1]!, 'macro', null, i, end);
        i = end;
        continue;
      }
      if (/^\s*(?:#|$)/.test(l)) continue;
      if ((m = /^\s*(?:typedef\s+)?(struct|union|enum)\s+([A-Za-z_]\w*)\s*(?:\{|$)/.exec(l))) {
        const end = declEnd(doc, i);
        const isEnum = m[1] === 'enum';
        push(m[2]!, isEnum ? 'enum' : 'struct', null, i, end);
        sawPartial = partial(i, end) || sawPartial;
        for (let j = i + 1; j <= end; j++) {
          if (doc.depth[j] !== 1) continue;
          const member = isEnum ? /^\s*([A-Za-z_]\w*)\s*(?:=|,|$)/.exec(doc.lines[j]!) : /([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(?::\s*\d+\s*)?;/.exec(doc.lines[j]!);
          if (!member) continue;
          if (isEnum) push(member[1]!, 'constant', null, j, j);
          push(member[1]!, isEnum ? 'constant' : 'field', m[2]!, j, j);
        }
        continue;
      }
      if ((m = /^\s*typedef\b.*?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*;/.exec(l))) {
        push(m[1]!, 'type', null, i, i);
        continue;
      }
      if (/^\s*typedef\b/.test(l) && /\{\s*$/.test(l)) {
        const end = declEnd(doc, i);
        const close = /^\s*\}\s*([A-Za-z_]\w*)\s*;/.exec(doc.lines[end] ?? '');
        if (close) push(close[1]!, 'type', null, i, end);
        continue;
      }
      if (/^\s*typedef\b/.test(l)) {
        i = parensEnd(doc, i);
        continue;
      }
      if ((m = C_FN.exec(l)) && !C_NOT_FN.has(m[1]!)) {
        const end = declEnd(doc, i);
        const from = doc.offsets[i]!;
        const body = doc.masked.slice(from, doc.offsets[end]! + doc.lines[end]!.length);
        const stop = indexTopLevel(body, ';{=');
        // After a macro call without a semicolon, the brace belongs to a later declaration.
        if (body[stop] === '{' && /#|\b(?:struct|union|enum|typedef)\b/.test(body.slice(body.lastIndexOf(')', stop), stop))) i = parensEnd(doc, i);
        else {
          if (body[stop] === '{') push(m[1]!, 'function', null, i, end);
          if (stop !== -1) i = end;
        }
        continue;
      }
      const variables = cVariables(doc, i);
      const end = variables.length ? statementEnd(doc, i, () => true) : parensEnd(doc, i);
      for (const name of variables) push(name, 'variable', null, i, end);
      i = end;
    }
  }
  return { symbols, reliable: maskedOk && doc.balanced && !sawPartial };
}

// ---- registry -------------------------------------------------------------

/** The built-in regex provider; fast and dependency-free, with the accuracy limits noted in the design. */
// @tg: implements:: [[openspec:symbol-provider#Symbol discovery]]
export const builtinProvider: SymbolProvider = {
  scan(text, lang) {
    try {
      switch (lang) {
        case 'typescript':
        case 'javascript':
          return scanScript(text, lang);
        case 'python':
          return scanPython(text);
        case 'go':
          return scanGo(text);
        case 'rust':
          return scanRust(text);
        case 'c':
          return scanC(text);
        case 'mdx':
          return scanMdx(text, (script) => providerFor('typescript').scan(script, 'typescript'));
      }
    } catch {
      return { symbols: [], reliable: false };
    }
  },
};

const providers = new Map<Lang, SymbolProvider>();

/** Replace the provider for one language, e.g. with a tree-sitter backed one. */
// @tg: implements:: [[openspec:symbol-provider#Replaceable provider]]
export function registerProvider(lang: Lang, provider: SymbolProvider): void {
  providers.set(lang, provider);
}

export function resetProviders(): void {
  providers.clear();
}

// @tg: implements:: [[openspec:symbol-provider#Replaceable provider]]
export function providerFor(lang: Lang): SymbolProvider {
  return providers.get(lang) ?? builtinProvider;
}

export type LookupResult =
  | { status: 'found'; symbol: CodeSymbol }
  | { status: 'absent' }
  | { status: 'unresolvable'; reason: 'unsupported-language' | 'unreadable' | 'uncertain' };

/**
 * The latest scan of each file, so that many links into one file scan it once. An entry counts only for the same text
 * and provider; the oldest entries go when the texts held grow past the budget.
 */
const scans = new Map<string, { text: string; provider: SymbolProvider; result: ScanResult }>();
const MAX_SCANNED_CHARS = 16_000_000;
let scannedChars = 0;

function forget(path: string): void {
  const old = scans.get(path);
  if (!old) return;
  scannedChars -= old.text.length;
  scans.delete(path);
}

/** Scan a file's text with the registered provider for its language; null text means the file could not be read. */
// @tg: implements:: [[openspec:symbol-provider#Honest lookup]]
// @tg: implements:: [[openspec:symbol-provider#Symbol discovery]]
export function scanFile(path: string, text: string | null): ScanResult | null {
  const lang = langOfFile(path);
  if (!lang || text === null) return null;
  const provider = providerFor(lang);
  const known = scans.get(path);
  if (known && known.text === text && known.provider === provider) return known.result;
  const result = provider.scan(text, lang);
  forget(path);
  scans.set(path, { text, provider, result });
  scannedChars += text.length;
  for (const oldest of scans.keys()) {
    if (scannedChars <= MAX_SCANNED_CHARS) break;
    forget(oldest);
  }
  return result;
}

/**
 * Look a symbol path up in a file: `name` for a top-level symbol, `Parent#name` for a member, with more levels in MDX.
 * Absence is only reported for a file that scanned cleanly; otherwise the answer is `unresolvable`.
 */
// @tg: implements:: [[openspec:symbol-provider#Honest lookup]]
export function lookupSymbol(path: string, text: string | null, symbolPath: string): LookupResult {
  if (!langOfFile(path)) return { status: 'unresolvable', reason: 'unsupported-language' };
  const scan = scanFile(path, text);
  if (!scan) return { status: 'unresolvable', reason: 'unreadable' };
  const hit = scan.symbols.find((s) => (s.parent ? `${s.parent}#${s.name}` : s.name) === symbolPath);
  if (hit) return { status: 'found', symbol: hit };
  return scan.reliable ? { status: 'absent' } : { status: 'unresolvable', reason: 'uncertain' };
}
