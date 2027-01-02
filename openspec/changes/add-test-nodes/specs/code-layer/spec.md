## MODIFIED Requirements

### Requirement: Contains edges
The system SHALL add `contains` edges from a file to its top-level symbols and from a class, module, suite or test to what is declared directly in it, and SHALL include everything around a symbol whenever the symbol is included.

#### Scenario: Annotated method
- **WHEN** only the method `Auth#login` is annotated and the code mode is `annotated`
- **THEN** the graph has `CodeFile` → `Auth` → `login` connected by `contains` edges
