## Why

Spec Kit, GSD, BMAD, Kiro and OpenFlow write requirements or criteria as list items. They are nodes of the graph, but a property comment below one was reported as belonging to nothing, or went to the story around it, because only headings took properties.

## What Changes

- **List items.** A property comment indented below a list item that is a requirement, scenario or criterion sets properties on it. An unindented comment ends the list and belongs to the heading around it, as before.
- **Deep indentation.** A comment below a nested or numbered item is read where Markdown sees a comment, also when it is indented by four spaces or more.
- **Checks.** `tg check` says that a comment below a list item has to be indented.

Out of scope: requirements written as table rows.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `section-properties`: requirements, scenarios and criteria written as list items.

## Impact

- Modifies [[openspec:section-properties#Properties of requirements and scenarios]]; adds [[openspec:section-properties#Properties of requirements in lists]].
- lat.md sections: `section-properties`, `tests/property-comments`.
- `packages/core`: the comment reader and the spec index.
