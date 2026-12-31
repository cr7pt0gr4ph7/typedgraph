# Spec Delta

## ADDED Requirements

### Requirement: reStructuredText notes
The CLI SHALL read an `.rst` file as a note when a `notes` entry that ends in `.rst` matches it; a folder or another glob SHALL NOT add it, and a `!` entry of any form SHALL take it out. It SHALL be read as a Markdown note is, in every command that reads notes, and findings SHALL name the line in the file.

#### Scenario: Page is a note
- **WHEN** `notes` lists `docs/**/*.{md,rst}` and `docs/cache.rst` has `:type: Decision` before its title and the line `- motivated_by:: [[limits]] {since: "2.3"}`
- **THEN** `tg cypher` returns a `Decision` with its `motivated_by` edge and the property `since`, and `tg section`, `tg locate` and `tg search` find its sections

#### Scenario: Own entry needed
- **WHEN** `notes` is `["docs/**"]`
- **THEN** no `.rst` file is a note

### Requirement: reStructuredText sections
The CLI SHALL read a title with an underline, or with an overline and underline, as a heading whose level follows the order in which the title styles first appear in the file. Text in literal blocks, code directives and comments SHALL NOT make a heading, a link or an edge, and a line that starts with `.. ` SHALL NOT be an edge line.

#### Scenario: Levels by order of appearance
- **WHEN** a page uses `=` with an overline, then `-`, then `~`, then `-` again
- **THEN** the sections have the levels 1, 2, 3 and 2

#### Scenario: Code and directives
- **WHEN** a literal block holds an underlined line and `- explains:: [[limits]]`, and the text has ``.. seealso:: :ref:`limits` ``
- **THEN** the page has no section and no typed edge from them

### Requirement: reStructuredText properties
The CLI SHALL read the field list before the first title as the properties of the note. Fields after the title and fields without a value SHALL NOT be properties.

#### Scenario: Field values
- **WHEN** a page starts with `:type: [Requirement, Scenario]`, `:priority: 3` and `:orphan:`
- **THEN** the note has both types and the number `3` as `priority`, and no property `orphan`

### Requirement: reStructuredText links
The CLI SHALL read `:doc:`, `:ref:` and `toctree` entries as links to the notes they name, and SHALL accept `:doc:` and `:ref:` as the target of an edge line. It SHALL warn when the target of an edge line is not found, and SHALL NOT report such a link elsewhere. A wiki link without an extension SHALL find an `.rst` note.

#### Scenario: Label in another file
- **WHEN** `docs/ops/limits.rst` has the label `.. _session-limit:` and another page the line ``- motivated_by:: :ref:`session-limit` {since: "2.3"}``
- **THEN** the edge ends at `docs/ops/limits.rst` and has the property `since`

#### Scenario: Path from the Sphinx root
- **WHEN** `docs/conf.py` exists and `docs/ops/index.rst` links ``:doc:`/limits` ``
- **THEN** the link ends at `docs/limits.rst`

#### Scenario: Label of another project
- **WHEN** the text has ``:ref:`python:tut-files` ``
- **THEN** there is no link and no finding

#### Scenario: Name that ends in an underscore
- **WHEN** a page has `[[private_]]`
- **THEN** `tg check` warns at that line to write `[[private\_]]`
