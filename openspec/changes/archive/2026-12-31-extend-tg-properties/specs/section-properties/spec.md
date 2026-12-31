## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Properties of requirements and scenarios
A property comment in the part of a spec file that belongs to a requirement, scenario or decision record in a spec file, of any spec framework tg reads, SHALL set properties on that node: the innermost requirement, scenario or decision record whose heading the comment is under, also when a subheading stands in between. A requirement or criterion written as a list item or table row has no heading and SHALL NOT take properties. The main spec's properties SHALL be used while a change modifies the requirement.

#### Scenario: Requirement with a property
- **WHEN** `### Requirement: Session limit` in an OpenSpec spec is followed by `<!-- @tg: {risk: high} -->` and its text
- **THEN** `MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text` returns the requirement with its text and without the comment

#### Scenario: Scenario and decision record
- **WHEN** a scenario heading and the title of an ADR are each followed by a property comment
- **THEN** the scenario node and the decision node have the properties

#### Scenario: Comment below a subheading
- **WHEN** a property comment stands below `#### Notes` of a requirement, and another below `## Status` of an ADR
- **THEN** the requirement and the decision record have the properties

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
