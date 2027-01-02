## MODIFIED Requirements

### Requirement: Properties of requirements and scenarios
A property comment in the part of a spec file that belongs to a requirement, scenario or decision record in a spec file, of any spec framework tg reads, SHALL set properties on that node: the innermost requirement, scenario or decision record whose heading the comment is under, also when a subheading stands in between. The main spec's properties SHALL be used while a change modifies the requirement.

#### Scenario: Requirement with a property
- **WHEN** `### Requirement: Session limit` in an OpenSpec spec is followed by `<!-- @tg: {risk: high} -->` and its text
- **THEN** `MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text` returns the requirement with its text and without the comment

#### Scenario: Scenario and decision record
- **WHEN** a scenario heading and the title of an ADR are each followed by a property comment
- **THEN** the scenario node and the decision node have the properties

#### Scenario: Comment below a subheading
- **WHEN** a property comment stands below `#### Notes` of a requirement, and another below `## Status` of an ADR
- **THEN** the requirement and the decision record have the properties

## ADDED Requirements

### Requirement: Properties in table cells
A property comment in a cell of a Markdown table SHALL be read, whichever cell it is in. In a spec file, where the row is a requirement, the comment SHALL set properties on that requirement and SHALL NOT be part of its text; otherwise it SHALL belong to what a property comment in the place of the table belongs to. `tg check` SHALL report one it cannot read or that nothing carries. A comment inside a code span, or in a line with pipes that is no row of a table, SHALL be left alone.

#### Scenario: Requirement as a table row
- **WHEN** the row `| R1 | Sign in <!-- @tg: {risk: high} --> | P0 |` stands in an OpenFlow `requirements.md`, above a row for R2
- **THEN** R1 has the property, R2 does not, and the text and priority of R1 are as without the comment

#### Scenario: Table in a section
- **WHEN** a section of the docs folder starts with a table that has a property comment in a cell
- **THEN** the section has the properties and its summary does not hold the comment

#### Scenario: Unreadable comment in a cell
- **WHEN** a property comment in a cell has a malformed block, or stands in a row of a spec file that belongs to no requirement
- **THEN** `tg check` reports it with its line and exits 1

#### Scenario: Comment shown in a table
- **WHEN** a cell shows a property comment in a code span, or a fenced block shows the table
- **THEN** it sets no property and is not reported
