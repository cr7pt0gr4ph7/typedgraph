---
type: Scenario
lat:
  require-code-mention: true
---
# Symbol Provider Tests

Test specifications for the regex symbol finders and gitignore handling in `packages/core/src/code`, one section per scenario of the symbol-provider spec. See [[cli#Own implementation]].

## Symbol discovery

What the built-in finders extract from a file.

### Class method

A TypeScript class yields the class and each method as `Class#method` with line ranges, alongside top-level functions, constants, types and interfaces, and braces inside strings, comments and regex literals do not confuse nesting.

### Nested template string

Declarations after a TypeScript or JavaScript template string are found whatever its interpolations hold: quotes, regexes, braces, comments, escaped characters or further template strings.

### Python function

Python top-level `def`, `class` and class methods are found, while a `def` inside a docstring or a nested function is not a symbol.

### Node ES-module sources

Files ending `.mts` and `.cts` are TypeScript and `.mjs` and `.cjs` are JavaScript, even though lat.md rejects them.

## Symbol fixtures

Each language has a YAML file in `packages/core/test/fixtures/symbols/` with sources and the symbols a scan of them must return. `packages/core/test/symbol-fixtures.test.ts` runs every case as a test.

```yaml
language: typescript
cases:
  - name: class with a method
    source: |
      export class App {
        listen() {
        }
      }
    symbols:
      - { name: App, kind: class, lines: 1-4 }
      - { name: App#listen, kind: method, lines: 2-3, signature: "listen() {" }
    lookup:
      listen: absent
```

- `symbols` is the complete list in scanner order, `[]` for none. `name` is the path used in links, `lines` is `4-6` or `8`, counted from the first line of `source`; `signature` is compared only when given.
- `reliable` says whether the scan may prove a symbol absent and is `true` when left out.
- `lookup` maps a path to the answer of `lookupSymbol`: `found`, `absent` or `uncertain`.
- `gap` gives the reason why the scanner does not return the expected result yet.

### Fixture cases

The kinds, paths, line ranges and order of all symbols of a source equal the fixture, and so do its reliability and lookups. A mismatch prints the source with line numbers.

### Closed gap

A case with `gap` states the right result, not today's, and passes while the scanner differs from it. Once the scanner returns that result, the case fails until `gap` is removed.

### Malformed fixture

Unknown or missing keys, unknown kinds or lookup answers and invalid line ranges are errors, so a typo never switches a check off.

## Honest lookup

Three distinct answers for a symbol lookup.

### Absent symbol

A symbol missing from a cleanly scanned file is `absent`, while a file whose strings or braces do not balance answers `unresolvable` instead, so a guess is never an error.

### Unsupported language

A file with no finder or no readable content is `unresolvable`, never `absent`.

## Source walker

Which files are enumerated.

### Ignored folder

Gitignore patterns (negation, anchoring, directory-only, `**`) decide what is skipped, evaluated by a pure matcher shared by the walker.

## Replaceable provider

A provider registered for a language replaces the built-in finder for it, which is the extension point for a tree-sitter backed provider later.

### Registered provider

After registering a provider for `typescript`, lookups use its symbols and ignore the built-in scan.

### One scan per text

Looking up several symbols of one file scans it once; a changed text or another provider is scanned again.
