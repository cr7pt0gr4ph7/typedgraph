## 1. Symbols

- [ ] 1.1 Nested Python classes and items in Rust modules, and the first decorator or attribute line of a declaration, annotated `implements` [[openspec:symbol-provider#Symbol discovery]]
- [ ] 1.2 Lookup by the whole path and suffixes for repeated paths, `implements` [[openspec:test-nodes#Links to tests]]

## 2. Test finder

- [ ] 2.1 JavaScript and TypeScript, `implements` [[openspec:test-nodes#Tests in JavaScript and TypeScript]], [[openspec:test-nodes#Names of tests]] and [[openspec:test-nodes#Ambiguous names]]
- [ ] 2.2 Python, `implements` [[openspec:test-nodes#Tests in Python]]
- [ ] 2.3 Go, `implements` [[openspec:test-nodes#Tests in Go]]
- [ ] 2.4 Rust, `implements` [[openspec:test-nodes#Tests in Rust]]
- [ ] 2.5 C, `implements` [[openspec:test-nodes#Tests in C]]
- [ ] 2.6 Properties, `implements` [[openspec:test-nodes#Properties of tests]] and [[openspec:test-nodes#Parametrized tests]]

## 3. Graph and comments

- [ ] 3.1 Labels and `contains` edges in the code layer, `implements` [[openspec:test-nodes#Test labels]] and [[openspec:test-nodes#Nesting of tests]]
- [ ] 3.2 Edges, links and properties of comments above tests, `implements` [[openspec:tg-annotations#Edge source]] and [[openspec:tg-annotations#Properties of code]]
- [ ] 3.3 Built-in types, styles, property check, `Types/code-types.md` and the ontology template

## 4. Readers

- [ ] 4.1 `tg trace`, its HTML report, `tg impact`, `tg context` and `tg review`, `implements` [[openspec:test-nodes#Tests in reports]] and [[openspec:tg-impact#Changed symbols from a diff]]
- [ ] 4.2 The explorer, with a test that hidden tests stay hidden
- [ ] 4.3 The plugin, VS Code and the Graph view

## 5. Tests

- [ ] 5.1 A test for every scenario with `@tg: verifies::` and an `@lat:` reference to `lat.md/tests/test-nodes.md`
- [ ] 5.2 Compare the tests found in this repository with the list Vitest prints, and time `tg cypher --code all` before and after

## 6. Docs

- [ ] 6.1 A lat.md page for test nodes with the decisions and constraints of the design as typed sections, `openspec: [test-nodes]` in its frontmatter; `cli.md`, `section-properties.md` and `code-ontology.md`
- [ ] 6.2 Skills, agent guidance, website examples and the CHANGELOG with the replacement for old queries
- [ ] 6.3 Run `tg check`, `lat check`, `tg ontology check` and `tg trace test-nodes --gaps` and close every gap
