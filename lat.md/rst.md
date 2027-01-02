---
type: Decision
openspec: [tg-cli]
---
# reStructuredText Notes

The CLI and the VS Code extension read `.rst` files like Markdown notes, the CLI only those that a `notes` entry ending in `.rst` matches. These are the choices behind that reader.

The Obsidian plugin and the sidecar do not index `.rst`, and the docs folder stays Markdown-only because `lat check` rejects other files there. See [[cli#Markdown notes]] and the specs in [[tests/rst-notes]].

## Converted before reading

[[packages/core/src/rst.ts#rstToMarkdown]] turns an `.rst` file into the Markdown its readers see and keeps every line number, as [[mdx#Converted before reading]] does, so no reader of edges or sections knows the format.

A title becomes a `#` heading whose level follows the order in which the title styles first appear. Literal blocks and code directives become fenced code; comments and link targets are left out; the text inside other directives is read. A line that starts with `.. ` is no edge line, so ``.. seealso:: :ref:`x` `` is no edge named `seealso`.

- motivated_by:: [[cli#Markdown notes]] {since: "0.50"}

## Light reader instead of docutils

The reader finds titles, blocks and links itself. Docutils would need Python at runtime, and a page would depend on the extensions its project installs.

It runs no directive, so `include`, `autodoc` and generated pages add nothing. Compared with docutils on the 3,581 `.rst` files of 31 Python projects, the sections and their levels agreed in 98%; the differences seen were mostly how a role in a title is spelled out.

- motivated_by:: [[rst#Converted before reading]] {since: "0.50"}

## Properties before the title

The field list before the title holds the properties, such as `:type: Decision`, because Sphinx defines it as page metadata and does not show it. Docutils alone shows it as a table.

A value is read as YAML, so `[a, b]` is a list and `3` a number, and is text when YAML cannot read it. A field without a value, such as `:orphan:`, is no property. Fields after the title are text, because Sphinx shows them. [[packages/core/src/rst.ts#rstProperties]] reads them. A comment block with YAML was rejected: no other tool would see it.

- motivated_by:: [[rst#Converted before reading]] {since: "0.50"}

## Links between pages

`:doc:`, `:ref:` and `toctree` entries are links to the notes they name, next to wiki links. Without them most links between Sphinx pages would be missing from the graph.

[[packages/core/src/rst.ts#rstRefs]] looks labels up in all `.rst` notes, and the first note in path order wins. A path that starts with `/` begins at the nearest folder above with a `conf.py`, else at the project root. Only an edge line reports a missing target: elsewhere Sphinx checks it, and it may be generated or belong to another project. `:glob:` in a `toctree` is not read. A role in a title is its text and no link, and text such as `list[T](x)` is no Markdown link. Section ids keep `.rst`, and a bare link that matches `.md` and `.rst` in one folder is ambiguous, as [[mdx#Links and ids]] decides.

- motivated_by:: [[mdx#Links and ids]] {since: "0.50"}

## Names that end in an underscore

reStructuredText reads `b_` in `[[b_]]` as a reference and the page fails to build. tg warns with the code `rst-reference` and suggests `[[b\_]]`, whose backslash it drops.

So a page that passes `tg check` cleanly is one Sphinx can build, as with [[mdx#Edge properties escape their braces]].

- motivated_by:: [[rst#Converted before reading]] {since: "0.50"}

## Comments that hold edges

`.. @tg: type:: [[x]]` is an edge of the note that the page does not show, as `<!-- @tg: … -->` is in Markdown. It counts once.

[[packages/core/src/code/annotations.ts#scanAnnotations]] reads the same comment in every `.rst` file, note or not, except in literal blocks. `.. @lat:` is not read, because `lat check` does not read it either. Roles in such a comment are not resolved; it takes wiki links.

- motivated_by:: [[edge-syntax#Edges in comments]] {since: "0.50"}

## Pages in VS Code

The VS Code extension indexes every `.rst` file under its roots, as it does AsciiDoc; `typegraph.rst` turns that off. It does not read `notes`, so a workspace needs no config.

[[packages/vscode/src/workspace-index.ts#WorkspaceIndex]] asks the node loader for `.rst`, which the sidecar does not. The links of a page depend on other files, so the index looks those of all pages up again after a note, a label or a `conf.py` came or went. It waits until something asks for the graph, so a checkout costs one pass: about a second for 1,500 pages of 300 lines. The inverse-edge commands write no `.rst` note and no Markdown end for an edge written in one, as for AsciiDoc. A type's template cannot be an `.rst` file, because tg writes no such notes.

- motivated_by:: [[asciidoc#Hosts route by extension]] {since: "0.50"}

## Left out of exports

`tg export` writes no `.rst` note in either format, as with `.mdx`. Its report does not name the files left out, only links to them.

The lat.md format turns such a link into plain text. An OKF bundle keeps it as a link to a concept that is not written yet.

- motivated_by:: [[okf#Export]] {since: "0.50"}

## Roles that hide a note

`tg section` shows a page as written, so a `:ref:`, `:doc:` or `toctree` entry that names a hidden note is redacted with its title by [[packages/core/src/roles/redact.ts#redactLinks]].

- motivated_by:: [[mdx#Components behind a role]] {since: "0.50"}
