# Spec Delta

## ADDED Requirements

### Requirement: Quarto and R Markdown notes
The CLI SHALL read a `.qmd` or `.Rmd` file, in any letter case, as a note when a `notes` entry that ends in its extension matches it; a folder or another glob SHALL NOT add it, and a `!` entry of any form SHALL take it out. It SHALL be read as a Markdown note is: one node per file, with its frontmatter, sections, links and typed edge lines, in every command that reads notes. Links SHALL find these notes as they find MDX notes ([[openspec:tg-cli#Links to MDX notes]]).

#### Scenario: Quarto and R Markdown pages are notes
- **WHEN** `notes` lists `docs/**/*.{md,qmd,Rmd}` and `docs/setup.qmd` has `type: Guide`, the heading `## Install {#sec-install}` and the line `- explains:: [[limits]] {since: "2.3"}`, and `docs/limits.Rmd` exists
- **THEN** `tg cypher` returns the page as a `Guide` with its `explains` edge and `since`, and `tg section`, `tg locate` and `tg search` find the section `Install`

#### Scenario: Quarto needs its own entry
- **WHEN** `notes` is `["docs/**"]`, and then `["docs/**/*.{md,qmd,Rmd}"]`
- **THEN** only the second reads the `.qmd` and `.Rmd` files, `docs/old.rmd` included

#### Scenario: Annotation in a code cell
- **WHEN** a `.qmd` file holds an edge line in its text and `# @tg: implements:: [[openspec:auth#Login]]` in a code cell, whether or not it is a note
- **THEN** the annotation is read as in any code file, the edge line is read only when the file is a note, and neither counts twice

#### Scenario: Edge in an HTML comment
- **WHEN** a `.qmd` or `.Rmd` note has `<!-- @tg: explains:: [[limits]] -->` in its text and another such comment in a code cell
- **THEN** `tg cypher` has the first edge once and none from the cell, whether or not the file is scanned as code, and `tg check` reports a missing target of the first once

### Requirement: Quarto syntax in notes
The CLI SHALL leave Pandoc attributes out of the headings of a `.qmd` or `.Rmd` note, SHALL leave out the lines that open and close fenced divs, and SHALL NOT read the title of a callout or of a tab as a section. Code cells SHALL make no section, link or edge, also when they are shown inside a longer fence. Cells SHALL NOT be run and shortcodes SHALL NOT be followed. Findings SHALL be reported at the line in the file.

#### Scenario: Heading attributes
- **WHEN** a note has the headings `## Setup {#sec-setup .unnumbered}` and `## Set {a, b}`
- **THEN** their titles are `Setup` and `Set {a, b}`

#### Scenario: Fenced divs
- **WHEN** a callout holds `## A tip` as its first line and an edge line follows the callout
- **THEN** no section is named `A tip`, and the edge belongs to the section around the callout

#### Scenario: Code cells
- **WHEN** a code cell holds `# Comment` and `explains:: [[hidden]]`, alone or shown inside a longer fence
- **THEN** the note has no section, link or edge from it

## MODIFIED Requirements

### Requirement: Code files setting
The CLI SHALL scan for code annotations and symbols only the files matched by the `code` entries of `.tg/config.json`; without them it SHALL scan every file, `.mdx`, `.rst`, `.qmd`, `.Rmd` and `.markdown` included. In both cases what [[openspec:tg-cli#Excluded files]] leaves out and nested projects with their own docs folder SHALL NOT be scanned. `tg check` SHALL warn when the entries together match no file.

#### Scenario: Only listed files are code
- **WHEN** `code` is `["src", "!src/generated"]` and annotations stand in `src/a.ts`, `src/generated/b.ts` and `docs/setup.mdx`
- **THEN** `tg edges` lists only the one in `src/a.ts`, and `tg check` reports no broken link in the others

#### Scenario: Diff outside the code files
- **WHEN** a diff removes an `implements` annotation from a file that `code` does not match
- **THEN** `tg impact` reports no lost coverage for it

#### Scenario: Code entries that match nothing
- **WHEN** the `code` entries together match no file
- **THEN** `tg check` warns and names the entries
