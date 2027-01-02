## Why

A test has no node. An edge above `it('rejects expired tokens', …)` starts at the test file and keeps the test's name as text in the edge property `test`. So no link or edge can end at a test, a property comment above a test lands on the whole file, a `@lat:` link forgets its test, and nothing records which suite a test is in.

## What Changes

- **Tests are nodes.** Every test and suite is a `CodeSymbol` with the additional label `TestCase` or `TestSuite`, in TypeScript, JavaScript, Python, Go, Rust and C.
- **Nesting.** `contains` edges lead from file to suite to test to subtest.
- **Links.** `[[test/auth.test.ts#login#rejects expired tokens]]` names a test, in the form of `file#Class#method`.
- **Comments above a test belong to the test**, also above decorators, attributes and long parameter tables.
- **What a test is like** is on its node: framework, parametrized, number of cases, skipped or expected to fail, property or fuzz test, tags.
- **Nested declarations.** Classes in Python classes and items in Rust modules, where most Rust unit tests are, become symbols.
- **BREAKING: edges above a test start at the test.** `(:CodeFile)-[:verifies]->()` no longer matches them, and the edge property `test` is gone; use `(t:TestCase)-[:verifies]->()` and `t.name`. The `test` field of the JSON output of `tg trace` and `tg impact` stays.

Out of scope: hooks, fixtures, benchmarks, doctests, Cucumber steps, results of test runs, and a node for each row of a parametrized test.

## Capabilities

### New Capabilities

- `test-nodes`: which declarations are tests and suites, their labels, names, nesting and properties.

### Modified Capabilities

- `tg-annotations`: a comment above a test belongs to the test; decorators and attributes do not separate a comment from its declaration.
- `symbol-provider`: nested Python classes and items in Rust modules.
- `code-layer`: `contains` edges at every level.
- `tg-impact`: a changed suite stands for its tests.

## Impact

- Modifies [[openspec:tg-annotations#Edge source]], [[openspec:tg-annotations#Properties of code]], [[openspec:symbol-provider#Symbol discovery]], [[openspec:code-layer#Contains edges]] and [[openspec:tg-impact#Changed symbols from a diff]].
- lat.md sections: `cli#Annotations`, `cli#Code layer`, `cli#Symbols`, `section-properties#Same owner as an edge`, `code-ontology`, `tests/tg-annotations`, `tests/property-comments`, and a new `tests/test-nodes`.
- `packages/core`: a test finder beside the symbol finders, annotations, code layer, trace, property check, built-in types and styles. `packages/cli`: trace, impact, context and ontology output, skills and the ontology template. `packages/explorer`: what counts as a test. `packages/plugin`, `packages/vscode` and `packages/graph-ui`: labels and styles.
- `Types/code-types.md` and its template declare `TestCase` and `TestSuite`.
