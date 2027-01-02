# How language-neutral tools model tests

**Recommendation:** add `TestCase` and `TestSuite` as labels on `CodeSymbol`. Use one node per declaration, reuse `contains`, and keep parametrization and modifiers as properties.

## 1. Label names

**`TestCase` is the best-supported word for the unit.**
- [UTP 2.1](https://www.omg.org/spec/UTP2/2.1/PDF): a procedure with preconditions, inputs and expected results.
- [Python unittest](https://docs.python.org/3/library/unittest.html): "the individual unit of testing".
- [jQAssistant](https://jqassistant.github.io/jqassistant/current/): `:JUnit:TestCase` and `:JUnit:TestSuite`, joined by `CONTAINS`, for JUnit reports. It labels test methods in code `:Test:Method`.
- [CTRF](https://raw.githubusercontent.com/ctrf-io/ctrf/main/schema/ctrf.schema.json): describes each `tests` item as a test case and has a `suite` path.
- [OSLC QM](https://docs.oasis-open-projects.org/oslc-op/qm/v2.1/os/quality-management-vocab.html): `TestCase` with `validatesRequirement`, close to our `verifies`.

**`TestSuite` is the best-supported word for the group.**
- unittest: a collection of test cases, suites, or both.
- UTP treats "test suite" as a synonym of its "test set".
- [node:test](https://nodejs.org/api/test.html): `describe()` is an alias for `suite()`.
- [VS Code](https://raw.githubusercontent.com/microsoft/vscode/main/src/vscode-dts/vscode.d.ts): a suite holds "individual test cases or nested suites".
- [neotest](https://raw.githubusercontent.com/nvim-neotest/neotest/master/lua/neotest/types/init.lua) says `namespace`, which is easily confused with language namespaces.

**Clashes**
- A unittest class that extends `TestCase` holds tests, so it is a `TestSuite` and its `test*` methods are `TestCase`. State this in the label descriptions.
- Bare `Test` is likelier to collide with a user's type. [schema.org](https://schema.org/version/latest/schemaorg-current-https.jsonld), for example, has `MedicalTest` and `BloodTest`.
- A QA project could still define its own `TestCase`. `(:CodeSymbol:TestCase)` stays unambiguous.

**Code indexes offer little to copy**
- [SCIP](https://raw.githubusercontent.com/sourcegraph/scip/main/scip.proto) has only a `Test` role bit on occurrences.
- LSP 3.17 `SymbolKind` has no test kind.
- CodeQL has a `Test` class for [JS](https://raw.githubusercontent.com/github/codeql/main/javascript/ql/lib/semmle/javascript/frameworks/Testing.qll) and Python, and matches `it("…", fn)` calls syntactically.

## 2. Both test and container

- [JUnit Platform](https://raw.githubusercontent.com/junit-team/junit-framework/main/junit-platform-engine/src/main/java/org/junit/platform/engine/TestDescriptor.java) has `CONTAINER`, `TEST` and `CONTAINER_AND_TEST`.
- [TAP 14](https://testanything.org/tap-version-14-specification.html) ends each subtest with a correlated test point in the parent, so the parent has a result of its own.
- VS Code has one `TestItem` type, with children.

**Recommendation:** label by the declaration's own role.
- A Go test or node `test()` with subtests stays `TestCase` and gets `contains` edges to nested `TestCase` nodes.
- `TestSuite` means grouping only.
- "Is it a container?" is then a query: `(t:TestCase)-[:contains]->(:TestCase)`.

Adding both labels would mirror JUnit, but the label would change whenever someone adds a subtest.

## 3. Parametrized tests

**Tools that execute or collect tests use a template plus cases:**
- JUnit: the [template](https://raw.githubusercontent.com/junit-team/junit-framework/main/junit-jupiter-engine/src/main/java/org/junit/jupiter/engine/descriptor/TestTemplateTestDescriptor.java) is a `CONTAINER`, and invocations get the id segment `#index`.
- [VS Code Python](https://raw.githubusercontent.com/microsoft/vscode-python/main/python_files/vscode_pytest/__init__.py): a `function` node with a `test` child per case. Ids follow pytest, e.g. `test_eval[6*9-42]`.
- [Allure](https://allurereport.org/docs/how-it-works-test-result-file/): `testCaseId` is the same for every run of a test, while `historyId` also depends on the parameters.
- [Gherkin](https://cucumber.io/docs/gherkin/reference/): one Scenario Outline runs once per combination of values.

**Static tools stop at what is written:**
- [gopls](https://raw.githubusercontent.com/golang/tools/master/gopls/internal/cache/testfuncs/tests.go) finds only `t.Run` calls that are direct statements with a constant name, so it skips loops over tables.
- [neotest-jest](https://github.com/nvim-neotest/neotest-jest/pull/51) has to run Jest to expand `it.each`.

**Recommendation:** one template node.
- Keep the title as written, including placeholders: `file#suite#adds %i + %i`.
- Set `parametrized: true`, and `cases: n` only when the rows are a literal list.
- No case nodes: index-based ids shift when rows are reordered, and value-based ids need evaluation.
- Write-out subtests with constant names are ordinary nested nodes.
- A `t.Run(tc.name, …)` in a loop gets no node; mark the enclosing test `parametrized`.
- Duplicate sibling titles need a deterministic suffix. Go also appends a [sequence number](https://pkg.go.dev/testing).

## 4. Other features

| Feature | First version |
|---|---|
| skip, todo, only, expected failure | Property `mode`, only when unconditional. If several apply, follow node's order: skip, todo, expected failure |
| Tags | `tags` list when literal. Store only the node's own; node:test merges suite tags into children, which a query can derive |
| Property-based and fuzz tests | `TestCase` with `style`. Go fuzz tests also run their seed corpus by default |
| Parametrized suites (`describe.each`, pytest on a class) | `TestSuite` with `parametrized` |
| Benchmarks | No label: they measure rather than verify |
| Hooks and fixtures | No label. Python fixtures are already symbols; a later `TestFixture` would need a `uses_fixture` edge |
| Steps, assertions, results, duration, retries | Leave out: runtime data or body detail |
| Doctests, Go examples | Leave out: most have no declaration of their own. [Zed](https://raw.githubusercontent.com/zed-industries/zed/main/crates/grammars/src/rust/runnables.scm) tags them separately |
| unit/integration/e2e | Already `verifies.level`; don't duplicate |

## Recommended model

**Labels** (always alongside `CodeSymbol`)
- `TestCase`: a declaration that the framework runs and reports as one test, or as one template.
- `TestSuite`: a declaration that only groups tests.

**`kind` by source construct**
- `function`: JS/TS `describe`/`it`/`test` calls, constant-name `t.Run`, and test functions in Python, Go, Rust and C.
- Existing kinds stay: `class` for Python test classes, `method` for their tests, `module` for Rust `#[cfg(test)] mod`.

**Properties**
- `framework`: `vitest`, `jest`, `node:test`, `pytest`, `unittest`, `go`, `rust`, … Omit when unknown, e.g. injected globals.
- `parametrized`: `true`, otherwise absent.
- `cases`: number, only when countable.
- `mode`: `skip | todo | only | fails`, otherwise absent.
- `style`: `property | fuzz`, otherwise absent.
- `tags`: list of text.

**Edges**
- `contains`: file → suite → case → subtest.
- `verifies`: unchanged. Because nodes keep `CodeSymbol`, the installed ontology still accepts it.

```cypher
MATCH (s:TestSuite)-[:contains*]->(t:TestCase)-[:verifies]->(r) RETURN s.title, t.title, r.title
MATCH (t:TestCase {mode: "skip"})-[:verifies]->(r) RETURN t.path, t.title, r.title
```

**In the repo:** `upsertCodeNode` in `packages/core/src/code/layer.ts` already takes `extraLabels`. Symbol lookup there returns the first match for a path, so duplicate titles would collapse without a suffix. Declare both labels in `Types/code-types.md`.

## Rejected
- **`Test`**: collides more easily and doesn't say case or group. It could be an umbrella label later, but `TestCase` already answers "all tests".
- **`TestGroup`, `TestNamespace`, `Describe`**: less shared across the sources, or tied to one framework.
- **`TestCase` and `TestSuite` on one node**: see section 2.
- **`ParametrizedTest`, `SkippedTest` labels**: these combine freely, so they fit properties better.
- **A node per case**: not derivable statically in general.
- **A `tests` edge to the code under test**: cannot be reliably inferred. SPDX has [`hasTest`](https://spdx.github.io/spdx-spec/v3.0.1/model/Core/Vocabularies/RelationshipType) if one is ever declared by hand.

**Not verified:** the official ISTQB and ISO 29119 wording, Glean's schemas and LSIF. SpecFlow was not checked separately from Gherkin. A text search of Joern's CPG spec page found no test concept. The split by role, property names and first-version cuts are my judgment, not a standard.
