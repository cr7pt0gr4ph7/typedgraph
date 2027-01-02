# Test frameworks for JavaScript and TypeScript

No repository file was changed. Doc facts were read on official pages or the doc sources in the official repos, except where marked "unverified". Samples are abridged. The representation is my recommendation.

## Frameworks

| Framework | Suite / case | Parameterized | Modifiers, tags, other |
|---|---|---|---|
| **Vitest** [test](https://vitest.dev/api/test), [describe](https://vitest.dev/api/describe) | `describe` = `suite`; `test` = `it`; also `test.describe`, `test.suite` (4.1) | `.each`, `.for` on both, plus the template table. `.each` spreads array rows, `.for` does not | skip, only, todo, fails, concurrent, skipIf(c), runIf(c); describe also `shuffle`. Options go second: `it('x', { tags: ['db'], retry: 2 }, fn)`. `test.extend` makes new test functions |
| **Jest** [api](https://jestjs.io/docs/api) | `describe`; `test`/`it` | `.each(table)(name, fn)` and the template table, also after only/skip/concurrent/failing | `failing`, `concurrent`, `todo`; `x`/`f` prefixes (unverified) |
| **Mocha** [BDD](https://mochajs.org/interfaces/bdd/), [TDD](https://mochajs.org/interfaces/tdd/) | `describe`/`context`, `it`/`specify`; TDD `suite`/`test` | No syntax; [`forEach` or closures](https://mochajs.org/declaring/dynamic-tests/) | skip, only; TDD hooks are `setup`, `teardown`, `suiteSetup`, `suiteTeardown` |
| **Jasmine** [globals](https://jasmine.github.io/api/edge/global.html) | `describe`, `it` | No `each` seen in the global API | `fdescribe`, `fit`, `xdescribe`, `xit` |
| **node:test** [docs](https://nodejs.org/api/test.html) | `suite` = `describe`; `test` = `it`; subtests `t.test()` | None seen; loops | skip, todo, only; `{ tags: [...] }` is inherited. A missing name defaults to `fn.name`, then `<anonymous>` |
| **Playwright** [class Test](https://playwright.dev/docs/api/class-test), [parameterize](https://playwright.dev/docs/test-parameterize) | `test.describe` (title optional), `test`; steps `test.step` | `forEach`, or projects in config | `describe.serial/parallel/fixme/skip/only`; `{ tag: '@smoke', annotation }` |
| **Cypress** [docs](https://docs.cypress.io/app/core-concepts/writing-and-organizing-tests) | `describe`/`context`, `it`/`specify` | `forEach` | `it(name, config, fn)` |
| **AVA** [docs](https://github.com/avajs/ava/blob/main/docs/01-writing-tests.md) | No suites; `test(title, fn)` | Macros: `test('2+2', macro, '2 + 2', 4)`; the title may be absent and computed | serial, only, skip, todo, failing |
| **tap** [basics](https://node-tap.org/basics/) | `t.test(name, fn)` at any depth | None seen | skip, todo, only |
| **uvu** [api](https://github.com/lukeed/uvu/blob/master/docs/api.uvu.md) | `const S = suite('x')`, then `S('case', fn)` and `S.run()`; or `test` | None seen | only, skip |
| **Bun** [docs](https://bun.com/docs/test/writing-tests) | `describe`; `test`/`it` | each, for, template table | `if`, `skipIf`, `todoIf`, `failing`; also serves imports from `vitest` and `@jest/globals` |
| **Deno** [docs](https://docs.deno.com/runtime/test/) | `Deno.test`; steps `t.step` | `Deno.test.each` (array or object rows) | only, ignore; object form `{ name, fn }` |
| **@std/testing/bdd** [source](https://github.com/denoland/std/blob/main/testing/bdd.ts) | `describe`, `it`, `test`; a suite handle can come first: `it(userTests, 'x', fn)` | None seen | only, ignore, skip; `it` is now deprecated in favour of `node:test` |
| **fast-check** [package](https://github.com/dubzzz/fast-check/tree/main/packages/vitest) | `test.prop` / `it.prop` | Generated inputs | Optional parameters, e.g. `{ seed }` |
| **cucumber-js** [docs](https://github.com/cucumber/cucumber-js/blob/main/docs/support_files/step_definitions.md) | Scenarios live in `.feature` files | Scenario Outlines | `Given/When/Then(pattern, fn)` in JS are step definitions, not tests |

**Hooks:** usually `before/after(All|Each)`; variants are in the table. They are not tests.

**Benchmarks:** since Vitest 5, `bench` is a fixture used inside `test()`, no longer a top-level import. `expectTypeOf` is an assertion inside a case.

**Names at run time:**
- Vitest and Bun: `%s %d %i %f %j %o`, `%#` (0-based index), `%$` (1-based index), `$prop`, `$a.b`. Vitest also takes `$0`.
- Jest: `%p`, `$variable`, `$#`.
- Deno: `%` tokens, `$key`.
- Playwright and Mocha: JS template strings.

## Samples
```ts
describe('math', () => { it('adds', () => {}) })
describe(MyClass, () => {})                                   // Vitest: string | Function
it.each([[1, 2]])('add(%i) -> %i', (a, b) => {})
test.for([{ a: 1 }])('uses $a', ({ a }) => {})
test.each`a | b
  ${1} | ${2}`('$a + $b', ({ a, b }) => {})
describe.each(rows)('on %s', (r) => { it('works', () => {}) })
it.skipIf(win)('links', () => {})
test.prop([fc.nat()])('holds', (n) => {})
await t.test('sub', () => {});   await t.step('insert', () => {})
Deno.test({ name: 'reads', fn() {} })
for (const c of cases) it(`handles ${c.id}`, () => {})
```

## Why matching on the call name alone goes wrong
- **Member calls:** `re.test(x)` and `schema.it(` must not match. Require that no `.`, `$` or word character comes before the name, and allow `Deno.test` explicitly.
- **Local meanings:** `function test(...)`, `const it = iter()`, `for (const it of items)`, a `context()` helper (`context.slice(` occurs in this repo), `suite` as a variable.
- **Renamed or wrapped imports:** Mocha documents `import { describe as testCase, it as assertions }`. Playwright users import an extended `test` from a local file, so an allow-list of framework modules would miss real tests.
- **Globals:** Jest, Mocha, Jasmine and Cypress need no import, so an import cannot be required.
- **Calls inside strings:** masking removes them, but the title must then be read from the original text at the same offset.

## Count in this repo
Commit 9461477: 207 tracked files (44 under `fixtures/`); there are no `.test.mts` files. Counted after `maskCode`:

| Form | Count |
|---|---|
| `it(` | 2,126 |
| `describe(` | 366 |
| `it.each` | 36 |
| `it.skipIf` | 16 |
| `describe.skipIf` | 4 |
| `describe.sequential` | 3 |

- That is 2,551 calls. Without masking there are 2,565, so 14 sit in strings or comments.
- Every masked match starts its line, and none sits in a loop or helper block.
- Every title is a quoted string; there are no template or identifier titles.
- All 36 `each` tables use the call form, and many span several lines.
- No title repeats at the same indentation within one file.
- **Six plain titles contain `#`**, which collides with the `file#suite#test` separator. This needs an escape or longest-match rule.

## (1) Construct -> representation

| Construct | Labels | Properties | Nodes |
|---|---|---|---|
| `describe`, `suite`, `context`, `test.describe` | CodeSymbol + TestSuite | `modifiers`, `tags` | One; `contains` its children |
| `it`, `test`, `specify`, `Deno.test` | CodeSymbol + TestCase | `modifiers`, `tags` if literal | One |
| `it.each`, `it.for`, template table | TestCase | `parameterized: true`; `name` is the raw title (`add(%i) -> %i`) | One, not one per row |
| `describe.each`, `describe.for` | TestSuite | `parameterized: true` | One; children once |
| `test.prop` | TestCase | `parameterized: true`, `property: true` | One |
| Case in a loop, template title | TestCase | `dynamicName: true`; raw title including `${...}` | One per call site, parent is the enclosing suite |
| `skipIf(c)`, `runIf(c)`, `todo` | As base | Modifier name only, no evaluation | One |
| `t.test`, `t.step` in a known test | TestCase | `subtest: true` | One; parent is the outer test |
| `describe(MyClass, ...)` | TestSuite | `name: MyClass`, `dynamicName: true` | One |
| `test.step`, hooks, `bench`, `expect`, `Given/When/Then` | None | | None |

One node per source call matches what an annotation above the call can address. Row counts often depend on run-time values, such as `it.each(pairs(KINDS))` here. Repeated titles under one parent need a fixed rule: report the link as ambiguous, or address the first.

## (2) What a regex scanner can recognise

**Reliable:** at statement start (optional `await`), a name from `describe|suite|context|it|test|specify|fit|xit|fdescribe|xdescribe|Deno.test` with known modifiers in any order.
- Skip balanced type arguments, balanced `(...)` or a template table after `each|for|skipIf|runIf|if|todoIf|prop`, then read the first argument as a literal.
- Modifiers must be an allow-list, so `test.extend(`, `test.use(`, `test.step(` and `describe.configure(` are excluded.
- Playwright's in-body `test.skip(cond, 'why')` has no literal first, so it drops out.
- The end line comes from the matching parenthesis, which also covers options before the callback.

**Guards:** accept `test`, `suite` and `context` only if the file matches `.test.`, `.spec.`, `.cy.`, `_test.` or `__tests__/`, or imports a known framework. Skip a name the file declares itself, unless it comes from `<x>.extend(`. Without a callback, accept only `todo` or a node:test/Vitest-style pending case.

**Possible with a little more work:** `import { it as x }` aliases; `const test = base.extend(`; `t.test`/`t.step` when `t` is the enclosing test's first parameter; `Deno.test({ name: '...' })`; literal tags.

**Leave out:**
- Titles that are expressions (`it(scenario.title, ...)`, `'a' + b`): no stable id. A single identifier is acceptable for suites.
- Rows expanded to nodes, and run-time names: they need execution.
- uvu suite handles and `@std` handle-first calls: they need variable tracking, for rare frameworks.
- AVA macros without a title: the title is computed.
- Wrapper functions that call `it` with a parameter as title.
- Anonymous suites: no name to link; attach their children to the outer suite.
- cucumber-js steps: the scenario belongs to the `.feature` file.
