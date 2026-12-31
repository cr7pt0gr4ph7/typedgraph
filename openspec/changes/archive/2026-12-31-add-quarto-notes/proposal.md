# Proposal

## Why

R packages, books and data science sites are written in R Markdown and Quarto: 47 of the 100 most downloaded CRAN packages ship `.Rmd` vignettes. `tg` skips those files, so no query or check covers them.

## What Changes

- `notes` reads `.qmd` and `.Rmd` files when an entry ends in the extension, such as `docs/**/*.{md,qmd,Rmd}`: frontmatter, headings, links and typed edge lines work as in a Markdown note, in every command that reads notes.
- Heading attributes such as `{#sec-setup .unnumbered}` are no part of the title or the section id.
- The lines of fenced divs (`:::`) are left out, and the title of a callout or a tab starts no section.
- A link without an extension finds a `.qmd` or `.Rmd` page.
- A folder in `notes` still stands for the files it stood for before.
- Both kinds of file are still scanned for code annotations, also when they are notes.

## Capabilities

### New Capabilities

### Modified Capabilities
- `tg-cli`: adds Quarto and R Markdown notes and the syntax they may hold.

## Impact

`packages/core` (note reader, link resolver, section index), `packages/cli` (project, checks, roles, impact). Existing configs read the same files as before. The docs folder stays Markdown-only, and the Obsidian plugin, the VS Code extension and the sidecar do not index these files.

Binds: [[cli#Markdown notes]], [[cli#Compatibility contract]], [[openspec:tg-cli#Markdown notes outside the docs folder]].
