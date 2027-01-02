---
type: Scenario
openspec: [tg-cli, node-vault-loader, schema-notes, lat-vault-integration]
lat:
  require-code-mention: true
---
# Note Extensions Tests

Test specifications for `.markdown` and `.asciidoc` files, in the CLI and in the other hosts. See [[cli#Note extensions]].

## One table of extensions

Format and family follow from the extension in any case; `.asc` is no note, and the shared scope knows both spellings.

## Typed notes

Both files are nodes with labels, properties and edges, found by section, locate, search, expand and context, and a clean project has no warning.

## Folders and globs

A folder and an open glob take both in and leave MDX out, a glob with an extension takes only that one, and `!` entries take each out.

## Links with and without extension

Wiki links, Markdown links and cross references end at the file with, without and with the usual extension, also from the docs folder.

## Ambiguous names

`[[both]]` is reported when two spellings, or `.markdown` and `.mdx`, stand in one folder, and the written extension names one of them.

## Includes and broken references

An include finds only the exact name, and includes, cross references and links to nothing are reported at their line.

## Annotations count once

`.markdown` files are scanned, `.asciidoc` files are not, each edge is listed once, and a property comment is no broken edge.

## Hidden edges

An edge in a `<!-- @tg: … -->` comment of a `.markdown` note is there once with its properties, may end at a note without a heading, and a broken one is reported once, whether or not the file is scanned as code.

## Exports write .md

Both export formats write `.markdown` notes as `.md`, rewrite wiki links, Markdown links and edges to them, leave URLs and code alone, and keep a note whose name is taken under another one.

## Notes missing from exports

Both export formats count the notes in other formats in their report and name up to three, in text and JSON, still exit 0, say nothing when there are none, and name them too when there is no Markdown note to export.

## Links to notes missing from exports

An OKF bundle writes a link that means only an `.rst` or `.qmd` note as plain text and counts it, keeps an edge's type, and links to `README.md` when `README.Rmd` is beside it.

## Schema notes in either spelling

A lone `.markdown` schema note gives its type, named by its title, to `tg ontology`, `tg validate` and `tg cypher`; one below the folder is ignored, and a `.md` file that declares the same type is a duplicate.

## Schema import keeps the spelling

`tg ontology import --into Shapes` writes into an existing `Shapes.markdown`, also when the option names the extension, keeps its body and creates no `Shapes.md`.

## Not in the docs folder

A `.markdown` file there is reported as not Markdown, and an `.asciidoc` file gets the warning an `.adoc` one gets.

## Init proposals

`tg init` proposes one glob for each folder and AsciiDoc extension; a project with only `.markdown` files gets no config.

## Changed files

A diff lists a changed `.markdown` note as a changed file, as it does an MDX one, and no `.asciidoc` note.

## Hidden links

A role that hides a note does not show its name in the section, search or context output of a `.markdown` note that links it.

## Shared by every host

Resolver, Markdown link targets and graph titles treat both extensions the same without the CLI scope, ambiguity included.

## Inverse edges in either spelling

A missing end is written into a `.markdown` note, its link keeps the extension when `.md` has the same name, and AsciiDoc is skipped.

## Node loader reads both

The loader lists both files and reads their properties, `.asciidoc` only while AsciiDoc is on, and neither `.mdx` nor `.asc`.

## VS Code reads both

The index has both files with labels and backlinks, also from a hidden edge, follows an edit, and leaves out only `.asciidoc` with the setting off.

## New note from an asciidoc template

A type whose template is an `.asciidoc` file gets a new note with that extension.

## Sidecar reads both

Queries reach both files and a hidden edge, an edited `.markdown` file is picked up, and `OBSIGRAPH_ASCIIDOC=0` leaves out only `.asciidoc`.

## Vault commands read both

`tg validate` reports a finding in each of the two files, and `tg sync` writes a missing end into a `.markdown` note.

## Obsidian reads both

The plugin indexes both files and a hidden edge, resolves links in either spelling, reports two spellings as ambiguous, reads a `.markdown` schema note, and keeps `.markdown` with AsciiDoc off.

## Obsidian vault events

Edits, creation, renames and deletes of both files reach the graph without a metadata cache event.
