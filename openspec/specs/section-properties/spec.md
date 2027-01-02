# section-properties Specification

## Purpose

Lets a single section, requirement or scenario carry properties, written in an HTML comment below its heading, that queries can read and the ontology can check.

## Requirements

### Requirement: Property comment
An HTML comment of the form `<!-- @tg: {key: value, ...} -->` that starts a line SHALL set the properties of the block, written as on a typed edge, on the node an edge line in its place would start at: the element node around it, else the section around it, else the note. A comment MAY span several lines; several comments of one node SHALL add up, and the last value of a property SHALL win. The comment SHALL NOT be part of the section's summary or a requirement's text, and text on the line after it SHALL be read. Comments inside fenced code and all other comments SHALL be read as without this feature.

#### Scenario: Paragraph right after the comment
- **WHEN** a section has a property comment below its heading and its leading paragraph on the next line
- **THEN** the section has the properties, its summary is that paragraph and links in the paragraph are checked

#### Scenario: Several lines and comments
- **WHEN** a heading is followed by a property comment over several lines and a second one that sets one property again
- **THEN** the section has the properties of both, with the second value for the repeated one

#### Scenario: Comment further down
- **WHEN** a section has a property comment after its second paragraph, and a subsection has another one
- **THEN** each comment sets properties on the innermost section around it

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
A property tg derives for the node, such as `title`, `file`, `summary`, `text` or `status`, SHALL keep its derived value when a comment sets the same name, and `tg check` SHALL report the comment. The same SHALL hold for an attribute an element has and for a property a note has at its top.

#### Scenario: Comment sets a derived property
- **WHEN** a section's comment is `<!-- @tg: {title: Other, owner: docs-team} -->`
- **THEN** the node's `title` is the heading, `owner` is set, and `tg check` names `title`

### Requirement: Property comment findings
`tg check` SHALL report, with file and line, a property comment that is malformed, never closed, above the first heading of a docs file, followed by text on its last line, or in a part of a spec file that belongs to no requirement, scenario or decision record. In a spec file that is also a note, those parts SHALL be sections of the note.

#### Scenario: Misplaced or malformed comment
- **WHEN** a docs file has one property comment between its frontmatter and its title and another with an unclosed block
- **THEN** `tg check` reports both with their lines and exits 1

#### Scenario: Heading that is no requirement
- **WHEN** `## Purpose` in an OpenSpec spec is followed by a property comment
- **THEN** `tg check` reports that nothing carries its properties

### Requirement: Ontology check of section properties
`tg ontology check` SHALL report each property set by a comment that is declared neither for the section's types, their supertypes nor `Section`, each value outside the declared `values`, and each list for a property not declared `many`. The types of a note's section SHALL be those of the note. Properties of an element, a whole note, a declaration in code (`CodeSymbol`) or a source file (`CodeFile`) SHALL be checked against the types of that node only, not against `Section`. A declaration for the section's own type SHALL win over one for `Section`. When none of the types is declared, nothing SHALL be reported. Properties tg derives and missing required properties SHALL NOT be reported.

#### Scenario: Property not declared
- **WHEN** a section of a `Decision` file sets `ownr` and `Decision` declares `owner`
- **THEN** the check reports `ownr` as undeclared, lists `owner` and exits 1

#### Scenario: Value not allowed
- **WHEN** a requirement sets `risk: huge`, or a list, and `Requirement` declares `risk` with the values `low` and `high`
- **THEN** the check reports the value or the list

#### Scenario: No declaration
- **WHEN** a section's comment sets a property and neither its type nor `Section` is declared
- **THEN** the check reports nothing for it

#### Scenario: Element and code
- **WHEN** the ontology declares `owner` for `Element` and for `CodeSymbol`, and a comment in an element and one above a function set `ownr`
- **THEN** the check reports both, with file and line

### Requirement: Properties for any section
Properties a schema note declares for the type `Section` SHALL be allowed on every section, requirement, scenario and decision record, whatever its type. When several schema notes declare `Section` with only properties and a description, their properties SHALL be merged; a property declared by more than one SHALL keep its first declaration, by path of the note, and be reported as declared twice.

#### Scenario: Section property on a requirement
- **WHEN** a schema note declares `Section` with the property `audience`, and a requirement sets it
- **THEN** `tg ontology check` accepts it

#### Scenario: Two schema notes declare Section
- **WHEN** `Types/A.md` declares `Section` with `audience` and `Types/B.md` with `audience` and `owner`
- **THEN** both properties are allowed, and a diagnostic names `audience` as declared twice

### Requirement: Properties of elements
A property comment inside an element that is a node SHALL set properties on that node, the innermost one when several are nested. Inside an element that is no node it SHALL belong to the section, requirement or note around it. The comment SHALL NOT be part of the element's text.

#### Scenario: Element with an id
- **WHEN** `<option id="redis" outcome="rejected">` holds `<!-- @tg: {owner: x, outcome: chosen} -->`
- **THEN** the element's node has `owner` and keeps `outcome: rejected`, its section has neither, and `tg check` names `outcome`

#### Scenario: Element the ontology makes a node
- **WHEN** a `<risk>` element without an `id` holds a property comment
- **THEN** the element's node has the property when the ontology declares `risk` with `node: true`, and the section has it otherwise

### Requirement: Properties of whole notes
A property comment above the first heading of a Markdown note outside the docs folder SHALL set properties on the note. A property of the frontmatter SHALL win over one of a comment, and the comment SHALL NOT set the note's type, title or path, or the ends of an edge note.

#### Scenario: Comment at the top of a note
- **WHEN** a note with `lang: en` in its frontmatter has `<!-- @tg: {audience: all, lang: de} -->` above its title
- **THEN** the note has `audience: all` and `lang: en`, and `tg check` names `lang`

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

### Requirement: Properties in MDX notes
In an MDX note a comment `{/* @tg: {key: value, ...} */}` SHALL set the properties a comment in the same place of a Markdown note sets, on the note or on the section around it, and `tg check` SHALL report it in the same cases. A section that also has a node from a code annotation SHALL be that one node, with its properties and both labels, `CodeSymbol` and `Section`.

#### Scenario: Comments of an MDX note
- **WHEN** an MDX note has `{/* @tg: {owner: docs-team} */}` above its title and `{/* @tg: {audience: admins} */}` below `## Sign in`
- **THEN** the note has `owner: docs-team`, its section `Sign in` is a `Section` node with `audience: admins`, and `tg check` reports an unreadable comment with its line

#### Scenario: Section with properties and an annotation
- **WHEN** the section `Sign in` also holds `{/* @tg: implements:: [[reqs#Lockout]] */}` and the code layer is on
- **THEN** `MATCH (s:Section {audience: 'admins'})-[:implements]->(r) RETURN r.title` finds `Lockout`, and the page contains one node for the section
