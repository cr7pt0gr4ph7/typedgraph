# Spec Delta

## ADDED Requirements

### Requirement: Note file extensions
The CLI SHALL read a `.markdown` file as it reads an `.md` note and an `.asciidoc` file as it reads an `.adoc` note, in every command that reads the `notes` entries. Obsidian, VS Code, the sidecar, `tg validate` and `tg sync` SHALL read both too, `.asciidoc` files unless their AsciiDoc setting is off. A folder in `notes`, or a glob that names no extension, SHALL match both, and a `!` entry SHALL take them out. In the docs folder neither SHALL be read as sections. `.markdown` files SHALL be scanned for code annotations and `.asciidoc` files SHALL NOT, and no edge SHALL be counted twice.

#### Scenario: Typed notes in both spellings
- **WHEN** `notes` lists `docs`, `docs/setup.markdown` has `type: Guide` and the line `- explains:: [[limits]]`, and `docs/limits.asciidoc` has `type: Limit`
- **THEN** `tg cypher` returns both with their types and the `explains` edge, and `tg section`, `tg locate` and `tg search` find their sections

#### Scenario: Folder and exclusion
- **WHEN** `notes` is `["docs"]`, and then `["docs", "!docs/**/*.markdown"]`
- **THEN** the first reads the `.md`, `.markdown`, `.adoc` and `.asciidoc` files below `docs/`, and the second leaves the `.markdown` files out

#### Scenario: Annotations in both spellings
- **WHEN** a `.markdown` note and an `.asciidoc` note each hold a `@tg:` comment with an edge
- **THEN** `tg edges` lists the one in the `.markdown` note once, and the other is an edge of the `.asciidoc` note and no code annotation

#### Scenario: Hidden edge in a .markdown note
- **WHEN** a `.markdown` note has an edge in a `<!-- @tg: … -->` comment
- **THEN** it is one edge of the note in every host, and `tg check` reports a missing target once, whether or not the file is scanned as code

#### Scenario: Docs folder stays .md
- **WHEN** the docs folder holds `page.markdown` and `chapter.asciidoc`
- **THEN** `tg check` reports the first as not an `.md` file and warns that the second is not read

#### Scenario: Init proposes AsciiDoc in both spellings
- **WHEN** `tg init` runs in a project without `notes` that holds `book/a.asciidoc` and `web/c.markdown`
- **THEN** it proposes `book/**/*.asciidoc`, and nothing for the `.markdown` file

#### Scenario: Every host reads both
- **WHEN** a vault or workspace holds `setup.markdown` with `type: Guide` and `limits.asciidoc` with `type: Limit`
- **THEN** Obsidian, VS Code, the sidecar and `tg validate` have a node with its type for each, and with AsciiDoc turned off only the first

### Requirement: Links across note extensions
A link without an extension SHALL find a `.markdown` or `.asciidoc` note, and one that ends in `.md` or `.adoc` SHALL find another spelling of that name when no file has that exact name. When notes of that name exist in more than one spelling in one folder, a wiki link without an extension SHALL be reported as ambiguous. These rules SHALL hold in every host. In the CLI an AsciiDoc `include::` whose exact file is missing SHALL be reported.

#### Scenario: Links reach either spelling
- **WHEN** notes link `[[setup]]`, `[S](./setup)`, `[S](setup.markdown)`, `xref:limits.asciidoc[]` and `<<limits.adoc#,L>>`, and only `docs/setup.markdown` and `docs/limits.asciidoc` match
- **THEN** each link ends at the matching file and `tg check` reports none

#### Scenario: Same name in two spellings
- **WHEN** `docs/both.md` and `docs/both.markdown` exist and a note links `[[both]]`
- **THEN** `tg check` reports the ambiguous link, and `[[both.markdown]]` ends at that file

#### Scenario: Include names its file
- **WHEN** `docs/book.asciidoc` has `include::rest.adoc[]` and only `docs/rest.asciidoc` exists
- **THEN** `tg check` reports that the include target is not found

#### Scenario: Every host links the same
- **WHEN** Obsidian, VS Code or the sidecar resolves `[[setup]]` or `[[setup.md]]` and only `docs/setup.markdown` matches
- **THEN** the link ends at `docs/setup.markdown`

## MODIFIED Requirements

### Requirement: Code files setting
The CLI SHALL scan for code annotations and symbols only the files matched by the `code` entries of `.tg/config.json`; without them it SHALL scan every file, `.mdx` and `.markdown` included. In both cases what [[openspec:tg-cli#Excluded files]] leaves out and nested projects with their own docs folder SHALL NOT be scanned. `tg check` SHALL warn when the entries together match no file.

#### Scenario: Only listed files are code
- **WHEN** `code` is `["src", "!src/generated"]` and annotations stand in `src/a.ts`, `src/generated/b.ts` and `docs/setup.mdx`
- **THEN** `tg edges` lists only the one in `src/a.ts`, and `tg check` reports no broken link in the others

#### Scenario: Diff outside the code files
- **WHEN** a diff removes an `implements` annotation from a file that `code` does not match
- **THEN** `tg impact` reports no lost coverage for it

#### Scenario: Code entries that match nothing
- **WHEN** the `code` entries together match no file
- **THEN** `tg check` warns and names the entries

### Requirement: MDX notes
The CLI SHALL read an `.mdx` file as a note when a `notes` entry that ends in `.mdx` matches it; a folder or another glob SHALL NOT add it, and a `!` entry of any form SHALL take it out. It SHALL be read as a Markdown note is: one node per file, with its frontmatter, sections, links and typed edge lines, in every command that reads notes. `.mdx` files in the docs folder SHALL NOT be read as sections.

#### Scenario: MDX page is a note
- **WHEN** `notes` lists `docs/**/*.{md,mdx}` and `docs/setup.mdx` has `type: Guide`, a heading and the line `- explains:: [[limits]]`
- **THEN** `tg cypher` returns the page as a `Guide` with its `explains` edge, and `tg section`, `tg locate` and `tg search` find its section

#### Scenario: MDX needs its own entry
- **WHEN** `notes` is `["docs/**"]`, and then `["docs/**/*.{adoc,md,mdx}"]`
- **THEN** the first reads the Markdown and AsciiDoc files below `docs/`, and only the second reads the `.mdx` files too

#### Scenario: MDX in the docs folder
- **WHEN** an `.mdx` file stands in the docs folder
- **THEN** `tg check` reports it as not Markdown

#### Scenario: MDX page with code annotations
- **WHEN** an `.mdx` file holds `{/* @tg: implements:: [[openspec:auth#Login]] */}`, whether or not it is a note
- **THEN** the annotation is read as in any code file, and a `{/* @tg: {audience: admins} */}` comment is reported as no broken edge
