# Spec Delta

## ADDED Requirements

### Requirement: Notes named .markdown in exports
`tg export` SHALL write a `.markdown` note as `.md` in both formats, and wiki links, Markdown links and typed edges to it SHALL reach the written file. When the `.md` name is taken, the note SHALL be written under a free name that adds `-markdown`. The report SHALL count the renamed notes and name each such clash.

#### Scenario: Written as .md
- **WHEN** a vault holds `docs/setup.markdown`, and `start.md` links `[[setup.markdown]]` and `[S](docs/setup.markdown)`
- **THEN** the output has `docs/setup.md`, both links reach it, the output passes its check, and the report counts one renamed note

#### Scenario: Name taken
- **WHEN** a folder holds `a.md` and `a.markdown`
- **THEN** the output has the first as `a.md` and the second as `a-markdown.md`, links to `a.markdown` reach the second, and the report names it
