## Context

Research into some 30 test frameworks across the six languages `tg` scans, and into the models shared by test tools, shaped this design; the reports are on the branch `claude/context/test-frameworks`. Two facts bound it:

- **Constraint: only source text.** `tg` runs no code and resolves no types, so only what a declaration says in the file, or the file's path, can be on a node. It binds decisions 3, 4, 6 and 7.
- **Constraint: installed ontologies.** A project keeps its own copy of `Types/code-types.md`, where `verifies` starts at `CodeSymbol` or `CodeFile`. It binds decision 1.

## Model

```
(:CodeFile {path: 'test/auth.test.ts'})
  -[:contains]-> (:CodeSymbol:TestSuite {name: 'login', kind: 'function'})
    -[:contains]-> (:CodeSymbol:TestCase {name: 'rejects expired tokens', kind: 'function', framework: 'vitest'})
      -[:verifies {level: 'unit'}]-> (:Scenario)
```

| Language | `TestSuite` | `TestCase` |
|---|---|---|
| JS/TS | `describe`, `suite`, `context` | `it`, `test`, `specify`, `Deno.test`, `t.test`, `t.step` |
| Python | `Test*` classes and `unittest` classes, also nested | `test*` functions and methods, pytest-bdd `@scenario` |
| Go | testify suites, Ginkgo `Describe`, `Context`, `When` | `TestXxx`, `FuzzXxx`, `t.Run("name", …)`, Ginkgo `It`, `Specify`, `DescribeTable` |
| Rust | modules that contain a test | functions with `#[test]`, `#[…::test]`, `#[rstest]`, `#[test_case]`, `#[quickcheck]`; functions in `proptest!` and `quickcheck!` |
| C | the suite, group or fixture named in the macro | Criterion `Test`, `ParameterizedTest`, `Theory`; Check `START_TEST`; cgreen `Ensure`; Unity `test_*` and `TEST`; kselftest `TEST`, `TEST_F`; functions registered with CMocka or KUnit |

A call (`it(…)`, `t.Run(…)`) or a C macro has kind `function`. A declaration that is a symbol today keeps its kind: a Python test class stays `class`, its tests `method`, a Rust test module `module`.

| Property | Value | Set when |
|---|---|---|
| `framework` | `vitest`, `jest`, `node:test`, `pytest`, `unittest`, `go`, `rust`, `criterion`, … | an import, include or the syntax tells |
| `parametrized` | `true` | the declaration runs once for each row of data |
| `cases` | number | the rows are written out at the declaration |
| `mode` | `skip`, `todo`, `only`, `fails` | the declaration says so without a condition |
| `style` | `property`, `fuzz` | inputs are generated |
| `tags` | list of text | written as literals |

An absent property means "not written here", never "no".

## Decisions

**1. A test is a `CodeSymbol` with an additional label.** Every edge that may start at code may start at a test, and installed ontologies keep accepting `verifies`. The ontology template declares both as `is: CodeSymbol`. Rejected: labels without `CodeSymbol`, which would fail `tg ontology check` in every project until it updates `Types/`; only a `kind`, for which an ontology can declare neither properties nor edges. Consequence: with `--code all`, `MATCH (:CodeSymbol)` returns tests too.

**2. `TestCase` and `TestSuite`, by what the declaration is.** They are the names most tools share. A `TestCase` is run and reported as one test; a `TestSuite` only groups. A Go test with `t.Run` subtests stays a `TestCase` and contains others, so its label does not change when someone adds a subtest. A Python class that extends `unittest.TestCase` is a `TestSuite`, and the type's description says so. Rejected: `Test`, which clashes sooner with a project's own types; both labels on one node, as JUnit does.

**3. One node for each declaration, also when it is parametrized.** `it.each`, `@pytest.mark.parametrize`, `#[case]` and a Go table are one place in the source, which is what a comment can stand above. Names of rows are built at run time, and numbered rows shift when one is inserted, so links to them would break. A `t.Run(tc.name, …)` has no node and makes the test around it `parametrized`. Rejected: a node for each written row.

