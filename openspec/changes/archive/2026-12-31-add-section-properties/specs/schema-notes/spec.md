## MODIFIED Requirements

### Requirement: Duplicate type declarations
The system SHALL report a diagnostic naming both notes when the same type or edge type is declared in more than one place, and SHALL use the declaration from the note whose path sorts first. Declarations of the built-in type `Section` that hold only properties and a description are the exception: they SHALL be merged as [[openspec:section-properties#Properties for any section]] describes.

#### Scenario: Type declared twice
- **WHEN** `Types/A.md` and `Types/B.md` both declare `Person` under `schemas:`
- **THEN** the schema from `Types/A.md` is used and a diagnostic names both notes
