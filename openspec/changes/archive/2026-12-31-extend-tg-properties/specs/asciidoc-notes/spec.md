## ADDED Requirements

### Requirement: Properties in comments
A property block in place of an edge line, in a `// @tg:` comment or in a `////` block that starts with `@tg`, SHALL set its properties on the section the comment belongs to, found as for an edge, or on the note when the comment stands before the first section. In a `////` block it MAY span several lines and stand next to edge lines. A section with properties SHALL be a `Section` node the note contains, as in a Markdown note. A property of the note's leading block or `:tg-*:` attributes SHALL win over one of a comment. `tg check` SHALL report a block it cannot read and a property that is not used.

#### Scenario: Sections and the note
- **WHEN** a note of type `Guide` has `// @tg: {audience: all}` below its title and `// @tg: {audience: admins}` above `== Setup`
- **THEN** `MATCH (:Guide {audience: 'all'})-[:contains]->(s:Section {audience: 'admins'}) RETURN s.title` returns `Setup`

#### Scenario: Comment that cannot be read
- **WHEN** a comment has an unclosed block, and a listing block holds the text of a property comment
- **THEN** `tg check` reports the first with its line and not the second
