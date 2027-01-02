import { parse } from 'yaml';
import type { Lang, SymbolKind } from '../../src/code.js';

/** One expected symbol, written as in the fixture: `name` is the link path, such as `App#listen`. */
export interface ExpectedSymbol {
  name: string;
  kind: SymbolKind;
  /** `4-6`, or `8` for a single line. */
  lines: string;
  signature?: string;
}

export const LOOKUPS = ['found', 'absent', 'uncertain'] as const;

export interface SymbolCase {
  name: string;
  source: string;
  symbols: ExpectedSymbol[];
  reliable: boolean;
  lookup: Record<string, (typeof LOOKUPS)[number]>;
  /** Why the scanner does not give the expected result yet; such a case must fail. */
  gap?: string;
}

export interface SymbolFixture {
  language: Lang;
  cases: SymbolCase[];
}

/** A file name of each language, since lookups take the language from the extension. */
export const FILE_OF: Record<Lang, string> = { typescript: 'a.ts', javascript: 'a.js', python: 'a.py', go: 'a.go', rust: 'a.rs', c: 'a.c', mdx: 'a.mdx' };

// A record, so that the compiler reports a kind missing here.
const KINDS: Record<SymbolKind, true> = {
  function: true, class: true, method: true, const: true, variable: true, type: true, interface: true, enum: true, struct: true,
  trait: true, module: true, macro: true, field: true, constant: true, section: true, element: true,
};

type Fields = Record<string, unknown>;

/** Read a fixture file. Throws on anything the format does not know, so that a typo cannot switch a check off. */
export function parseSymbolFixture(text: string, file: string): SymbolFixture {
  const fail = (where: string, problem: string): never => {
    throw new Error(`${file}: ${where}: ${problem}`);
  };
  const fields = (value: unknown, where: string, required: string[], optional: string[] = []): Fields => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail(where, 'expected a mapping');
    for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) fail(where, `unknown key "${key}"`);
    for (const key of required) if (!(key in value)) fail(where, `missing key "${key}"`);
    return value as Fields;
  };
  const string = (value: unknown, where: string): string => (typeof value === 'string' && value !== '' ? value : fail(where, 'expected a text'));
  const list = (value: unknown, where: string): unknown[] => (Array.isArray(value) ? value : fail(where, 'expected a list'));

  const symbol = (value: unknown, where: string): ExpectedSymbol => {
    const f = fields(value, where, ['name', 'kind', 'lines'], ['signature']);
    const kind = string(f.kind, `${where}.kind`);
    if (!Object.hasOwn(KINDS, kind)) fail(`${where}.kind`, `unknown kind "${kind}"`);
    const lines = String(f.lines);
    const range = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(lines);
    if (!range || (range[2] && Number(range[2]) <= Number(range[1]))) fail(`${where}.lines`, `expected "4-6" or "8", got "${lines}"`);
    return {
      name: string(f.name, `${where}.name`),
      kind: kind as SymbolKind,
      lines,
      ...('signature' in f ? { signature: string(f.signature, `${where}.signature`) } : {}),
    };
  };

  const seen = new Set<string>();
  const symbolCase = (value: unknown, index: number): SymbolCase => {
    const f = fields(value, `cases[${index}]`, ['name', 'source', 'symbols'], ['reliable', 'lookup', 'gap']);
    const name = string(f.name, `cases[${index}].name`);
    if (seen.has(name)) fail(`cases[${index}]`, `a second case is named "${name}"`);
    seen.add(name);
    const where = `"${name}"`;
    const reliable = f.reliable ?? true;
    if (typeof reliable !== 'boolean') return fail(`${where}.reliable`, 'expected true or false');
    const lookup = 'lookup' in f ? f.lookup : {};
    if (typeof lookup !== 'object' || lookup === null || Array.isArray(lookup)) return fail(`${where}.lookup`, 'expected a mapping');
    for (const [path, answer] of Object.entries(lookup)) {
      if (!(LOOKUPS as readonly unknown[]).includes(answer)) fail(`${where}.lookup.${path}`, `expected one of ${LOOKUPS.join(', ')}`);
    }
    return {
      name,
      source: string(f.source, `${where}.source`),
      symbols: list(f.symbols, `${where}.symbols`).map((s, i) => symbol(s, `${where}.symbols[${i}]`)),
      reliable,
      lookup: lookup as SymbolCase['lookup'],
      ...('gap' in f ? { gap: string(f.gap, `${where}.gap`) } : {}),
    };
  };

  const top = fields(parse(text), 'top level', ['language', 'cases']);
  const language = string(top.language, 'language');
  if (!Object.hasOwn(FILE_OF, language)) fail('language', `unknown language "${language}"`);
  const cases = list(top.cases, 'cases').map(symbolCase);
  if (cases.length === 0) fail('cases', 'expected at least one case');
  return { language: language as Lang, cases };
}
