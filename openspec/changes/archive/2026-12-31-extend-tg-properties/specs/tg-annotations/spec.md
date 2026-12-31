## ADDED Requirements

### Requirement: Properties of code
A comment `@tg:` followed by a property block SHALL set the properties of the block on the declaration or file an edge in its place would start at. The block SHALL stand on one line and be all the comment holds after `@tg:`; several comments of one source SHALL add up, and the last value of a property SHALL win. A comment that falls back to the file, also one above a test call, SHALL record the warning of an edge that does. A property tg derives for the node, such as `name`, `kind`, `lang` or `signature`, SHALL keep its value. `tg check` SHALL report a comment on a line of its own that is malformed or sets a derived property. In the code mode `annotated`, a declaration with properties SHALL be a node.

#### Scenario: Declaration
- **WHEN** `// @tg: {owner: auth-team}` stands above the method `login()` of the class `Auth`
- **THEN** `MATCH (c:CodeSymbol {owner: 'auth-team'}) RETURN c.symbol` returns `Auth#login`

#### Scenario: File
- **WHEN** no declaration follows such a comment within three lines, or a test call does
- **THEN** the file has the properties, and `tg check --verbose` warns that the comment is attached to the file

#### Scenario: Comment that cannot be read
- **WHEN** one comment has an unclosed block, one sets `name`, and a string literal holds the text of a property comment
- **THEN** `tg check` reports the first two with their lines and not the string
