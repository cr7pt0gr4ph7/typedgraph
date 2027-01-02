## ADDED Requirements

### Requirement: Unlink in a table cell
`tg unlink` SHALL remove an edge in an `@tg:` comment in a cell of a Markdown table together with the comment, and SHALL keep the row. It SHALL refuse, with exit 2, a comment that holds other edges too.

#### Scenario: Comment in a cell
- **WHEN** `tg unlink ... --write` names the edge of a comment in a cell
- **THEN** the comment is gone and the rest of the row and file is unchanged
