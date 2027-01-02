import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { lookupSymbol, scanFile, type Lang } from '../src/code.js';
import { FILE_OF, parseSymbolFixture, type SymbolCase } from './support/symbol-fixtures.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/symbols');
const fixtures = readdirSync(dir).filter((f) => f.endsWith('.yaml')).map((file) => ({ file, ...parseSymbolFixture(readFileSync(join(dir, file), 'utf8'), file) }));

/** What the scanner says about a case, in the shape of its expectations. */
function actual(language: Lang, c: SymbolCase) {
  const path = FILE_OF[language];
  const scan = scanFile(path, c.source)!;
  return {
    symbols: scan.symbols.map((s, i) => ({
      name: s.parent ? `${s.parent}#${s.name}` : s.name,
      kind: s.kind,
      lines: s.startLine === s.endLine ? `${s.startLine}` : `${s.startLine}-${s.endLine}`,
      ...(c.symbols[i]?.signature === undefined ? {} : { signature: s.signature }),
    })),
    reliable: scan.reliable,
    lookup: Object.fromEntries(Object.keys(c.lookup).map((name) => {
      const r = lookupSymbol(path, c.source, name);
      return [name, r.status === 'unresolvable' ? r.reason : r.status];
    })),
  };
}

const numbered = (source: string) => source.replace(/\n$/, '').split('\n').map((l, i) => `${String(i + 1).padStart(4)} | ${l}`).join('\n');

function check(language: Lang, c: SymbolCase): void {
  const got = actual(language, c);
  const want = { symbols: c.symbols, reliable: c.reliable, lookup: c.lookup };
  if (c.gap === undefined) expect(got, `scan of\n${numbered(c.source)}\n`).toEqual(want);
  else if (isDeepStrictEqual(got, want)) throw new Error(`The scanner now gives the expected result: remove "gap: ${c.gap}"`);
}

describe.each(fixtures)('$file', ({ language, cases }) => {
  // @tg: verifies:: [[tests/symbol-provider#Symbol fixtures#Fixture cases]] {since: "2027-01-02", level: unit}
  // @lat: [[tests/symbol-provider#Symbol fixtures#Fixture cases]]
  // @tg: verifies:: [[openspec:symbol-provider#Symbol discovery]]
  it.each(cases)('$name', (c) => check(language, c));
});

// @tg: verifies:: [[tests/symbol-provider#Symbol fixtures#Closed gap]] {since: "2027-01-02", level: unit}
// @lat: [[tests/symbol-provider#Symbol fixtures#Closed gap]]
it('fails a gap case whose expectations are met', () => {
  const c: SymbolCase = { name: 'x', source: 'const a = 1;\n', symbols: [{ name: 'a', kind: 'const', lines: '1' }], reliable: true, lookup: {}, gap: 'not yet' };
  expect(() => check('typescript', c)).toThrow('remove "gap: not yet"');
  expect(() => check('typescript', { ...c, symbols: [] })).not.toThrow();
});

// @tg: verifies:: [[tests/symbol-provider#Symbol fixtures#Malformed fixture]] {since: "2027-01-02", level: unit}
// @lat: [[tests/symbol-provider#Symbol fixtures#Malformed fixture]]
it.each([
  ['an unknown key', 'symbol: []', 'unknown key "symbol"'],
  ['a missing key', '', 'missing key "symbols"'],
  ['an unknown kind', 'symbols: [{ name: a, kind: klass, lines: 1 }]', 'unknown kind "klass"'],
  ['a reversed range', 'symbols: [{ name: a, kind: class, lines: 3-1 }]', 'got "3-1"'],
  ['an unknown lookup answer', 'symbols: []\n    lookup: { a: missing }', 'expected one of found, absent, uncertain'],
])('rejects a fixture with %s', (_, yaml, message) => {
  const text = `language: go\ncases:\n  - name: x\n    source: "x"\n    ${yaml}\n`;
  expect(() => parseSymbolFixture(text, 'x.yaml')).toThrow(message);
});
