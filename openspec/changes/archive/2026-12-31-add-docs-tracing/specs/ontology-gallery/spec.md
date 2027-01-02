## ADDED Requirements

### Requirement: Docs ontology
The gallery SHALL have a `docs` ontology, built on `code`, that declares the edge type `describes` from `Section` or `Element` to `Requirement` with the properties `confidence` (`full` or `partial`), `note`, `reviewed` and `reviewed_code`, and for every section, requirement and scenario the property `docs` with the values `required` and `omit`.

#### Scenario: Undocumented requirement found
- **WHEN** the README's query runs over the ontology's examples
- **THEN** it returns the one requirement that no example note describes

#### Scenario: Docs ontology in a project
- **WHEN** a project with the code ontology adds `docs-types.md` and a lat.md section describes an OpenSpec requirement
- **THEN** `tg ontology check` accepts the edge, and reports one whose `confidence` is not declared and a `docs` property that is neither `required` nor `omit`
