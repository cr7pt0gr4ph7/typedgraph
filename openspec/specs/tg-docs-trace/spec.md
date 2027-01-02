# tg-docs-trace Specification

## Purpose

Follow user-facing documentation with `describes` edges: list what describes each requirement, say what must be described, and report a section to read again when its requirement or the code behind it changes.

## Requirements

### Requirement: Reviewed fingerprints
A `describes` edge SHALL record what it was confirmed against in `reviewed`, the fingerprint of the requirement's text with its scenarios and without its heading, blank lines and `@tg` comments, and in `reviewed_code`, one fingerprint over all declarations with an `implements` edge to the requirement or one of its scenarios. Both SHALL have the form of a declaration's fingerprint. The order and place of the declarations, whitespace and annotation comments SHALL NOT matter.

#### Scenario: Bookkeeping does not count
- **WHEN** an `@tg` comment is added under the requirement's heading and another requirement is added after it
- **THEN** the fingerprint of the requirement stays the same

#### Scenario: Moved code does not count
- **WHEN** the implementing function moves to another place in its file and is indented differently
- **THEN** `tg drift` does not report the documentation

### Requirement: Documentation files
The `docs` entries of `.tg/config.json`, files, folders or globs like those of `notes`, SHALL name the user documentation: an entry starting with `!` takes files back out and the last match wins. They SHALL match Markdown and AsciiDoc files inside and outside the docs folder, but none in the schema and templates folders, and an MDX file only by an entry that ends in `.mdx`; matches outside the docs folder SHALL be read as notes. Only a `describes` edge written in the user documentation SHALL count as documentation, in every command. `tg check` SHALL warn about one written elsewhere, and about `docs` entries that together match no file.

#### Scenario: Globs with exclusions
- **WHEN** `docs` is `["help", "!help/drafts/**", "help/drafts/ready.md"]` and every file there describes a requirement
- **THEN** `tg trace` lists the files outside `help/drafts/` and `help/drafts/ready.md`, and `tg locate` finds them without a `notes` entry

#### Scenario: MDX pages
- **WHEN** `docs` is `["help/**/*.{md,mdx}"]` and a section of `help/a.mdx` has a `describes` edge, as an edge line or in a `{/* @tg: … */}` comment
- **THEN** `tg trace`, `tg impact --docs` and `tg drift` name that section, `tg check` passes, and with `docs: ["help"]` the page is not read as documentation

#### Scenario: Described elsewhere
- **WHEN** a lat.md section that `docs` does not name has a `describes` edge
- **THEN** `tg trace` and `tg confirm` ignore the edge, and `tg check` warns at its line and names the setting

#### Scenario: No documentation named
- **WHEN** `docs` is not set and `tg trace --undocumented` runs
- **THEN** it exits 2 and names the setting, while `tg trace` alone still works

### Requirement: Intent flows to the documentation
Intent SHALL flow from requirements, decisions and code to the user documentation, never back. `tg check` SHALL report an error for each edge by which a lat.md section, a requirement or code follows a page: `implements`, `verifies`, `motivated_by`, `refines` or `depends_on` ending at the user documentation, and `constrains`, `defines` or `supersedes` starting there. Plain links and other edge types SHALL be allowed both ways. A changed page SHALL NOT count as changed intent in `tg impact`, and SHALL NOT make a requirement or code outdated in `tg drift`.

#### Scenario: Intent taken from documentation
- **WHEN** code `implements` a section of the user documentation, a decision is `motivated_by` one, or a page `constrains` a decision
- **THEN** `tg check` reports each at its line and exits 1

#### Scenario: Documentation that follows
- **WHEN** a page `describes` a requirement and is `motivated_by` a decision, and a lat.md section links the page or `owns` it
- **THEN** `tg check` reports nothing about the user documentation

#### Scenario: Documentation edited
- **WHEN** only the text of a page that describes a requirement changes
- **THEN** `tg impact` lists no changed intent and no section to read again, and `tg drift` reports no code as stale

### Requirement: Documentation in the trace
`tg trace` SHALL list the sections, elements and notes with a `describes` edge to a requirement, with file and line and whether they describe it only in part, and SHALL count such a requirement as documented. When `docs` is set, a lat.md file that names a requirement in its frontmatter SHALL NOT make it documented. `--undocumented` SHALL list only requirements that no user documentation describes, and with `--strict` exit 1 when there are any. Retired decision records SHALL NOT count as undocumented.

#### Scenario: Section and note listed
- **WHEN** a lat.md section and a section of a guide outside the docs folder, both named by `docs`, describe a requirement
- **THEN** `tg trace` lists both under it, in text, JSON and HTML, and counts it as documented

#### Scenario: Undocumented requirements
- **WHEN** one of two requirements is documented and `tg trace --undocumented --strict` runs
- **THEN** it lists only the other one and exits 1

