---
title: feat: read .markdown and .asciidoc files as notes
head: claude/note-extensions-upstream
base: main
pr: 107
---
Files that end in `.markdown` are now read like `.md` notes, and files that end in `.asciidoc` like `.adoc` notes. This works in the CLI, Obsidian, VS Code and the sidecar.

## What changes

- **Notes.** A folder in `notes` also takes in its `.markdown` and `.asciidoc` files. `tg init` proposes the `.asciidoc` files it finds.
- **Links.** `[[setup]]` finds `setup.markdown`, and so does `[[setup.md]]` when there is no `setup.md`. If a folder holds both, `[[setup]]` is reported as ambiguous and the extension decides.
- **AsciiDoc setting.** The setting that turns AsciiDoc off in Obsidian and VS Code covers `.asciidoc` as well.
- **Export.** `tg export` writes `.markdown` notes as `.md` in both formats and changes the links to them. If `a.md` and `a.markdown` are in one folder, the second becomes `a-markdown.md` and the report names it.
- **Schema notes** are still read from `.md` files only. A schema note named `.markdown` was ignored silently. `tg validate`, `tg ontology` and the diagnostics list in Obsidian now warn about it.

The `lat.md/` folder still takes `.md` files only.

## When upgrading

- `tg check`, `tg ontology check`, `tg validate` and the diagnostics in Obsidian can report new findings, because they read files they skipped before. For the first two, an entry in `notes` such as `!docs/**/*.markdown` takes the files out again.
- `.asciidoc` files are no longer scanned for code annotations. As in `.adoc` files, `@tg:` comments count when the file is a note, and `@lat:` comments are not read. `.markdown` files are still scanned.

The documentation has a new section, "Files named .markdown and .asciidoc", on the AsciiDoc page.

## Checks

The type check, the builds of all packages and the website, and the full test suite pass, as do `tg check`, `lat check` and `tg ontology check`. New tests cover links, ambiguous names, includes, annotations, both export formats and the schema warning. Not tried by hand in a running Obsidian or VS Code.