**4. The name is the title as written.** `adds %i + %i` and `` handles ${c.id} `` keep their placeholders; runs of white space count as one space. A title that is a name, such as `describe(Session, …)` or `it(c.title, …)`, is that text. A title computed by any other expression gives no node; a comment above it belongs to the suite around it, else the file, with the warning of a comment that found no declaration.

**5. Ids are `file#suite#test`, looked up as a whole.** The path after the file is compared with the full paths of the file's symbols instead of being split at `#`, because six titles in this repository contain one. The second symbol with the same path gets `~2`, the third `~3`, in the order of the file; a declaration keeps its path when a test has the same one. A title with `[`, `]` or `|` has a node but cannot be linked. Rejected: slugs, which are harder to write and collide more; Go's `#01`, which reads as a level.

**6. Ambiguous names need evidence.** `describe`, `it` and `specify` count anywhere. `test`, `suite` and `context` count only in a test file (`*.test.*`, `*.spec.*`, `*.cy.*`, `*_test.*`, `__tests__/`) or in a file that imports a test framework, and no name counts in a file that declares it itself, unless it comes from `.extend(`. A call must start a statement, and its modifiers must be known ones, so `test.step(`, `test.use(` and `re.test(` are no tests. C macros with common names (`Test`, `TEST`, `Ensure`) need the framework's `#include`. Python functions count in `test_*.py` and `*_test.py`, Go in `*_test.go`.

**7. Conventions, not configuration.** A project that renames pytest's prefixes is not followed, nor are base classes, suites or C registrations in another file.

**8. The test finder is a step of its own, after the symbol provider.** It gets the file's path and the symbols already found, adds tests and labels existing ones. A provider registered in place of the built-in one therefore keeps its tests without knowing about them. Nested Python classes and Rust modules belong to the built-in finders, since helpers there are declarations like any other.

**9. Decorators and attributes do not count toward the three lines.** The window ends at the first decorator, attribute or Unity `TEST_CASE(…)` line, while `startLine` stays at the declaration. Today a comment above a long `parametrize` block attaches to the file.

**10. C suites come from the macro's first argument.** `Test(auth, rejects)` is `auth#rejects`. `TestSuite(auth, …)`, `TEST_GROUP(auth)`, `FIXTURE(auth)` and `Describe(auth)` are the suite's own declaration; without one, a suite node stands at its first test, and comments and changes there belong to the test.

**11. A clean break for the edge.** The edge property `test` goes, and no second edge stays at the file, which would count every test twice. The JSON field `test` of `tg trace` and `tg impact` is filled from the node, and `symbol`, until now `null` for tests, holds the path, so the formats keep their version. Text output prints `test/auth.test.ts#login#rejects expired tokens:12`.

**12. In `tg impact` a changed suite stands for the tests in it.** A hunk in `beforeEach` or in a helper inside `describe` affects them all. A hunk in one test reports that test, no longer the whole file.

**13. The derived properties of a test are not for comments to set,** as `name` and `kind` already are. On other code `{tags: …}` stays free.

`--code annotated` follows the rule for methods: annotated and linked tests, with the suites around them. `tg check` needs no change for links to tests, as they are symbols. Upstream `lat check` reports such a link in Markdown as broken, so this repository uses none there.

## Risks / Trade-offs

- [Queries on `(:CodeFile)-[:verifies]->()` return nothing without an error] → CHANGELOG entry with the replacement, and updated skills and examples.
- [`--code all` grows: about 2,550 tests and suites here] → Views already fall back to a table above their cap; `annotated` stays the default of the CLI.
- [Inserting a test before one with the same title shifts `~2`] → Only for repeated titles; a unique title avoids it.
- [A regex misses tests made by wrappers or macros] → A missed test behaves as today: its edges start at the file, with a warning.
- [The explorer hides tests by "has a name and no symbol"] → It asks for the label instead, with a test that `--include-tests off` shows no test name.
- [More scanning] → The finder runs only on files that are scanned for symbols already; measure `tg cypher --code all` before and after.
