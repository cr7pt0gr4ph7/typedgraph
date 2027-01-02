## ADDED Requirements

### Requirement: Properties in MDX notes
In an MDX note a comment `{/* @tg: {key: value, ...} */}` SHALL set the properties a comment in the same place of a Markdown note sets, on the note or on the section around it, and `tg check` SHALL report it in the same cases. A section that also has a node from a code annotation SHALL be that one node, with its properties and both labels, `CodeSymbol` and `Section`.

#### Scenario: Comments of an MDX note
- **WHEN** an MDX note has `{/* @tg: {owner: docs-team} */}` above its title and `{/* @tg: {audience: admins} */}` below `## Sign in`
- **THEN** the note has `owner: docs-team`, its section `Sign in` is a `Section` node with `audience: admins`, and `tg check` reports an unreadable comment with its line

#### Scenario: Section with properties and an annotation
- **WHEN** the section `Sign in` also holds `{/* @tg: implements:: [[reqs#Lockout]] */}` and the code layer is on
- **THEN** `MATCH (s:Section {audience: 'admins'})-[:implements]->(r) RETURN r.title` finds `Lockout`, and the page contains one node for the section
