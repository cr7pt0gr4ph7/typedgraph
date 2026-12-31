# Proposal

## Why

Sphinx sites and most Python projects write their documentation in reStructuredText. `tg` cannot read those files as notes, so queries and checks miss the whole site.

## What Changes

- `notes` reads `.rst` files when an entry ends in `.rst`, such as `docs/**/*.{md,rst}`, in every command that reads notes. A folder in `notes` keeps its meaning.
- Sections come from underlined titles, and edge lines are written as in Markdown: `- motivated_by:: [[limits]] {since: "2.3"}`.
- Properties are fields before the title: `:type: Decision`. Sphinx hides them from the page.
- `:doc:`, `:ref:` and `toctree` entries are links, in prose and as the target of an edge line.
- Code, directives and comments never make a heading or an edge.
- `.. @tg: implements:: [[x]]` is read as an annotation in `.rst` files. In a note it is also an edge that the page does not show, as `<!-- @tg: … -->` is in Markdown.

## Capabilities

### New Capabilities

### Modified Capabilities
- `tg-cli`: adds reStructuredText notes, their properties and their links.
- `tg-annotations`: reads `@tg:` in reStructuredText comments.
- `tg-roles`: redacts `:doc:`, `:ref:` and `toctree` links to hidden notes.

## Impact

`packages/core` (note reader, link resolver, section index, search, annotations), `packages/cli` (project, checks, roles), `spec/tg-config.schema.json`. Existing configs read the same files as before. The docs folder stays Markdown-only. The Obsidian plugin, the VS Code extension and the sidecar do not index `.rst`, and `tg init` does not propose it.

Binds: [[cli#Markdown notes]], [[cli#Code files]], [[mdx#Converted before reading]].
