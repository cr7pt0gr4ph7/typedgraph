## ADDED Requirements

### Requirement: Sections with the same titles
Where several sections of a file have the same titles, each result of `tg_section`, `tg_locate`, `tg_search` and `summary` in `tg_cypher` about one of them SHALL show that section's own text and leading paragraph, redacted as the role requires, and not those of the first. `tg role list` and `tg role show` SHALL count each, and `--content` SHALL print each.

#### Scenario: Link in the second section
- **WHEN** a visible file has two sections `Example`, the second links a hidden note as `[rotating tokens](rotation.md)`, and `tg_locate` asks for `Example`
- **THEN** each of the two is shown with its own leading paragraph, and `rotating tokens` appears nowhere

#### Scenario: Content and counts
- **WHEN** a role sees a docs file with two sections `Example`
- **THEN** `tg role show --content` prints both, each with its own line and text, and both count in `tg role show` and `tg role list`
