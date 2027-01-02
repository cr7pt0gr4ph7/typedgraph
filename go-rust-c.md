# Test frameworks for Go, Rust and C

Research on test constructs in Go, Rust and C. No repository files were changed. I ran copies of `symbols.ts`/`mask.ts` in scratch on small samples. Statements without a URL or "verified" are my judgement.

## Current scanner (verified)
- **Rust:** functions inside `mod tests {}` are not found; only the `tests` module is. Also missed: `#[test] fn x() {}` on one line, and functions inside `proptest! {}`.
- **C:** plain `void test_x(void)` is found. `START_TEST`, `Test(s,n)`, `ParameterizedTest`, `Ensure`, `TEST`, `TEST_F` and `KUNIT_CASE` yield nothing, yet the scan says `reliable: true`, so links to them resolve as `absent`.
- **Go:** top-level tests and testify methods are found; `t.Run` is not. `var _ = Describe(...)` becomes a const `_`.
- **Annotations:** `COMMENT_LINE` accepts any line starting with `#`, so single-line Rust attributes extend the comment run; five in a row still attach. These fall back to the file: a multi-line `#[case(…)]` or `#[test_matrix(…)]` once `fn` is more than 3 lines past the run, and three Unity `TEST_CASE(…)` lines.
- `parent` is one string and lookup compares `parent#name`, so deeper nesting needs the full path in `parent`.

## Go
| Framework | Suite / case / nesting | Data-driven and runner name | Modifiers, fixtures |
|---|---|---|---|
| testing [1][2] | `func TestA(t *testing.T)`; `t.Run("x", func(t *testing.T){…})` nests freely | Table loop with `t.Run(tc.name, …)`; `TestA/x`, spaces become `_`, duplicates get `#01` [3] | `t.Skip`, `t.Parallel`, `//go:build`; `TestMain(m *testing.M)` is setup, not a test |
| Benchmark, Fuzz, Example [1] | `BenchmarkX(b *testing.B)`, `FuzzX(f *testing.F)`, `ExampleT_M_suffix()` | `f.Add(seed)` | An Example without an `// Output:` comment is compiled, not run |
| testify [4] | `func (s *MySuite) TestB()`, started by `suite.Run(t, new(MySuite))`; `s.Run("x", func(){…})` nests | `TestMySuite/TestB/x` | `SetupSuite`, `SetupTest`, `SetupSubTest`, TearDown* |
| Ginkgo [5] | `Describe`/`Context`/`When("…", func(){ It("…", func(){…}) })`; `Specify` = `It` | `DescribeTable("t", func(…){…}, Entry("a", 1))`: one container, one spec per Entry; `DescribeTableSubtree` | `F`/`P`/`X` prefixes, `Focus`/`Pending`; `BeforeEach`, `DeferCleanup` |

**Exact naming rule** (go command source [2]): `Test` alone, or `Test` plus a character that is not a lowercase letter. So `Test_x` and `Test1` count, `Testify` does not. It needs one parameter `*T` or `*pkg.T`, no results, and a `*_test.go` file.

## Rust
| Construct | Form | Runner name / notes |
|---|---|---|
| Built-in [6] | `#[test] fn f(){}`; free functions, no arguments | `mod::path::f`; `#[ignore = "why"]`, `#[should_panic(expected="…")]` |
| Modules [7] | `#[cfg(test)] mod tests { … }`, nestable | Each file in `tests/` is its own crate and needs no `cfg(test)` |
| Async | `#[tokio::test(…)]` [8], `#[async_std::test]` [9], `#[sqlx::test]` [10] | Like `#[test]` |
| rstest [11] | `#[rstest] #[case::zero(0)] #[case(1)] fn f(#[case] n: u32)`; `#[values(…)]`, `#[files("glob")]` | `f::case_1_zero`; `values` and `files` multiply. `#[fixture] fn` is not a test. An attribute above one `#[case]` applies to that case. `#[apply(tpl)]` takes cases from elsewhere |
| test-case [12] | `#[test_case(2, 4 ; "both positive")]`, `#[test_matrix(…)]` | `f::test_case_2_both_positive`; `#[test]` is not required |
| proptest [13] | `proptest! { #[test] fn p(a in 0..10) {…} }` | One test function per property |
| quickcheck [14] | `quickcheck! { fn p(xs: Vec<u32>) -> bool {…} }` or `#[quickcheck]` | The macro form has no `#[test]` |
| Benches | `#[bench] fn b(b: &mut Bencher)` [15]; criterion `c.bench_function("fib 20", …)` [16] | |
| Doctests [17], trybuild [18] | Fenced block in `///`; `t.compile_fail("tests/ui/*.rs")` inside `#[test]` | No named declaration; cases are files |

