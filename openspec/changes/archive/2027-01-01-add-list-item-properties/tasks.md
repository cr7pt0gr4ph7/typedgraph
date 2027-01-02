## 1. Core

- [x] 1.1 The list items around a comment, and their requirements, annotated `implements` [[openspec:section-properties#Properties of requirements in lists]]
- [x] 1.2 Sections of a spec file that is also a note keep only the properties that belong to no requirement

## 2. Tests

- [x] 2.1 A test for every new scenario with `@tg: verifies::` and an `@lat:` reference to `lat.md/tests/property-comments.md`

## 3. Docs

- [x] 3.1 `lat.md/section-properties.md`, agent guidance and the CHANGELOG
- [x] 3.2 Run `tg check`, `lat check`, `tg ontology check` and `tg trace section-properties --gaps`
