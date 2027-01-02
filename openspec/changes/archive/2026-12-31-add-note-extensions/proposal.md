# Proposal

## Why

Some projects name their Markdown files `.markdown` and their AsciiDoc files `.asciidoc`. `tg` skips them without a word, so queries and checks miss them. So do Obsidian, VS Code and the sidecar.

## What Changes

- `.markdown` files are read like `.md` notes and `.asciidoc` files like `.adoc` notes, in every command that reads `notes`, in Obsidian, VS Code and the sidecar, and in `tg validate` and `tg sync`. The settings that turn `.adoc` off cover `.asciidoc`.
- A folder in `notes`, or a glob without an extension, takes both in. An upgrade can bring findings for such files below a listed folder; `!docs/**/*.markdown` takes them out. `.mdx` still needs its own entry.
- A link without an extension finds these files. Two spellings of one name in a folder are reported as ambiguous.
- `.asciidoc` files are no longer scanned for code annotations, as `.adoc` files are not. `.markdown` files still are.
- `tg init` proposes `.asciidoc` files as it does `.adoc` ones.

## Capabilities

### New Capabilities

### Modified Capabilities
- `tg-cli`: adds both extensions, their links, and what is scanned.
- `asciidoc-notes`: hosts index `.asciidoc`, a link that ends in `.adoc` may find one, and a template of that name makes one.
- `node-vault-loader`: lists both.
- `schema-notes`: missing inverse ends are written into `.markdown` notes, and a schema note of that name gets a warning.
- `tg-validate`: the code of that warning.
- `lat-vault-integration`: exports write `.markdown` notes as `.md`.

## Impact

`packages/core` (table of note extensions, link resolver, parsers, section index), `packages/cli` (project, checks, roles, impact, review, init), `packages/node-vault`, `packages/plugin`, `packages/vscode`, `packages/sidecar`, `spec/tg-config.schema.json`. The docs folder, schema notes and spec files stay `.md` only.

Binds: [[cli#Markdown notes]], [[cli#Compatibility contract]], [[openspec:tg-cli#Markdown notes outside the docs folder]].
