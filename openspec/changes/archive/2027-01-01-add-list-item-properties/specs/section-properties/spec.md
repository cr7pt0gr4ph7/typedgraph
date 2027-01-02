## MODIFIED Requirements

### Requirement: Properties of requirements and scenarios
A property comment in the part of a spec file that belongs to a requirement, scenario or decision record in a spec file, of any spec framework tg reads, SHALL set properties on that node: the innermost requirement, scenario or decision record whose heading the comment is under, also when a subheading stands in between. A requirement written as a table row SHALL NOT take properties. The main spec's properties SHALL be used while a change modifies the requirement.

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

### Requirement: Properties of requirements in lists
Where a requirement, scenario or criterion in a spec file is a list item, a property comment indented further than the item's marker and before the item ends SHALL set properties on it, the innermost such item first. A comment that is not indented SHALL belong to the heading around the list. In a spec file that is also a note, the section SHALL NOT have the properties of its list items.

#### Scenario: Requirement as a list item
- **WHEN** `- **FR-001**: …` in a Spec Kit spec is followed by an indented `<!-- @tg: {risk: high} -->` and by `- **FR-002**: …`
- **THEN** FR-001 has the property, FR-002 does not, and the text of both is as without the comment

#### Scenario: Criterion as a numbered item
- **WHEN** a numbered acceptance criterion is followed by an indented property comment, and its list by an unindented one
- **THEN** the criterion has the properties of the first and the requirement around it those of the second

#### Scenario: Unindented comment below an item
- **WHEN** a property comment without indentation stands below a list item and no heading around it is a requirement or scenario
- **THEN** `tg check` reports that nothing carries its properties and that it has to be indented

#### Scenario: List item in a note
- **WHEN** a section of a spec file that is also a note has a property comment of its own and a list item that is a requirement with another one
- **THEN** the section has only its own property, and the requirement the other
