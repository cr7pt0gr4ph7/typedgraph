## Why

An edge can be written in any part of a section, in an element, in AsciiDoc and above a piece of code. Properties could only be written directly below a Markdown heading, so an author had to learn a second rule for where `@tg:` works, and code, elements and AsciiDoc sections could not have an owner or an audience at all.

## What Changes

- **One rule.** A `@tg: {key: value}` comment sets properties on the node an edge written in the same place would start at.
- **Docs and specs.** The comment may stand anywhere in a section. Inside an element that is a node it belongs to the element; below a subheading of a requirement or ADR, to the requirement or record.
- **Notes.** Above the first heading of a note it sets properties of the note.
- **Code.** `// @tg: {owner: auth-team}` sets properties on the declaration that follows, or on the file.
- **AsciiDoc.** `// @tg: {…}` and `////` blocks with `@tg` set properties of sections and notes.
- **Checks.** `tg check` and `tg ontology check` cover all of these.

A comment that `tg check` used to report as "not directly below a heading" now sets properties.

Out of scope: requirements written as list items or table rows, which carry no edges either.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `section-properties`: where a comment may stand; properties of elements and of whole notes.
- `tg-annotations`: properties of code.
- `asciidoc-notes`: properties in comments.

## Impact

- Modifies [[openspec:section-properties#Property comment]] and its siblings; adds [[openspec:tg-annotations#Properties of code]] and [[openspec:asciidoc-notes#Properties in comments]].
- lat.md sections: `section-properties`, `cli#Annotations`, `cli#Code layer`, `asciidoc#Metadata hides in comments`, `tests/property-comments`.
- `packages/core`: the comment reader, the docs, spec, AsciiDoc and code parsers, both graph builders, `checkLattice` and the property check. `packages/cli`: `tg check`, `tg ontology check`.
