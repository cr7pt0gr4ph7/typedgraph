# Spec Delta

## MODIFIED Requirements

### Requirement: Finding codes and severities
Every finding SHALL carry a stable code, a severity of error or warning, a vault-relative path and a 1-based line when known. Codes SHALL be the TGS diagnostic names for schema findings, `edge-syntax` for malformed edge lines or property blocks, `style` for invalid visualization values, `embed` for edge embed problems, `missing-ontology` for a schema folder without schema notes, `schema-note-extension` for a `.markdown` file there that looks like one, `invalid-config` for a broken `.tg/config.json`, and `frontmatter-yaml` for Markdown frontmatter or an AsciiDoc leading block that is not a valid YAML mapping. Declaration problems (`invalid-declaration`, `unsupported-version`, `duplicate-declaration`), `missing-ontology` and `invalid-config` SHALL be errors and all other findings warnings.

#### Scenario: Code on every finding
- **WHEN** a note has a disallowed edge
- **THEN** the finding has code `edge-not-allowed`, severity warning, the note path and the edge's line

#### Scenario: Declaration error
- **WHEN** a schema note declares `edges: 5`
- **THEN** the finding has code `invalid-declaration` and severity error

#### Scenario: Invalid frontmatter
- **WHEN** a Markdown note's frontmatter does not parse, another's is a YAML list, and an AsciiDoc note's leading block is not YAML
- **THEN** each of the three notes has exactly one `frontmatter-yaml` warning, and only the unparseable Markdown note's message says `not valid YAML`
