---
type: Scenario
openspec: [tg-cli]
lat:
  require-code-mention: true
---
# Quarto Notes Tests

Test specifications for `.qmd` and `.Rmd` files the CLI reads through the `notes` setting. See [[quarto]].

## Heading attributes

Pandoc attributes leave ATX and setext headings, a bracketed span keeps its text, and braces that are no attributes stay.

## Fenced divs

Div lines are blank, the titles of callouts and tabs are text, and other headings in a div stay headings.

## Code cells

Cell options, comments and edge-like lines in a cell are not read, also when the cell is shown inside a longer fence.

## Long attribute-like text

A very long heading that almost ends in attributes is converted in well under a second.

## Typed page

`.qmd` and `.Rmd` pages are nodes with their labels, properties and edges, found by locate, section, search and context, and a clean project has no warning.

## Entries that end in the extension

Folders and other globs add no such file, an entry ending in `.qmd` or `.Rmd` does in any letter case, and a `!` folder takes it out.

## Links between pages

Wiki links and Markdown links, with and without an extension, end at the page, and a pair with one name is ambiguous.

## Links with reStructuredText

`.rst`, `.qmd` and `.Rmd` pages in one project link to each other by wiki link, Markdown link and `:doc:`, in edges and in text, and a name in two of the formats is ambiguous.

## Annotations in cells

`tg edges` lists a `@tg:` comment in a cell or an HTML comment once, an edge line is only the note's, and a property comment is no broken edge.

## Edges in comments

An edge in an HTML comment is there once with its properties, may end at a note without a heading, and is reported once when broken, with the page in or out of `code`. The same comment in a cell makes no edge of the note.

## Hidden links

A role that hides a note does not show its name in the section, search or context output of a page that links it.