### Requirement: Required and omitted documentation
The property `docs` in the property comment of a requirement SHALL say whether it needs documentation: `required` or `omit`. `tg trace` SHALL count a requirement marked `required` as documented only by a `describes` edge, and as a gap for `--gaps` and `--strict` while it has none. A requirement marked `omit` SHALL NOT be listed by `--undocumented` or shown as undocumented. Without the property, missing documentation SHALL fail nothing but `--undocumented --strict`. `tg drift` SHALL report the error `doc-missing` for each requirement, and each section outside the user documentation with `docs: required`, that no `describes` edge ends at, whatever `--since` says; a requirement an unarchived change adds and a retired one SHALL NOT be reported.

#### Scenario: Required documentation missing
- **WHEN** a requirement with code and tests is marked `docs: required` and only a lat.md file's frontmatter names it
- **THEN** `tg trace --strict` and `tg drift` exit 1 and name it, until a section documents it

#### Scenario: Documentation omitted
- **WHEN** the only undocumented requirement is marked `docs: omit`
- **THEN** `tg trace --undocumented --strict` lists nothing and exits 0

#### Scenario: Required for a section
- **WHEN** a lat.md section of type `Requirement` is marked `docs: required`
- **THEN** `tg drift` reports `doc-missing` at its heading until a section documents it

#### Scenario: Mark inside an element
- **WHEN** a requirement or section holds an element with an `id` or one the ontology makes a node, and the element holds `docs: required`
- **THEN** the mark belongs to the element, and neither `tg drift` nor `tg trace` asks for documentation of the requirement or section

#### Scenario: Requirement of an unarchived change
- **WHEN** an unarchived change adds a requirement marked `docs: required`
- **THEN** `tg drift` does not report it, and `tg trace --gaps` lists it as undocumented

### Requirement: Documentation outside the docs folder
A `describes` edge in a note outside the docs folder SHALL start at the section it is written in, a node with the label `Section` that the note `contains`, or at the note when it stands above the first heading. Other edges of the note SHALL start at the note.

#### Scenario: Section of a guide
- **WHEN** one of two sections of a guide documents a requirement and the requirement changes
- **THEN** `tg impact --docs` and `tg drift` name that section, and an edge of another type beside it still starts at the guide

#### Scenario: Above the first heading
- **WHEN** a note has a `describes` edge above its first heading
- **THEN** `tg trace` names the note

### Requirement: Outdated documentation
`tg drift` SHALL report `doc-requirement-changed` when the requirement no longer has the fingerprint in `reviewed`, and `doc-code-changed` when its code no longer has the one in `reviewed_code`, naming the declarations that changed; both are warnings and SHALL show the `tg confirm` command that records a review. The text an unarchived change gives the requirement SHALL be accepted as well. An edge with `reviewed` alone SHALL NOT follow the code. An edge with neither SHALL be judged by git history: reported when the requirement or its code changed in a later commit than the section. An edge to a requirement that does not exist SHALL be the error `doc-requirement-missing`, naming the requirement that has the confirmed text when there is one.

#### Scenario: Requirement changed
- **WHEN** the text or a scenario of a confirmed requirement changes
- **THEN** `tg drift` reports `doc-requirement-changed` at the edge, also after the section itself was edited, and stops when the change is undone

#### Scenario: Code changed
- **WHEN** an implementing function changes after the section was confirmed
- **THEN** `tg drift` reports `doc-code-changed` and names the function

#### Scenario: Implementers added and removed
- **WHEN** a second function implements the requirement, or the last one no longer does
- **THEN** `tg drift` reports `doc-code-changed`, saying so when no code is left

#### Scenario: Requirement only
- **WHEN** the edge was confirmed with `--requirement-only` and the code changes
- **THEN** `tg drift` reports nothing for the edge

#### Scenario: Requirement renamed
- **WHEN** a confirmed requirement gets a new name and keeps its text
- **THEN** `tg drift` reports `doc-requirement-missing` with a link to the new name, and without one when the requirement was removed

#### Scenario: Confirmed for a pending change
- **WHEN** a section is confirmed with `--change` against the text of an unarchived change
- **THEN** `tg drift` reports nothing before the change is archived, nor after

#### Scenario: Never confirmed
- **WHEN** an edge has no fingerprints and its requirement changed in a later commit than the section
- **THEN** `tg drift` reports `doc-requirement-changed` with both commits

### Requirement: Documentation a change affects
`tg impact` SHALL list the documentation of every requirement whose text the change touches or whose implementing code it touches or removes, and `--docs` SHALL print only that, one section per line. A file that no longer documents a requirement it documented at the merge base SHALL be listed as lost, marked when no other documentation is left. Moving a section inside its file or renaming the file SHALL NOT count.

#### Scenario: Sections to read again
- **WHEN** a branch changes the code of one requirement and the text of another, and `tg impact --since main --docs` runs
- **THEN** it prints the sections that document the two, once each

#### Scenario: Documentation removed
- **WHEN** the change deletes the only section that documents a requirement
- **THEN** the edge is listed as lost and the requirement as now undocumented
