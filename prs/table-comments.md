---
title: feat(tg): @tg comments in the cells of Markdown tables
head: claude/table-comments
base: main
based_on: claude/section-properties
pr: 110
---
`tg` now reads `@tg:` comments in the cells of Markdown tables. A comment on a line of its own would end the table, so until now a requirement that is a table row could not carry properties:

```markdown
| ID | Requirement | Priority |
| --- | --- | --- |
| R1 | Sessions end after 30 days. <!-- @tg: {risk: high} --> | P0 |
| R2 | Accounts lock after five attempts. | P1 |
```

```
tg cypher "MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text"
```

This finds R1. Its text and priority are the same as without the comment.

## What gets the properties

| Where the table stands | What gets the properties |
| --- | --- |
| In a spec file, in a row that is a requirement (OpenFlow's `requirements.md`) | That requirement, whichever cell the comment is in |
| In a spec file, in any other row | The requirement or scenario around the table; `tg check` reports the comment if there is none |
| In `lat.md/` | The section around the table, or the element with an `id` around it |
| In a note outside the docs folder, also in MDX | The section around the table |

Edges work in cells too, and start where an edge comment in the place of the table would:

```markdown
| Option | Why |
| --- | --- |
| Redis | Fast enough <!-- @tg: motivated_by:: [[constraints#Session limit]] --> |
```

- `tg check` follows the links of these edges, and reports a property comment that is malformed or never closed.
- `tg unlink` removes such an edge with its comment and keeps the row.
- A `|` in a comment is written `\|`, as everywhere in a Markdown table: `[[constraints#Session limit\|limit]]`.
- Comments in code spans and in fenced code are not read, so a table can show the syntax.
- A table needs its delimiter row (`| --- | --- |`). A pipe in ordinary text starts none.

## Not included

**AsciiDoc and HTML tables.** Only Markdown tables are read.

**Comments inside other lines.** Outside tables, a comment still has to start a line:

```markdown
Sessions end after 30 days. <!-- @tg: {risk: high} -->   ← not read
```

**Writing into tables.** `tg link` still adds a visible edge line to the section. In an MDX page, `tg unlink` does not find an edge in a table cell; remove that one by hand.

## Tests

`tg check`, `lat check`, `tg ontology check` and the type check pass. In the test suite 2239 tests pass and 10 are skipped. I did not run other spec tools on files with comments in tables.
