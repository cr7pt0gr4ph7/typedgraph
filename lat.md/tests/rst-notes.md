---
type: Scenario
openspec: [tg-cli, vscode-extension, node-vault-loader]
lat:
  require-code-mention: true
---
# reStructuredText Notes Tests

Test specifications for `.rst` files as notes, in the CLI through the `notes` setting and in VS Code. See [[rst]].

## Titles

A title takes the level at which its style first appears, an overline makes a style of its own, and inline markup is left out of its text.

## Lines that are no title

Table borders, rules shorter than the text, list items and Markdown's own `#` and fences start no section.

## Code and comments

Titles and edges in literal blocks, code directives, comments, doctests and lines that start with `.. ` are not read, and every line keeps its number.

## Directive bodies

Links in the text of a directive such as `note` are read.

## Comments with edges

An `@tg:` comment takes the HTML form, also over several lines, but not inside a literal block.

## Escaped link

`[[private\_]]` names `private_`, and the same text in a literal stays as written.

## Properties

The field list before the title gives lists, numbers and text. Empty fields and fields after the title give nothing.

## Roles

`:doc:`, `:ref:` and embedded file links become links to notes. Labels of other projects, missing pages and literals stay as text.

## Markdown links

Text such as `list[T](x)` is no link, because reStructuredText has no Markdown links.

## Edge targets

An edge line takes roles as targets, several in a row and with properties, and keeps one that finds no note.

## Contents lists

`toctree` entries become links, with or without a title; `self`, URLs and missing pages do not.

## Resolver

A bare or `.md` target finds the `.rst` page, and an existing `.md` file wins for a `.md` target.

## Hidden links in the text

Roles and `toctree` entries that name a hidden note become its marker, or go when the role hides silently; other files keep such lines.

## Typed page

An `.rst` page is a node with its labels, properties and edges, found by locate, section, search and context, and a clean project has no warning.

## Links between pages

A `toctree`, a role and a bare wiki link end at the page, and a `.md` file of the same name makes the bare link ambiguous.

## Own entry

A folder entry reads no `.rst` file, and a `!` entry of any form takes one out.

## Findings name the line

A missing label, a missing page on an edge line and a name that ends in `_` are reported at their line; other missing targets are not.

## Edges in comments

An edge in an `.. @tg:` comment is in the graph once, with and without the code layer, and a missing target is reported once.

## Annotations outside notes

An `.rst` file that is no note is scanned for `.. @tg:` comments, except in literal blocks; in other files `..` starts no comment.

## Hidden links

A role that hides a note does not show its name or title in the section, search or context output of an `.rst` page that links it.

## Hidden links in a leading paragraph

`:doc:` and `:ref:` links to a hidden note show no title in the leading paragraph that search, locate and expand give, with `marker` and `silent`, also across a line break; visible links stay as written.

## Loader lists pages on request

The node loader lists `.rst` files only when asked, reads their field list as properties, and takes a title between `---` lines for no YAML block.

## VS Code indexes pages

The index has `.rst` notes with properties, role links, hidden edges and backlinks from notes and code, and none of them with the setting off.

## VS Code follows labels and pages

A link of a page is looked up again when its label moves to another page, its target is deleted or created, or a `conf.py` comes or goes.

## VS Code writes no page

The inverse-edge sync skips an `.rst` note at either end, and a link it writes keeps `.md` when an `.rst` note has the same name.

## VS Code refuses an rst template

A type whose template is an `.rst` file gives an error that names the file, and no note is planned.
