# section-properties Specification

## Purpose

Lets a single section, requirement or scenario carry properties, written in an HTML comment below its heading, that queries can read and the ontology can check.

## Requirements

### Requirement: Property comment
An HTML comment of the form `<!-- @tg: {key: value, ...} -->` directly below a heading SHALL set the properties of the block, written as on a typed edge, on the section of that heading. Only blank lines and other comments MAY stand between the heading and the comment. A comment MAY span several lines; several comments below one heading SHALL add up, and the last value of a property SHALL win. The comment SHALL NOT be part of the section's summary or a requirement's text, and text on the line after it SHALL be read. Comments inside fenced code and all other comments SHALL be read as without this feature.

#### Scenario: Paragraph right after the comment
- **WHEN** a section has a property comment below its heading and its leading paragraph on the next line
- **THEN** the section has the properties, its summary is that paragraph and links in the paragraph are checked

#### Scenario: Several lines and comments
- **WHEN** a heading is followed by a property comment over several lines and a second one that sets one property again
- **THEN** the section has the properties of both, with the second value for the repeated one

#### Scenario: Other comments
- **WHEN** a file holds a property comment inside fenced code, a `<!-- tg:evidence` comment and a comment `@tg:` followed by something other than a block
- **THEN** none of them sets a property or is reported

### Requirement: Properties of docs sections
Properties of a section in the docs folder SHALL be properties of its node, for queries and for roles.

#### Scenario: Query by section property
- **WHEN** the section `Staying signed in` has the comment `<!-- @tg: {audience: admins} -->`
- **THEN** `MATCH (s:Section {audience: 'admins'}) RETURN s.title` returns `Staying signed in`

#### Scenario: Edge line added below the comment
- **WHEN** `tg link` adds an edge to a section that has nothing but a property comment
- **THEN** the edge line is written below the comment, and the section keeps its properties

### Requirement: Properties of requirements and scenarios
A property comment below the heading of a requirement, scenario or decision record in a spec file, of any spec framework tg reads, SHALL set properties on that node. A requirement or criterion written as a list item or table row has no heading and SHALL NOT take properties. The main spec's properties SHALL be used while a change modifies the requirement.

#### Scenario: Requirement with a property
- **WHEN** `### Requirement: Session limit` in an OpenSpec spec is followed by `<!-- @tg: {risk: high} -->` and its text
- **THEN** `MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text` returns the requirement with its text and without the comment

#### Scenario: Scenario and decision record
- **WHEN** a scenario heading and the title of an ADR are each followed by a property comment
- **THEN** the scenario node and the decision node have the properties

### Requirement: Properties of note sections
A section with properties in a Markdown note outside the docs folder SHALL be a node with the label `Section`, the section's id and the properties a docs section has, joined to the note by a `contains` edge. It SHALL NOT carry the note's type. The note's own node, its edges and links that name one of its sections SHALL stay as they are without the comment. A role SHALL see such a section when it sees the note or selects the section; selecting the section SHALL NOT show the rest of the note.

#### Scenario: Section of a note
- **WHEN** `docs/guide.md` of type `Guide` has a section with `<!-- @tg: {audience: admins} -->`
- **THEN** `MATCH (g:Guide)-[:contains]->(s:Section {audience: 'admins'}) RETURN s.title` returns that section

#### Scenario: Whole notes unchanged
- **WHEN** a section of a note gets a property comment and another note links to that section
- **THEN** `MATCH (g:Guide) RETURN g.title` returns the same notes and the link still ends at the note

#### Scenario: Role that selects a note section
- **WHEN** a role selects only the section with `audience: admins`
- **THEN** it reads that section and not the rest of the note

### Requirement: Derived properties win
A property tg derives for the node, such as `title`, `file`, `summary`, `text` or `status`, SHALL keep its derived value when a comment sets the same name, and `tg check` SHALL report the comment.

#### Scenario: Comment sets a derived property
- **WHEN** a section's comment is `<!-- @tg: {title: Other, owner: docs-team} -->`
- **THEN** the node's `title` is the heading, `owner` is set, and `tg check` names `title`

### Requirement: Property comment findings
`tg check` SHALL report, with file and line, a property comment that is malformed, never closed, not directly below a heading, followed by text on its last line, or below a heading of a spec file that is no requirement, scenario or decision record. In a spec file that is also a note, those other headings SHALL be sections of the note.

#### Scenario: Misplaced or malformed comment
- **WHEN** one property comment stands below a paragraph and another has an unclosed block
- **THEN** `tg check` reports both with their lines and exits 1

#### Scenario: Heading that is no requirement
- **WHEN** `## Purpose` in an OpenSpec spec is followed by a property comment
- **THEN** `tg check` reports that nothing carries its properties

### Requirement: Ontology check of section properties
`tg ontology check` SHALL report each property set by a comment that is declared neither for the section's types, their supertypes nor `Section`, each value outside the declared `values`, and each list for a property not declared `many`. The types of a note's section SHALL be those of the note. A declaration for the section's own type SHALL win over one for `Section`. When none of the types is declared, nothing SHALL be reported. Properties tg derives and missing required properties SHALL NOT be reported.

#### Scenario: Property not declared
- **WHEN** a section of a `Decision` file sets `ownr` and `Decision` declares `owner`
- **THEN** the check reports `ownr` as undeclared, lists `owner` and exits 1

#### Scenario: Value not allowed
- **WHEN** a requirement sets `risk: huge`, or a list, and `Requirement` declares `risk` with the values `low` and `high`
- **THEN** the check reports the value or the list

#### Scenario: No declaration
- **WHEN** a section's comment sets a property and neither its type nor `Section` is declared
- **THEN** the check reports nothing for it

### Requirement: Properties for any section
Properties a schema note declares for the type `Section` SHALL be allowed on every section, requirement, scenario and decision record, whatever its type. When several schema notes declare `Section` with only properties and a description, their properties SHALL be merged; a property declared by more than one SHALL keep its first declaration, by path of the note, and be reported as declared twice.

#### Scenario: Section property on a requirement
- **WHEN** a schema note declares `Section` with the property `audience`, and a requirement sets it
- **THEN** `tg ontology check` accepts it

#### Scenario: Two schema notes declare Section
- **WHEN** `Types/A.md` declares `Section` with `audience` and `Types/B.md` with `audience` and `owner`
- **THEN** both properties are allowed, and a diagnostic names `audience` as declared twice
