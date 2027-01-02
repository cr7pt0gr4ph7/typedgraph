## 1. Core

- [x] 1.1 Comment reader, used by the docs, note and spec parsers, annotated `implements` [[openspec:section-properties#Property comment]] and [[openspec:section-properties#Derived properties win]]
- [x] 1.2 Graph: properties on sections, requirements and scenarios; nodes for note sections
- [x] 1.3 `checkLattice` findings and the ontology check of section properties
- [x] 1.4 Merge `Section` declarations; note it in the TGS 0.8 draft
- [x] 1.5 `tg link` writes below the comment

## 2. CLI

- [x] 2.1 `tg check`, `tg ontology check` and the checks before a write
- [x] 2.2 Roles: visibility and text of note sections

## 3. Tests

- [x] 3.1 A test for every scenario with `@tg: verifies::` and an `@lat:` reference to `lat.md/tests/property-comments.md`

## 4. Docs

- [x] 4.1 `lat.md/section-properties.md` with the decisions as typed sections; links from `cli.md`, `edge-syntax.md` and `graph-model.md`
- [x] 4.2 Agent guidance (`agents.md`, the `tg-docs` skill) and the CHANGELOG
- [x] 4.3 Run `tg check`, `lat check`, `tg ontology check` and `tg trace section-properties --gaps`
