## MODIFIED Requirements

### Requirement: Edge source
The system SHALL attach an annotation to the first symbol, tests and suites included, whose declaration starts within three lines after the end of the comment block containing the annotation, where decorators, attributes and parameter macros above a declaration count as its start; otherwise, and always in files whose language has no symbol finder, it SHALL attach to the file. Above a test whose title gives no node it SHALL attach to the innermost suite around it, else to the file. A `@tg:` annotation that attaches to something other than a declaration below it SHALL record a warning, shown by `tg check --verbose` and in the `warnings` of `tg check --json`; a `@lat:` annotation SHALL fall back silently, as in lat.md.

#### Scenario: Next declaration
- **WHEN** an annotation is directly above `function login()`
- **THEN** the edge source is the symbol `login`

#### Scenario: Test call
- **WHEN** `// @tg: verifies:: [[openspec:auth#Login#Expired token]]` is directly above `it('rejects expired tokens', ...)`
- **THEN** the edge source is the test `rejects expired tokens`, the edge has no property `test` and no warning is reported

#### Scenario: File fallback
- **WHEN** no declaration or test follows within three lines
- **THEN** the edge source is the file and a warning is reported

#### Scenario: Window counted from the comment block end
- **WHEN** a `@tg:` line is the first of a five-line comment block and `function login()` starts two lines after the block ends
- **THEN** the edge source is the symbol `login`

#### Scenario: lat annotation falls back silently
- **WHEN** a `// @lat: [[tests#Login]]` comment is followed by no declaration within three lines
- **THEN** the edge source is the file and no warning is recorded

#### Scenario: Long decorator
- **WHEN** an annotation stands above a `@pytest.mark.parametrize(…)` of six lines on `def test_add`, or above five `#[case(…)]` lines of a Rust test
- **THEN** the edge source is the test

#### Scenario: Computed title
- **WHEN** an annotation in `describe('login', …)` stands above `it('a' + b, …)`, which another test follows
- **THEN** the edge source is the suite `login`, not the other test, and a warning is reported

### Requirement: Properties of code
A comment `@tg:` followed by a property block SHALL set the properties of the block on the declaration or file an edge in its place would start at. The block SHALL stand on one line and be all the comment holds after `@tg:`; several comments of one source SHALL add up, and the last value of a property SHALL win. A comment that falls back to the file SHALL record the warning of an edge that does. A property tg derives for the node, such as `name`, `kind`, `lang` or `signature`, and on a test or suite `framework`, `parametrized`, `cases`, `mode`, `style` and `tags`, SHALL keep its value. `tg check` SHALL report a comment on a line of its own that is malformed or sets a derived property. In the code mode `annotated`, a declaration with properties SHALL be a node.

#### Scenario: Declaration
- **WHEN** `// @tg: {owner: auth-team}` stands above the method `login()` of the class `Auth`
- **THEN** `MATCH (c:CodeSymbol {owner: 'auth-team'}) RETURN c.symbol` returns `Auth#login`

#### Scenario: File
- **WHEN** no declaration follows such a comment within three lines
- **THEN** the file has the properties, and `tg check --verbose` warns that the comment is attached to the file

#### Scenario: Comment that cannot be read
- **WHEN** one comment has an unclosed block, one sets `name`, and a string literal holds the text of a property comment
- **THEN** `tg check` reports the first two with their lines and not the string

#### Scenario: Test
- **WHEN** `// @tg: {owner: auth-team}` stands above `it('rejects expired tokens', …)`
- **THEN** the test has the property, the file does not, and no warning is reported
