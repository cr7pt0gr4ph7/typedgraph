# Proposal

## Why

Some projects name their Markdown files `.markdown` and their AsciiDoc files `.asciidoc`. `tg` skips them without a word, so queries and checks miss them.

## What Changes

- `.markdown` files are read like `.md` notes and `.asciidoc` files like `.adoc` notes, in every command that reads `notes`.
- A folder in `notes`, or a glob without an extension, takes both in. An upgrade can bring findings for such files below a listed folder; `!docs/**/*.markdown` takes them out. `.mdx` still needs its own entry.
- A link without an extension finds these files. Two spellings of one name in a folder are reported as ambiguous.
- `.asciidoc` files are no longer scanned for code annotations, as `.adoc` files are not. `.markdown` files still are.
- `tg init` proposes `.asciidoc` files as it does `.adoc` ones.

## Capabilities

### New Capabilities

### Modified Capabilities
- `tg-cli`: adds both extensions, their links, and what is scanned.
- `asciidoc-notes`: a link that ends in `.adoc` may find an `.asciidoc` file.

## Impact

`packages/core` (table of note extensions, link resolver, parsers, section index), `packages/cli` (project, checks, roles, impact, review, init), `spec/tg-config.schema.json`. The docs folder stays `.md` only. The Obsidian plugin, the VS Code extension, the sidecar, `tg validate` and `tg sync` read the same files as before.

Binds: [[cli#Markdown notes]], [[cli#Compatibility contract]], [[openspec:tg-cli#Markdown notes outside the docs folder]].
