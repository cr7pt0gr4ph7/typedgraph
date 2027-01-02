## MODIFIED Requirements

### Requirement: Write scope
`tg record` and `tg link` SHALL only add new sections, edge lines and `@tg:` comment lines. They SHALL only write lat.md files whose resolved real path lies inside the resolved docs folder and, for a declaration as `tg link`'s source, a source file the code layer reads inside the project. Only `tg unlink` SHALL remove text, and only the edge it names. Only `tg confirm` SHALL change a line, and only the property block of a `describes` edge; besides lat.md files it SHALL write Markdown files that `docs` in `.tg/config.json` names. No command SHALL write the schema folder, the templates folder or any path outside the project.

#### Scenario: File outside the docs folder
- **WHEN** `tg record Decision --file src/notes.md ... --write` runs
- **THEN** it exits 2 saying writes are limited to the docs folder

#### Scenario: Symlink out of the docs folder
- **WHEN** `lat.md/decisions.md` is a symlink to `../src/decisions.md` and `tg record Decision ... --write` runs
- **THEN** it exits 2 saying the resolved path is outside the docs folder, and nothing is written

#### Scenario: Existing text untouched
- **WHEN** `tg record` or `tg link` succeeds
- **THEN** every line of the file before the change is still present in the same order

### Requirement: Write MCP tools
`tg mcp` SHALL serve `tg_record`, `tg_link` and `tg_confirm` with the command's arguments plus `apply` (default false) and `base`, annotated not read-only, not destructive and closed-world, `tg_link` and `tg_confirm` also idempotent. They SHALL return the diff, base hashes and findings as `structuredContent` under a published `outputSchema` and as text.

#### Scenario: Dry run through MCP
- **WHEN** an agent calls `tg_record` without `apply`
- **THEN** it receives the diff and base hash, and no file changes

#### Scenario: Apply through MCP
- **WHEN** the agent calls `tg_record` again with `apply: true` and that base
- **THEN** the section is written and the result lists the changed file

## ADDED Requirements

### Requirement: Confirm command
The system SHALL provide `tg confirm <section> [<requirement>] [--requirement-only] [--change <name>] [--write] [--base <hash>] [--json]`, which sets `reviewed` and `reviewed_code` on the `describes` edges of a section, element or note to the current fingerprints and keeps their other properties. An edge in an `@tg:` comment SHALL be confirmed there, and the properties of an edge line in an MDX page SHALL be written with escaped braces. The path of a note SHALL stand for its one section with such an edge, and be refused when it has several. With a requirement it SHALL confirm the edge to it alone. `--requirement-only` SHALL leave `reviewed_code` out, `--change` SHALL use the text that unarchived change gives the requirement. It SHALL refuse a source without such an edge, a requirement that does not exist and a line with several links, with exit 2.

#### Scenario: Confirmed after reading
- **WHEN** `tg drift` reports a section and `tg confirm <section> --write` runs
- **THEN** the edge has the current fingerprints beside its other properties, and `tg drift` no longer reports it

#### Scenario: Dry run
- **WHEN** `tg confirm <section>` runs without `--write`
- **THEN** it prints the diff and the base hash, and no file changes

#### Scenario: Already confirmed
- **WHEN** nothing changed since the last confirmation
- **THEN** it says so and exits 0 without writing

#### Scenario: One of several requirements
- **WHEN** a section documents two requirements and `tg confirm <section> <requirement> --write` names one
- **THEN** only the edge to that requirement changes

#### Scenario: Edge in a comment
- **WHEN** `tg confirm help/guide.md --write` runs and the guide's one `describes` edge is in an `@tg:` comment
- **THEN** the fingerprints are written inside the comment

#### Scenario: Edge in an MDX page
- **WHEN** `tg confirm` runs for a section of an `.mdx` page whose edge is an edge line, or is in a `{/* @tg: … */}` comment
- **THEN** the edge line gets `\{reviewed: …\}`, the comment plain braces, and `tg check` and `tg drift` read both

#### Scenario: Several links on one line
- **WHEN** the edge line is `describes:: [[a]], [[b]]`
- **THEN** it exits 2, asks for one edge per line and writes nothing

#### Scenario: Nothing to confirm
- **WHEN** the section has no `describes` edge, its requirement does not exist, or a note with several such sections is named
- **THEN** it exits 2 and says which
