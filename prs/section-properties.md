---
title: feat(tg): properties on sections and requirements in a comment
head: claude/section-properties
base: main
pr: 109
---
A single section, requirement, element or function can now carry properties of its own, in a `@tg:` comment:

```markdown
## Staying signed in
<!-- @tg: {audience: admins, owner: docs-team} -->

Sessions stay open for 30 days.
```

GitHub does not show the comment. `tg` reads it as properties of that section:

```
tg cypher "MATCH (s {audience: 'admins'}) RETURN s.title, s.owner"
```

## Where it works

A property comment works wherever `@tg:` can hold an edge, and belongs to whatever an edge in the same place would start at:

| Where the comment stands | What gets the properties |
| --- | --- |
| In a section of `lat.md/`, directly below the heading or further down | That section |
| In a spec file, below a requirement, scenario or decision record, also below a subheading such as `## Status` | That requirement, scenario or record |
| In a spec file, indented below a requirement, scenario or criterion that is a list item, such as Spec Kit's `FR-001` | That requirement, scenario or criterion |
| Inside an element with an `id`, such as `<option id="redis">`, or one the ontology makes a node | The element |
| In a section of a note outside the docs folder (`notes` in `.tg/config.json`) | A `Section` node its note `contains` |
| Above the first heading of such a note | The note |
| In an MDX note: `{/* @tg: {audience: admins} */}` | The section around it, or the note, as in Markdown |
| In code: `// @tg: {owner: auth-team}` | The declaration that follows within three lines, else the file |
| In AsciiDoc: `// @tg: {audience: admins}`, or a `////` block that starts with `@tg` | The next section if nothing but blank lines, attributes or comments come first, else the section around it, else the note |

```ts
// @tg: {owner: auth-team, risk: high}
// @tg: implements:: [[decisions#Short-lived access tokens]]
export function refresh() {}
```

```
tg cypher --code annotated "MATCH (c:CodeSymbol {owner: 'auth-team'}) RETURN c.symbol, c.risk"
```

For a requirement that is a list item, the indentation decides:

```markdown
- **FR-001**: The system MUST end sessions after 30 days.
  <!-- @tg: {risk: high} -->
- **FR-002**: The system MUST lock accounts after five attempts.
```

Here FR-001 has the property. Without the indentation the comment ends the list, as in Markdown, and belongs to the heading around it. If that heading is no requirement, `tg check` reports the comment and says to indent it.

- Properties and edges go in separate comments. Edges in Markdown comments came with #77.
- Several comments add up, and the last value of a property wins. A comment may span lines, except in code.
- A comment is never part of a section's summary, a requirement's text or an element's text. All other comments, `<!-- tg:evidence` included, are read as before, and a property comment in a fenced code block is never read.
- A note's section does not get the note's type, so `MATCH (g:Guide)` finds the same notes as before, and links to the section still end at the note.
- A section of an MDX note that also holds an annotation is one node with its properties and its edges, labelled both `CodeSymbol` and `Section`.
- A comment above a test sets properties on the test file, since a test is not a declaration. `tg check --verbose` says so.

## Declaring the properties

A section's type declares its properties in `Types/`, as today. Properties declared for the type `Section` are allowed on every section, requirement and scenario:

```yaml
schemas:
  Section:
    properties:
      audience: {values: [admins, all]}
```

Several schema notes may each add properties to `Section`, so a project can do this next to a bundled ontology. Any other type declared twice is still reported as a duplicate. Properties of elements, functions and source files are declared for `Element`, `CodeSymbol` and `CodeFile` (or the element's own type), not for `Section`. The bundled ontology declares the last two, so a project adds its own properties there. The TGS 0.8 draft covers the merged `Section` and property comments in AsciiDoc.

## Checks

- **`tg check`** reports a comment that is malformed, never closed, or that nothing can carry: above the first heading of a docs file, or in a part of a spec file without a requirement. It also reports one that sets a name `tg` derives itself, such as `title`, `file`, `text` or `status`; the derived value stays. Frontmatter and the attributes of an element win in the same way.
- **`tg ontology check`** reports properties that the ontology does not declare for what carries them, values that are not allowed, and lists where one value is expected. It judges only properties written in these comments, not frontmatter, and does not report missing required ones.

## Other tools reading the files

- **OpenSpec 2.5.0** (run): `validate --strict` passes, and `archive` keeps the comment on untouched, added, modified and renamed requirements. A MODIFIED delta has to repeat the comment, because it replaces the whole requirement. `show --json` includes the comment in the requirement's text, and `validate` counts it toward its 500-character warning and accepts a MUST or SHALL inside it.
- **GSD 1.42.3** (run): its commands give the same results, also with a comment below a list item. In a decision record, put the comment below the title: GSD's ADR parser reads a comment below `## Status` as the status, so a superseded record would no longer be rejected.
- **Spec Kit 1.5.1, log4brains 1.1.0, adr-log 2.2.0, adr-tools 2.0.4** (run): same results with and without the comment. log4brains does not show it on the page, but its search index contains it.
- **cc-sdd, BMAD, OpenFlow** (not run): cc-sdd and the BMAD installer have no command that reads a requirements file, and no installable OpenFlow tool was found. `tg` itself reads these formats the same with and without the comment.

## Not included

**Comments in tables.** A comment inside a table row is not read here. That comes with a follow-up pull request:

```markdown
| ID | Requirement |
| --- | --- |
| R1 | Sessions end after 30 days. <!-- @tg: {risk: high} --> |
```

**MDX pages that are not notes, and parts of a page.** A property comment in an `.mdx` file that no `notes` entry names is not read or reported. In a note, a comment above a component or an `export` belongs to the section around it, while an edge there can belong to the component:

```mdx
## Sign in

{/* @tg: {owner: auth-team} */}
<LoginForm id="form" />
```

Here the section "Sign in" has the property, not `LoginForm`.

**Sections in the Obsidian plugin and the sidecar.** Their graphs of a whole vault have one node per note. They read the properties of the note, but not those of its sections:

```markdown
<!-- Read by `tg`, the plugin and the sidecar -->
<!-- @tg: {audience: all} -->

# Guide

## Admin settings
<!-- Read by `tg` only -->
<!-- @tg: {audience: admins} -->
```

```cypher
// Finds "Admin settings" with `tg cypher`, and nothing in the plugin or the sidecar
MATCH (s:Section {audience: 'admins'}) RETURN s.title
```

## Tests

`tg check`, `lat check`, `tg ontology check` and the type check pass. In the test suite 2231 tests pass and 10 are skipped.
