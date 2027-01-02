## Purpose
Defines which declarations in source code are tests and test suites, and how they appear in the graph.

## ADDED Requirements

### Requirement: Test labels
The code layer SHALL represent each test and each suite as one `CodeSymbol` node with the additional label `TestCase` for a declaration that is run and reported as one test, and `TestSuite` for one that only groups tests. A test written as a call or macro SHALL have the kind `function`; another declaration SHALL keep its kind. Both labels SHALL count as declared types in every project.

#### Scenario: Labels of a test and its suite
- **WHEN** `describe('login', …)` holds `it('rejects expired tokens', …)`
- **THEN** `MATCH (s:TestSuite)-[:contains]->(t:TestCase) RETURN s.name, t.name, t.kind` returns `login`, `rejects expired tokens` and `function`, and both nodes match `:CodeSymbol`

#### Scenario: Older ontology
- **WHEN** a project's ontology declares neither label and lets `verifies` start at `CodeSymbol`
- **THEN** `tg ontology check` reports nothing for a `verifies` edge above a test

### Requirement: Nesting of tests
A `contains` edge SHALL lead to each test and suite from the innermost suite or test around it, else from the file. In the code mode `annotated`, an annotated or linked test SHALL bring every suite and test around it along.

#### Scenario: Nested suites
- **WHEN** only a test two suites deep is annotated and the code mode is `annotated`
- **THEN** the graph has file, outer suite, inner suite and test connected by `contains` edges, and not the other tests of the file

#### Scenario: Subtest
- **WHEN** the Go function `TestLogin` calls `t.Run("expired", func(t *testing.T) {…})`
- **THEN** the `TestCase` `TestLogin` contains the `TestCase` `expired` and has no label `TestSuite`

### Requirement: Names of tests
The name of a test SHALL be its title as written, placeholders included, with each run of white space as one space; a title that is an identifier or a member path SHALL be that text, and a title that is another expression SHALL give no node.

#### Scenario: Title from a template
- **WHEN** a test is titled `` `handles ${c.id}` ``
- **THEN** its name is `handles ${c.id}`

### Requirement: Links to tests
A test SHALL be linked as `file#suite#test`, compared as a whole so that a title may contain `#`. The second symbol of a file with the same path SHALL have `~2` appended, the third `~3`, in the order of the file, and a declaration SHALL keep its path before a test.

#### Scenario: Link to a test
- **WHEN** a comment says `// @tg: refines:: [[test/auth.test.ts#login#rejects expired tokens]]`
- **THEN** the edge ends at that test, and `tg check` reports the link when no such test exists

#### Scenario: Title with a hash
- **WHEN** a test is titled `reads file#Section`
- **THEN** `[[test/a.test.ts#reads file#Section]]` resolves to it

#### Scenario: Repeated title
- **WHEN** a suite holds two tests titled `works`
- **THEN** their paths end in `works` and `works~2`

### Requirement: Parametrized tests
A test or suite that runs once for each row of data SHALL be one node with `parametrized` true and, when its rows are written out at the declaration, their number in `cases`. A subtest whose title is no literal SHALL have no node and SHALL make the test around it `parametrized`.

#### Scenario: Table of rows
- **WHEN** a test is `it.each([[1, 2], [3, 4]])('adds %i + %i', …)`
- **THEN** it is one `TestCase` named `adds %i + %i` with `parametrized` true and `cases` 2

#### Scenario: Rows from a variable
- **WHEN** a pytest function has `@pytest.mark.parametrize("a", CASES)`
- **THEN** it has `parametrized` true and no `cases`

#### Scenario: Go table
- **WHEN** `TestAdd` calls `t.Run(tc.name, …)` in a loop
- **THEN** `TestAdd` has `parametrized` true and contains no subtest

### Requirement: Properties of tests
A test or suite SHALL have `framework` when the file tells it, `mode` (`skip`, `todo`, `only` or `fails`) when the declaration says so without a condition, `style` (`property` or `fuzz`) when its inputs are generated, and `tags` when they are written as literals. What the source does not say SHALL be absent.

#### Scenario: Skipped test
- **WHEN** a file importing from `vitest` has `it.skip('a', …)` and `it.skipIf(win)('b', …)`
- **THEN** both have `framework` `vitest`, `a` has `mode` `skip` and `b` has no `mode`

#### Scenario: Expected failure and marks
- **WHEN** a pytest function has `@pytest.mark.xfail` and `@pytest.mark.slow`
- **THEN** it has `mode` `fails` and `tags` `['slow']`

#### Scenario: Generated inputs
- **WHEN** a test is `test.prop(…)`, has `@given(…)`, is in `proptest!` or is a Go `FuzzXxx` function
- **THEN** it has `style` `property`, and `fuzz` in the last case

### Requirement: Tests in JavaScript and TypeScript
Calls of `describe`, `suite` and `context` with a title SHALL be suites, and calls of `it`, `test`, `specify` and `Deno.test` tests, with their `x` and `f` forms and the modifiers of common frameworks, at any depth. `t.test` and `t.step` SHALL be tests inside a test whose callback names `t`. Hooks, steps, configuration calls and benchmarks SHALL be none.

