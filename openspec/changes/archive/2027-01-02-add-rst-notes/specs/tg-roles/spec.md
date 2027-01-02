## ADDED Requirements

### Requirement: Hidden links in reStructuredText
In an `.rst` note, `:doc:` and `:ref:` roles and `toctree` entries that name a hidden note SHALL be redacted as other links to it are, with their titles, also in the leading paragraph that search and queries give as a summary.

#### Scenario: Label of a hidden note
- **WHEN** a visible `.rst` page holds ``:ref:`Token rotation <rotation>` `` and the note with that label is hidden with `marker`
- **THEN** the marker stands in its place, and `Token rotation` appears nowhere
