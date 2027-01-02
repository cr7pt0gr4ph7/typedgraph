## ADDED Requirements

### Requirement: Edges in table cells
An edge in an `@tg:` comment in a cell of a Markdown table SHALL be read like one in an `@tg:` comment in the place of the table, with the same source, and with `\|` in it read as `|`. A table is a header row with a delimiter row below it and the lines up to a blank line or another block. A comment in a code span or in fenced code SHALL hold no edge, and neither SHALL any other comment.

#### Scenario: Edge in a cell
- **WHEN** a cell of a table in a section has the comment `<!-- @tg: motivated_by:: [[constraints#Session limit]] {since: "2.3"} -->`
- **THEN** the section has that edge with its property, and `tg check` reports a target that does not exist once, at the line of the row

#### Scenario: Edge shown in a table
- **WHEN** such a comment stands in a code span of a cell, in a table inside fenced code or in a line with a pipe that belongs to no table
- **THEN** it is no edge