## C
| Framework | Form | Recognisable? |
|---|---|---|
| Unity [19] | `void test_x(void)`, `RUN_TEST(test_x)`; `TEST_CASE(1,2)`, `TEST_RANGE`, `TEST_MATRIX` above it. `setUp`/`tearDown` | Good. The generator's default is `void` plus prefix `test`, `spec` or `should` [20] |
| Unity fixture [21] | `TEST_GROUP(g); TEST(g, n){}`, `IGNORE_TEST`, `TEST_SETUP(g)` | Good |
| CMocka [22] | `static void t(void **state)`, listed as `cmocka_unit_test(t)` | Good if registered in the same file; group name optional via `cmocka_run_group_tests_name` |
| Check [23] | `START_TEST(n){…}END_TEST`; `suite_create`, `tcase_create`, `tcase_add_test`, `tcase_add_loop_test` | Case good; suite wired through variables, poor |
| Criterion [24][25] | `Test(s, n, .init=f, .disabled=true){}`, `ParameterizedTest(T *p, s, n){}`, `Theory((int a), s, n){}` | Very good |
| cgreen [26] | `Describe(W); BeforeEach(W){} Ensure(W, n){}`, `xEnsure` skips | Good |
| kselftest [27] | `TEST(n){}`, `FIXTURE(f)`, `TEST_F(f, n){}`, `FIXTURE_VARIANT_ADD(f, v)` | Good; a variant repeats every test of its fixture |
| KUnit [28][29] | `KUNIT_CASE(fn)`, `KUNIT_CASE_PARAM(fn, gen)` in an array; `struct kunit_suite { .name="…" }` | Case good; suite needs the array tied to `.test_cases` |

## 1. Construct to representation
| Construct | Representation |
|---|---|
| Go Test function; Rust attributed function; C test function or macro | `TestCase`, kind `function` (testify: `method`), one node |
| Go test containing literal `t.Run` | `TestCase` and `TestSuite`, with subtests as children |
| `t.Run` with a non-literal name; table tests | No child; `parameterized: true` on the enclosing test |
| testify struct | Existing struct plus `TestSuite`; methods `TestCase` |
| Ginkgo containers / `It` | `TestSuite` / `TestCase`, nested |
| `DescribeTable` | One `TestCase`, `parameterized`, `cases: n` |
| Rust module with a test inside | Existing module plus `TestSuite`, `contains` edges |
| rstest `case`, `test_case`, Unity `TEST_CASE`, `f.Add` | One node, `parameterized`, `cases: n`; omit `cases` for values, matrix, range, files |
| Criterion, cgreen, Unity fixture, kselftest `TEST_F` | `TestCase` under a `TestSuite` named by the first identifier. Only a repeated name exists, so synthesise one suite per file at its first use (or at `Describe`, `TEST_GROUP`, `FIXTURE`) |
| proptest, quickcheck, Fuzz | `TestCase`, `style: property` or `fuzz` |
| Benchmark, Example | Not `TestCase`; a `Benchmark` label at most, and `style: example` only with an `Output:` comment |
| Skip, ignore, pending, should_panic | Properties `skipped`, `expectsFailure` |
| Fixtures, `TestMain` | No label |

Keep one node for parameterized tests: case names are often generated or positional (`case_1`), so links would break on reorder.

