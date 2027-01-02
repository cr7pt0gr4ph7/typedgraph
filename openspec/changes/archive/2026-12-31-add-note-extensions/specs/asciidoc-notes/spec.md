# Spec Delta

## MODIFIED Requirements

### Requirement: Link resolution across formats
A bare link target SHALL resolve to a note with either the `.md` or `.adoc` extension. When both exist, the link SHALL be reported as ambiguous and left unresolved; a target with an explicit extension SHALL resolve to that file only, except that a `.md` or `.adoc` target with no such file may find another spelling ([[openspec:tg-cli#Links to MDX notes]], [[openspec:tg-cli#Links across note extensions]]).

#### Scenario: Markdown note links a chapter
- **WHEN** `Concepts/Metagraph.md` has `appears_in:: [[ch03]]` and only `book/ch03.adoc` matches
- **THEN** the edge targets `book/ch03.adoc`

#### Scenario: Ambiguous target
- **WHEN** both `Metagraph.md` and `Metagraph.adoc` exist and a note links `[[Metagraph]]`
- **THEN** `tg check` reports the ambiguous link and no edge to either file is created

#### Scenario: Explicit extension
- **WHEN** both exist and a note links `[[Metagraph.adoc]]`
- **THEN** the edge targets `Metagraph.adoc`

### Requirement: Hosts index AsciiDoc notes
The Obsidian plugin, the VS Code extension, the sidecar and the `tg` CLI SHALL index AsciiDoc notes (`.adoc`, `.asciidoc`) alongside Markdown notes. Vault hosts SHALL index them by default with a setting to turn them off. The Obsidian plugin SHALL NOT register itself as the editor for `.adoc` files. The CLI SHALL read `.adoc` files matched by the `notes` entries, globs or folders, of its config as notes and SHALL NOT scan `.adoc` files as source code.

#### Scenario: Obsidian graph
- **WHEN** a vault contains `book/ch03.adoc` with `type: Chapter`
- **THEN** a Cypher query `MATCH (c:Chapter) RETURN c` in a `graph-query` block returns it

#### Scenario: Setting off
- **WHEN** AsciiDoc indexing is turned off in a vault host
- **THEN** no `.adoc` file appears in the graph

#### Scenario: CLI notes glob
- **WHEN** the `tg` config has `notes: ["book/**/*.adoc"]`
- **THEN** `tg check` validates links in those files and reports no code annotations for them

### Requirement: AsciiDoc limits in this version
Schema notes SHALL be read only from Markdown files. `{{edge:...}}` embeds SHALL NOT be expanded in `.adoc` files. Creating a typed note SHALL produce an AsciiDoc file exactly when the type's template is one, with the template's extension.

#### Scenario: Template decides format
- **WHEN** the type `Chapter` has template `Templates/Chapter.adoc` and a user creates a `Chapter` named `Reification`
- **THEN** the new file is `Reification.adoc` with the template's leading block and attributes filled in

#### Scenario: AsciiDoc schema ignored
- **WHEN** an `.adoc` file in the schema folder declares `schema:` in its leading block
- **THEN** no schema is read from it
