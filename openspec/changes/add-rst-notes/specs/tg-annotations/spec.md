# Spec Delta

## ADDED Requirements

### Requirement: Annotations in reStructuredText comments
In an `.rst` file the scan SHALL read `.. @tg: type:: [[Target]] {props}` as an annotation of the file, whether or not the file is a note. In a note it SHALL also be a hidden edge of the section it stands in, as an `@tg:` comment in a Markdown note is, and SHALL count once. In other files `..` SHALL NOT start a comment.

#### Scenario: Comment in a note
- **WHEN** an `.rst` note holds `.. @tg: implements:: [[openspec:auth#Login]]`
- **THEN** `tg edges` lists the edge once, `tg cypher` returns it once from the note, and a broken target is reported once
