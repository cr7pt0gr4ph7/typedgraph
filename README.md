# Context for test nodes: how test frameworks declare tests

Research behind the OpenSpec change `add-test-nodes` (branch `claude/test-nodes`), which makes tests and test suites nodes of the `tg` graph. Four subagents wrote these reports on 2027-01-02, one per file.

- [JavaScript and TypeScript](javascript-typescript.md): Vitest, Jest, Mocha, Jasmine, `node:test`, Playwright, Cypress, AVA, tap, uvu, Bun, Deno, fast-check, cucumber-js
- [Python](python.md): pytest, unittest, ddt, parameterized, nose2, Hypothesis, doctest, behave, pytest-bdd, ward
- [Go, Rust and C](go-rust-c.md): `testing`, testify, Ginkgo; `#[test]`, rstest, test-case, proptest, quickcheck; Unity, CMocka, Check, Criterion, cgreen, kselftest, KUnit
- [Shared models](shared-models.md): JUnit Platform, VS Code, TAP, CTRF, Allure, Gherkin, jQAssistant, CodeQL and others

The reports are unedited, apart from an added title and paths made relative to the repository. Their statements about `tg` refer to commit 9461477. Their proposals are input, not decisions: where they differ from the change's `design.md`, the design holds.
