---
type: Scenario
openspec: [tg-cli]
lat:
  require-code-mention: true
---
# Note Extensions Tests

Test specifications for `.markdown` and `.asciidoc` files the CLI reads through the `notes` setting. See [[cli#Note extensions]].

## One table of extensions

Format and family follow from the extension in any case; `.asc` is no note, and the shared scope knows neither `.markdown` nor `.asciidoc`.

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

## Not in the docs folder

A `.markdown` file there is reported as not Markdown, and an `.asciidoc` file gets the warning an `.adoc` one gets.

## Init proposals

`tg init` proposes one glob for each folder and AsciiDoc extension; a project with only `.markdown` files gets no config.

## Changed files

A diff lists a changed `.markdown` note as a changed file, as it does an MDX one, and no `.asciidoc` note.

## Hidden links

A role that hides a note does not show its name in the section, search or context output of a `.markdown` note that links it.

## Other hosts unchanged

Resolver, Markdown link targets and graph titles treat both extensions as before unless the caller passes the CLI scope.
