## Why

An `@tg:` comment is read only where it starts a line. In a Markdown table a line of its own ends the table, so a requirement that is a table row, as OpenFlow writes them, could not carry properties, and a comment in a cell was ignored without a word.

## What Changes

- **Comments in cells.** `tg` reads `@tg:` comments in the cells of Markdown tables, with properties or an edge.
- **Requirements in rows.** In a spec file, properties in a row that is a requirement belong to that requirement. Everywhere else, properties and edges in a table belong to what an edge line in the place of the table would start at.
- **Requirement text.** The comments stay out of the text of a requirement, a section's summary and an element.
- **Writing.** `tg unlink` removes the comment of such an edge and keeps the row.

Out of scope: tables in AsciiDoc and HTML; `tg link` writing into a table.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `section-properties`: properties in table cells, and of requirements in rows.
- `edge-parsing`: edges in table cells.
- `tg-write`: removing such an edge.

## Impact

- Adds [[openspec:section-properties#Properties in table cells]], [[openspec:edge-parsing#Edges in table cells]] and [[openspec:tg-write#Unlink in a table cell]]; modifies [[openspec:section-properties#Properties of requirements and scenarios]].
- lat.md sections: `edge-syntax#Comments in tables`, `section-properties#Same owner as an edge`, and the tests.
- `packages/core`: `parseEdges`, the comment reader, the docs and spec parsers. `packages/cli`: `tg unlink`.