## 2. Scanner rules
**Go** (only `*_test.go`)
- Top level: `^func (Test|Benchmark|Fuzz)(?![\p{Ll}])\w*\s*\(\s*(?:\w+\s+)?\*(?:\w+\.)?[TBF]\s*\)\s*\{` with the `u` flag. Check that prefix and type letter agree.
- Subtests: `\b\w+\.Run\(\s*("…"|`…`)\s*,\s*func\(`, nested by brace range inside a known test. Find the call in the masked text and read the name from the source at the same offset.
- testify: a `Test*` method with no parameters, on a struct that embeds `suite.Suite` in the same file.
- Ginkgo: only when the file imports `onsi/ginkgo`. Allow an optional `ginkgo.`/`g.` qualifier and `[FPX]?` prefix.
- Misses: `t.Run(name, helper)`, generated specs, testify suites embedded through another type or declared in another file.
- False positives: `x.Run("…", func(` on another object; requiring a `*testing.T` parameter removes most (testify's `s.Run` takes `func()`).

**Rust**
- Recurse into `mod … {}` at any depth.
- Collect attributes by bracket matching on masked text, upward from `fn` and on the same line. Test if any attribute path is `test`, ends in `::test`, or is `rstest`, `test_case`, `test_matrix`, `quickcheck`, `apply`.
- Do not use `#[cfg(test)]` or a module called `tests` alone as proof: helpers live there.
- Inside `proptest!` and `quickcheck!`, scan one level down.
- Misses: renamed attributes, tests made by `macro_rules!`. Risk: `apply` is ambiguous, so require an `rstest_reuse` import.

**C**
- At depth 0, match `^(Test|ParameterizedTest|Theory|Ensure|xEnsure|START_TEST|TEST|TEST_F|TEST_SIGNAL|IGNORE_TEST)\s*\(` and require a `{` body. Gate `Test`, `TEST` and `Ensure` on the framework `#include`, because those names are generic.
- Label an existing function if the same file has `RUN_TEST(f)`, `cmocka_unit_test*(f`, `KUNIT_CASE*(f`, or a Unity include plus the `void test|spec|should` rule.
- Misses: registration in another file, wrapper macros.

**Attachment**
- Extend the comment run over whole attributes (balanced `[…]`) and over Unity `TEST_CASE/RANGE/MATRIX(…)` lines. Otherwise edges silently start at the file.
- Comments between attributes should still attach to the `fn`.

**Ids**
- `file#tests#deep#inner` fits modules and subtests. Store the literal name, not the runner's. Names containing `#`, `]]` or `|` cannot be linked safely: escape them or leave them unlinkable. Duplicate siblings need a rule; Go's own is `#01`, which clashes with the separator.

**Leave out**
- Doctests (no name), trybuild files, table rows (needs evaluation), fixture variants, criterion benches, Check suites and KUnit suite names (need data flow), build-tag evaluation.

## Sources
1 https://pkg.go.dev/testing
2 https://raw.githubusercontent.com/golang/go/master/src/cmd/go/internal/load/test.go
3 https://raw.githubusercontent.com/golang/go/master/src/testing/match.go
4 https://pkg.go.dev/github.com/stretchr/testify/suite
5 https://raw.githubusercontent.com/onsi/ginkgo/master/docs/index.md
6 https://raw.githubusercontent.com/rust-lang/reference/master/src/attributes/testing.md
7 https://raw.githubusercontent.com/rust-lang/book/main/src/ch11-03-test-organization.md
8 https://docs.rs/tokio/latest/tokio/attr.test.html
9 https://docs.rs/async-std/latest/async_std/attr.test.html
10 https://docs.rs/sqlx/latest/sqlx/attr.test.html
11 https://docs.rs/rstest/latest/rstest/attr.rstest.html
12 https://github.com/frondeus/test-case
13 https://docs.rs/proptest/latest/proptest/macro.proptest.html
14 https://docs.rs/quickcheck/latest/quickcheck/macro.quickcheck.html
15 https://raw.githubusercontent.com/rust-lang/rust/master/src/doc/unstable-book/src/library-features/test.md
16 https://github.com/criterion-rs/criterion.rs
17 https://raw.githubusercontent.com/rust-lang/rust/master/src/doc/rustdoc/src/write-documentation/documentation-tests.md
18 https://github.com/dtolnay/trybuild
19 https://github.com/ThrowTheSwitch/Unity/blob/master/docs/UnityHelperScriptsGuide.md
20 https://github.com/ThrowTheSwitch/Unity/blob/master/auto/generate_test_runner.rb
21 https://github.com/ThrowTheSwitch/Unity/blob/master/extras/fixture/src/unity_fixture.h
22 https://api.cmocka.org/group__cmocka__exec.html
23 https://libcheck.github.io/check/doc/check_html/check_4.html
24 https://criterion.readthedocs.io/en/master/starter.html
25 https://github.com/Snaipe/Criterion/blob/bleeding/doc/parameterized.rst (`Theory`: theories.rst beside it)
26 https://cgreen-devs.github.io/cgreen/cgreen-guide-en.html
27 https://github.com/torvalds/linux/blob/master/tools/testing/selftests/kselftest_harness.h
28 https://github.com/torvalds/linux/blob/master/Documentation/dev-tools/kunit/usage.rst
29 https://github.com/torvalds/linux/blob/master/include/kunit/test.h
