# Spec Delta

## ADDED Requirements

### Requirement: Note file extensions
The CLI SHALL read a `.markdown` file as it reads an `.md` note and an `.asciidoc` file as it reads an `.adoc` note, in every command that reads the `notes` entries. A folder, or a glob that names no extension, SHALL match both, and a `!` entry SHALL take them out. In the docs folder neither SHALL be read as sections. `.markdown` files SHALL be scanned for code annotations and `.asciidoc` files SHALL NOT, and no edge SHALL be counted twice.

#### Scenario: Typed notes in both spellings
- **WHEN** `notes` lists `docs`, `docs/setup.markdown` has `type: Guide` and the line `- explains:: [[limits]]`, and `docs/limits.asciidoc` has `type: Limit`
- **THEN** `tg cypher` returns both with their types and the `explains` edge, and `tg section`, `tg locate` and `tg search` find their sections

#### Scenario: Folder and exclusion
- **WHEN** `notes` is `["docs"]`, and then `["docs", "!docs/**/*.markdown"]`
- **THEN** the first reads the `.md`, `.markdown`, `.adoc` and `.asciidoc` files below `docs/`, and the second leaves the `.markdown` files out

#### Scenario: Annotations in both spellings
- **WHEN** a `.markdown` note and an `.asciidoc` note each hold a `@tg:` comment with an edge
- **THEN** `tg edges` lists the one in the `.markdown` note once, and the other is an edge of the `.asciidoc` note and no code annotation

#### Scenario: Docs folder stays .md
- **WHEN** the docs folder holds `page.markdown` and `chapter.asciidoc`
- **THEN** `tg check` reports the first as not an `.md` file and warns that the second is not read

#### Scenario: Init proposes AsciiDoc in both spellings
- **WHEN** `tg init` runs in a project without `notes` that holds `book/a.asciidoc` and `web/c.markdown`
- **THEN** it proposes `book/**/*.asciidoc`, and nothing for the `.markdown` file

### Requirement: Links across note extensions
In the CLI a link without an extension SHALL find a `.markdown` or `.asciidoc` note, and one that ends in `.md` or `.adoc` SHALL find another spelling of that name when no file has that exact name. When notes of that name exist in more than one spelling in one folder, a wiki link without an extension SHALL be reported as ambiguous. An AsciiDoc `include::` whose exact file is missing SHALL be reported. Other hosts SHALL resolve links as before.

#### Scenario: Links reach either spelling
- **WHEN** notes link `[[setup]]`, `[S](./setup)`, `[S](setup.markdown)`, `xref:limits.asciidoc[]` and `<<limits.adoc#,L>>`, and only `docs/setup.markdown` and `docs/limits.asciidoc` match
- **THEN** each link ends at the matching file and `tg check` reports none

#### Scenario: Same name in two spellings
- **WHEN** `docs/both.md` and `docs/both.markdown` exist and a note links `[[both]]`
- **THEN** `tg check` reports the ambiguous link, and `[[both.markdown]]` ends at that file

#### Scenario: Include names its file
- **WHEN** `docs/book.asciidoc` has `include::rest.adoc[]` and only `docs/rest.asciidoc` exists
- **THEN** `tg check` reports that the include target is not found

#### Scenario: Other hosts keep their links
- **WHEN** Obsidian, VS Code or the sidecar resolves `[[setup]]` and only `docs/setup.markdown` matches
- **THEN** the link is unresolved, as before

## MODIFIED Requirements

### Requirement: Code files setting
The CLI SHALL scan for code annotations and symbols only the files matched by the `code` entries of `.tg/config.json`; without the key it SHALL scan every file, `.mdx` and `.markdown` included. In both cases `.md` and AsciiDoc files, the docs folder, nested projects and what [[openspec:tg-cli#Excluded files setting]] leaves out SHALL NOT be scanned. `tg check` SHALL warn when the entries together match no file.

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
