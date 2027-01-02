## ADDED Requirements

### Requirement: Heading ids in Quarto notes
The id written on a heading of a `.qmd` or `.Rmd` note, as in `{#sec-setup}`, SHALL name its section wherever a link, an annotation or a command names a section, with the letter case ignored. A section whose title is the same as the id SHALL be found first. Output SHALL give the section's own id, made of its titles. Ids that Pandoc derives from titles SHALL NOT be link targets. `tg check` SHALL report a second heading with the same id in one file as an error.

#### Scenario: Heading is renamed
- **WHEN** a docs section and a code annotation link `[[setup#sec-install]]`, and the heading `## Install {#sec-install}` becomes `## Getting started {#sec-install}`
- **THEN** `tg check` passes before and after, and `tg section setup#sec-install` shows the section with both references

#### Scenario: Title and id collide
- **WHEN** a note has the headings `## Install {#sec-install}` and `## Use {#install}`
- **THEN** `[[setup#install]]` reaches the section `Install`

#### Scenario: Repeated id
- **WHEN** two headings of one note have the id `sec-a`
- **THEN** `tg check` exits 1 and names the id and the line of the second heading
