## 1. Ontology

- [x] 1.1 `ontologies/docs` with `describes`, examples and README; gallery tests, website card

## 2. Fingerprints and trace

- [x] 2.1 The whole text of a requirement, current and pending, in the spec index
- [x] 2.2 `describes` edges in the trace, its HTML and `tg review`; `--undocumented`

## 3. Drift, impact and confirm

- [x] 3.1 `doc-requirement-changed`, `doc-code-changed` and `doc-requirement-missing` in `tg drift`
- [x] 3.2 Documentation a change affects or removes in `tg impact`, with `--docs`
- [x] 3.3 `tg confirm` and `tg_confirm`

## 4. Marks and hidden edges

- [x] 4.1 `docs: required` and `docs: omit` in the trace and as `doc-missing` in `tg drift`
- [x] 4.2 `tg confirm` also writes to an edge in an `@tg:` comment
- [x] 4.3 `describes` edges of a note start at their section
- [x] 4.4 `docs` globs in `.tg/config.json`, with the warnings of `tg check`
- [x] 4.5 Errors for intent taken from the user documentation

## 5. Tests and docs

- [x] 5.1 A test for every scenario
- [x] 5.2 Skills, `lat.md/`, README, website reference and CHANGELOG