#### Scenario: Call forms
- **WHEN** a file has `it.skipIf(win)('a', …)`, `` it.each`x ${1}`('b', …) ``, `it('c', { retry: 2 }, …)` and `Deno.test({ name: 'd', fn() {} })`
- **THEN** each is a `TestCase` with its title

#### Scenario: No tests
- **WHEN** a file has `beforeEach(…)`, `test.step('x', …)`, `test.use({…})`, `/a/.test('x')` and `it('y')` in a string
- **THEN** none of them is a test

### Requirement: Ambiguous names
`test`, `suite` and `context` SHALL count only in a file that is a test by its name or folder, or imports a test framework, and no name SHALL count in a file that declares it itself, unless with `.extend(`. C macros whose names are common SHALL count only with the framework's `#include`.

#### Scenario: Own function
- **WHEN** `src/run.ts` declares `function test(name) {}` and calls `test('x')`
- **THEN** the call is no test

#### Scenario: Extended test
- **WHEN** a file named `login.spec.ts` has `const test = base.extend({})` and `test('signs in', …)`
- **THEN** `signs in` is a `TestCase`

### Requirement: Tests in Python
In `test_*.py` and `*_test.py`, functions named `test*` that are no fixtures SHALL be tests, and classes named `Test*` without an `__init__` and with a test in them suites, nested ones included. In any file, a class that extends a class named `*TestCase` SHALL be a suite. `test*` methods of a suite SHALL be tests.

#### Scenario: Nested class
- **WHEN** `test_a.py` has `class TestA` with `class TestIn` with `def test_n(self)`
- **THEN** `test_a.py#TestA#TestIn#test_n` is a `TestCase` in two suites

#### Scenario: unittest class
- **WHEN** `checks.py` has `class Login(unittest.TestCase)` with `test_ok` and `setUp`
- **THEN** `Login` is a `TestSuite`, `test_ok` a `TestCase`, and `setUp` neither

### Requirement: Tests in Go
In `*_test.go`, functions that `go test` runs as `Test` or `Fuzz` SHALL be tests, as SHALL `t.Run` calls with a literal title inside them, at any depth. In a struct that embeds `suite.Suite`, `Test*` methods SHALL be tests and the struct a suite. In a file that imports Ginkgo, its containers SHALL be suites, and its specs and tables tests.

#### Scenario: Names go test accepts
- **WHEN** a file has `TestLogin(t *testing.T)`, `Testify(t *testing.T)`, `TestMain(m *testing.M)` and `BenchmarkX(b *testing.B)`
- **THEN** only `TestLogin` is a test

#### Scenario: testify suite
- **WHEN** `type LoginSuite struct { suite.Suite }` has the method `TestExpired()`
- **THEN** the `TestSuite` `LoginSuite` contains the `TestCase` `TestExpired`

### Requirement: Tests in Rust
Functions with the attribute `test`, one ending in `::test`, or one of rstest, test-case or quickcheck SHALL be tests, as SHALL functions in `proptest!` and `quickcheck!`. A module with a test in it, at any depth, SHALL be a suite.

#### Scenario: Test module
- **WHEN** `src/lib.rs` has `#[cfg(test)] mod tests` with `#[test] fn parses()` and `fn helper()`
- **THEN** `tests` is a `TestSuite` containing the `TestCase` `parses`, and `helper` is no test

#### Scenario: Cases in attributes
- **WHEN** an `#[rstest]` function has two `#[case(…)]` attributes and `#[ignore]`
- **THEN** it has `parametrized` true, `cases` 2 and `mode` `skip`

### Requirement: Tests in C
Test macros of Criterion, Check, cgreen, Unity and kselftest SHALL be tests, and so SHALL functions that the same file registers with Unity, CMocka or KUnit. A suite, group or fixture named in the macro SHALL be the suite around it, placed at its own declaration or else at its first test, where comments SHALL belong to the test.

#### Scenario: Criterion
- **WHEN** a file including `criterion/criterion.h` has `Test(auth, rejects_expired) {…}` below a `verifies` comment
- **THEN** the `TestSuite` `auth` contains the `TestCase` `rejects_expired`, where the edge starts

#### Scenario: Registered function
- **WHEN** a file has `static void rejects(void **state)` and `cmocka_unit_test(rejects)`
- **THEN** `rejects` is a `TestCase`

### Requirement: Tests in reports
`tg trace`, `tg impact` and `tg context` SHALL name a test by its file and path. Their JSON output SHALL keep the field `test` with the test's name, and `symbol` SHALL hold its path. A reader that hides tests SHALL recognize them by their label.

#### Scenario: JSON of a traced test
- **WHEN** `tg trace auth --json` runs and a test `rejects` in the suite `login` verifies a scenario
- **THEN** its link has `symbol` `login#rejects` and `test` `rejects`
