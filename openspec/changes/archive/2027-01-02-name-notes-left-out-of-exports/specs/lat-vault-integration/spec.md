## ADDED Requirements

### Requirement: Notes left out of exports
`tg export` SHALL write only `.md` and `.markdown` notes, in both formats. Its report SHALL count the files in the exported folder with another note extension (`.mdx`, `.rst`, `.qmd`, `.Rmd`, `.adoc`, `.asciidoc`), whether or not `notes` names them, with up to three examples. This SHALL NOT change the exit code. When the folder holds no note it can write, the error SHALL name them too. In an OKF bundle, a link that means only a note left out SHALL be plain text and counted in the report.

#### Scenario: Notes in other formats
- **WHEN** a folder holds `start.md`, `setup.qmd` and `docs/limits.rst`, and is exported in either format
- **THEN** the output has only `start.md`, the report counts two notes left out and names both, and the exit code is that of the output's check

#### Scenario: Nothing to export
- **WHEN** a folder holds only `setup.qmd`
- **THEN** the command says there is no Markdown note, names `setup.qmd` as left out, and exits 2

#### Scenario: Link to a note left out
- **WHEN** `start.md` has `explains:: [[setup]]` and `[[README]]`, and the folder holds `setup.qmd`, `README.md` and `README.Rmd`
- **THEN** the OKF export keeps the edge type with `setup` as plain text and counts it in the report, and `[[README]]` links to `README.md`
