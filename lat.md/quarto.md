---
type: Decision
openspec: [tg-cli]
---
# Quarto Notes

`.qmd` and `.Rmd` files matched by a `notes` entry that ends in the extension are read like Markdown notes. These are the choices behind what tg reads of Pandoc's Markdown.

As with [[mdx]], the CLI is the only host and the docs folder stays Markdown-only. `tg init` does not propose these files. An R package often holds a generated `README.md` beside `README.Rmd`; a `!README.md` entry keeps the two from being one ambiguous name. Specs are in [[tests/quarto-notes]].

## Sections of the rendered page

[[packages/core/src/quarto.ts#quartoToMarkdown]] gives a page the sections its rendered form has, under the titles a reader sees, and keeps every line number.

Pandoc attributes (`{#sec-setup .unnumbered}`) leave a heading, and other braces stay. The lines of fenced divs are blank. A heading that titles a callout or a tab is text: Quarto keeps it out of the outline, and as a section it would take in everything after the div. On 282 distinct pages of 30 R packages the headings matched Pandoc's in 278, against 251 without the conversion. A heading straight after a text line is read, though Pandoc takes it for text.

- motivated_by:: [[mdx#Converted before reading]] {since: "0.50"}

## Ids written on headings

The id in `## Install {#sec-install}` is a second name of the section, so `[[setup#sec-install]]` keeps working when the heading is renamed. The section keeps the id made of its titles in all output.

Every link that can name a section can use it: wiki links, edge targets, Markdown links, annotations and the arguments of commands. In the graph a note is one node, so an edge through an id ends at the note, as one through a title does.

A title wins over an id, so an id never changes where a working link goes. Letter case is ignored, as in titles. Two headings with one id in a file are an error in `tg check`, as for elements ([[elements#Addressing by id]]), and links reach the first. Ids that Pandoc derives from titles are not read: they change with the title, so a link gains nothing from them.

[[packages/core/src/quarto.ts#quartoParts]] reads the ids and [[packages/core/src/latmd/index.ts#LatIndex#resolveRef]] looks them up after the titles.

- motivated_by:: [[cli#Markdown notes]] {since: "0.50"}

## Nothing is run

Code cells, inline code, shortcodes and cross references stay as written. tg runs no cell and follows no include, so text they produce is not in the graph.

`@sec-setup` and `[@smith]` make no edge.

- motivated_by:: [[cli#Markdown notes]] {since: "0.50"}

## Cells that hold annotations

Both formats are scanned for code annotations whether or not they are notes, as `lat check` does. Each edge counts once.

An edge in an HTML comment ([[edge-syntax#Edges in comments]]) is the note's, as in Markdown. In a cell, a `@tg:` comment of either kind is only an annotation that the scan finds, so the note has no edge from it.

An annotation in a cell belongs to the file, because tg reads no symbols in these formats. The `code` setting leaves pages out of the scan.

- motivated_by:: [[mdx#Notes that hold annotations]] {since: "0.50"}

## Left out of exports

`tg export` writes no `.qmd` or `.Rmd` note in either format, as with [[rst#Left out of exports]]. Its report counts them and names a few ([[cli#Note extensions#Notes missing from exports]]).

- motivated_by:: [[okf#Export]] {since: "0.50"}
