## Why

Frontmatter gives a whole file its properties, but nothing gives a single section or requirement one. Facts such as the audience or the owner of a section can only be written as prose, where no query finds them and no check covers them.

## What Changes

- **Property comments.** `<!-- @tg: {audience: admins, owner: docs-team} -->` directly below a heading sets properties on that section. Rendered Markdown does not show it.
- **Docs, specs and notes.** The comment works on sections in `lat.md/`, on requirements, scenarios and decision records in spec files, and on sections of Markdown notes outside the docs folder. A section of a note that has properties becomes a `Section` node the note `contains`; the note's own node is unchanged.
- **No leaks.** The comment is not part of a section's summary or a requirement's text, and the paragraph right after it is read.
- **Checks.** `tg check` reports a comment it cannot read or that belongs to no section. `tg ontology check` reports properties the ontology does not declare for the section's type, and values it does not allow.
- **`Section` in schema notes.** Properties declared for `Section` may be set on every section, requirement and scenario. Several schema notes may each add some.

Out of scope: edges in comments, sections of AsciiDoc notes, whole-vault graphs of the Obsidian plugin and the sidecar.

## Capabilities

### New Capabilities

- `section-properties`: properties of sections, requirements and scenarios written in a comment below the heading.

### Modified Capabilities

- `schema-notes`: declarations of `Section` in several schema notes are merged.

## Impact

- Adds [[openspec:section-properties#Property comment]] and its siblings; modifies [[openspec:schema-notes#Duplicate type declarations]].
- lat.md sections: `cli#Markdown notes`, `graph-model#Schema notes`, `edge-syntax`, and a new `section-properties.md`.
- Bound by `cli#Compatibility contract`: `lat check` has to accept a file with such comments.
- `packages/core`: a comment reader, the docs and spec parsers, the graph builder, `checkLattice` and a property check. `packages/cli`: `tg check`, `tg ontology check`, `tg link`, roles.
