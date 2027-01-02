# Test frameworks for Python

Sources are official docs. Items marked † I also ran locally (pytest 9.1.1, current ddt, parameterized and Hypothesis). No repository file was changed.

## Frameworks

**pytest** ([discovery](https://docs.pytest.org/en/stable/explanation/goodpractices.html), [configuration](https://docs.pytest.org/en/stable/example/pythoncollection.html))
- **Files:** `test_*.py` and `*_test.py`.
- **Cases:** functions prefixed `test` (no underscore needed, `testfoo` counts†), and `test*` methods in `Test*` classes without `__init__`. Static and class methods count.
- **Suites:** the module, and `Test*` classes, which may nest: `test_x.py::TestA::TestIn::test_n`†. A class with `__init__` is skipped with a warning†.
- **Configurable:** `python_files`, `python_classes`, `python_functions`. The last two do not affect `unittest.TestCase`.
- **Parameterized** ([docs](https://docs.pytest.org/en/stable/how-to/parametrize.html)): `@pytest.mark.parametrize` on a function or class, or via module-level `pytestmark`. Stacked decorators multiply. `ids=` and `pytest.param(..., id=, marks=)` name rows. Node id: `test_b[x-two]`†.
- **Other data sources:** [`@pytest.fixture(params=…)`](https://docs.pytest.org/en/stable/how-to/fixtures.html) multiplies every test using it (`test_f[1]`†), with nothing visible on the test. [`indirect=`](https://docs.pytest.org/en/stable/example/parametrize.html) routes values through a fixture. `pytest_generate_tests` is computed.
- **[Subtests](https://docs.pytest.org/en/stable/how-to/subtests.html):** `with subtests.test(msg=…, i=i)`. Created at run time, with no node id of their own.
- **Modifiers and tags:** `skip`, `skipif`, `xfail`; custom marks act as tags.
```python
@pytest.mark.parametrize("a", [1, pytest.param(2, id="two")])
def test_b(a): ...
```

**unittest** ([docs](https://docs.python.org/3/library/unittest.html))
- **Suite:** `TestCase` or `IsolatedAsyncioTestCase` subclass, any class name. Default file pattern is `test*.py`.
- **Case:** methods with prefix `test` (`testMethodPrefix`). Without any, `runTest` is a single case.
- **Names:** `test_x.Odd.test_v`. Inherited tests repeat per subclass†. Under pytest, classes nested in a TestCase were not collected†.
- **Other:** `self.subTest(i=i)` (run time, reported as `(i=1)`); `setUp`/`tearDown`, class and module variants; `@unittest.skip/skipIf/skipUnless/expectedFailure`; `load_tests` builds suites in code, and [pytest ignores it](https://docs.pytest.org/en/stable/how-to/unittest.html).
```python
class Login(unittest.TestCase):
    def test_ok(self): ...
```

**Data-driven add-ons**

| Library | Form | Generated names |
|---|---|---|
| [ddt](https://ddt.readthedocs.io/en/latest/example.html) | `@ddt` class, `@data`, `@file_data`, `@unpack` | `test_d_1_1`, `test_d_2_two`† |
| [parameterized](https://github.com/wolever/parameterized) | `@parameterized.expand`, `@parameterized`, `@parameterized_class` | `test_p_0_foo`; classes `PC_0`, `PC_1_q`† |
| [nose2](https://docs.nose2.io/en/latest/plugins/parameters.html) | `@params(1, 2)` | naming not verified |

These rewrite the method or class name, so a runner id does not equal the source id.

**Hypothesis**
- [`@given(st.integers())`](https://hypothesis.readthedocs.io/en/latest/quickstart.html) on an ordinary test: one case, many generated inputs.
- [Stateful](https://hypothesis.readthedocs.io/en/latest/stateful.html): a `RuleBasedStateMachine` with `@rule` methods, exposed by `TestM = M.TestCase`. Runs as `TestM::runTest`†.

**doctest** ([docs](https://docs.python.org/3/library/doctest.html)): `>>>` in docstrings, a `__test__` dict, or text files. pytest runs them only on request (`--doctest-modules`, `--doctest-glob`).

**behave** ([docs](https://behave.readthedocs.io/en/latest/tutorial/)): Feature, Scenario, Scenario Outline and tags live in `.feature` files. Python holds only `@given/@when/@then` steps, which are not tests.

**pytest-bdd** ([docs](https://pytest-bdd.readthedocs.io/en/latest/)): `@scenario('x.feature', 'Name')` above `def test_publish()` is a case. `scenarios('x.feature')` generates tests with no `def`.

**ward** ([docs](https://ward.readthedocs.io/en/latest/guide/writing_tests.html)): `@test("simple addition", tags=[…])` above `def _()`, parameterized by a loop. Its [README](https://github.com/darrenburns/ward) says it is no longer maintained. Repeated `_` names collide as ids.

## 1. Representation

Labels are suggestions. All are added to the existing CodeSymbol; kind stays `function`, `method` or `class`.

| Construct | Label | Properties | Nodes |
|---|---|---|---|
| `Test*` or TestCase class | TestSuite | framework | one |
| nested `Test*` class | TestSuite | | one each (scanner must be extended) |
| `test*` function or method | TestCase | framework, async | one |
| parametrize, ddt, expand, `@params` | TestCase | `parameterized: true` | **one**; rows are not nodes |
| parametrize on a class | TestSuite | `parameterized: true` | one |
| parametrized fixture, generate hook | none on the test | | none |
| `@given` | TestCase | `propertyBased: true` | one |
| stateful machine | TestCase on the class, if included | `propertyBased: true` | one; rules are not cases |
| subTest, subtests | parent TestCase | optional `subtests: true` | none |
| skip, skipif, skipUnless | on the node | `modifier: skip` | |
| xfail, expectedFailure | on the node | `modifier: expectedFailure` | |
| custom marks | on the node | `tags: [slow]` | |
| fixture, setUp/tearDown | none (or a later TestFixture) | | existing symbol |
| `@scenario` def | TestCase | scenario title, feature file | one |
| module | keep as CodeFile | | |

One node per parameterized test is right because the source has one definition to annotate. Row ids depend on evaluated values, and may come from files or variables.

## 2. Rules for the scanner

Let **T** be a basename matching `test_*.py` or `*_test.py`.

1. **Function:** in T, a top-level `(async )?def test\w*`, unless a fixture decorator is attached → TestCase. (pytest does not collect a fixture named `test_fix`†.)
   - *False positives:* imported-style helpers named `test…`, custom configuration.
   - *False negatives:* custom prefixes, `def` inside `if`/`try` (pytest collects these†, `scanPython` does not).
2. **pytest class:** in T, `class Test\w*` with no direct `def __init__` → TestSuite; direct `test*` methods → TestCase.
   - *False positives:* data classes such as `TestConfig`; require at least one test method or nested suite, or a unittest base.
   - *False negatives:* that guard drops `class TestC(TestA): pass`, which does inherit cases†; inherited `__init__` is invisible.
3. **unittest class:** last segment of any base is `TestCase` or `IsolatedAsyncioTestCase` → TestSuite, whatever the class or file name. Accept `\w*TestCase` too, for Django-style bases.
   - *False positives:* abstract bases.
   - *False negatives:* indirect subclasses (`Odd(Base)`); these can be resolved within one file by following base names, not across files.
   - Base lists may span lines, so read to the closing parenthesis.
4. **Decorators:** walk upward from the `def` or `class`. Join multi-line decorators by bracket depth on masked text, and allow comments and blank lines between them. Match on the last dotted segments: `mark.parametrize`, `parameterized(.expand)?`, `data`, `file_data`, `params`, `given`. Count `data`, `params` and `given` only when the file imports ddt, nose2 or hypothesis: pytest-bdd and behave also export `given`.
   - *False negatives:* aliases (`cases = pytest.mark.parametrize(...)`), class or module `pytestmark`.
   - Strings are blanked in masked text, so read titles and mark arguments from the original source.

**Leave out:**
- Individual rows, subtests and fixture-driven variants: run-time values.
- `pytest_generate_tests`, `load_tests`, `scenarios()`: computed, no definition to point at.
- doctest: opt-in, and the scanner masks strings.
- behave steps: implementation, not cases. `.feature` files would need a separate Gherkin reader.
- Inherited cases: would need cross-file resolution.
- ward: unmaintained, with colliding `_` names.
- Reading pytest configuration: possible later. Until then, custom names are missed.

**Comments above decorators**
- `startLine` is the `def`/`class` line, not the first decorator. `attach` in `packages/core/src/code/annotations.ts` accepts a symbol only within `ATTACH_WINDOW = 3` lines after the comment.
- So a comment above one or two decorator lines reaches the test. With three or more, including one multi-line `parametrize`, it falls back to the file. This matters most for data-driven tests.
- Fix: record a `declStart` (first decorator line) and attach against that, leaving `startLine` unchanged.
- A comment between decorators and `def` already works.

**Scanner gap:** `scanPython` finds only direct methods, and parent is a single name. Nested suites need recursion and a parent path, for ids like `file#TestA#TestIn#test_n`.

(The comment-attachment and scanner statements come from reading the code; I did not run the scanner.)
