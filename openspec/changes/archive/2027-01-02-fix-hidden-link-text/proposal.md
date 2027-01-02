## Why

A role replaces links to hidden sections by a marker, but the leading paragraph that search, `locate` and `summary` in queries show had already lost the destinations of its Markdown links. The text of `[rotating tokens](decisions.md#token-rotation)` therefore stayed, which can give the title of a hidden section away.

## What Changes

- The leading paragraph is redacted as it is written, before link and tag syntax is dropped from it. This covers the text of `<a href>` links and components of MDX pages too.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tg-roles`: redaction covers the leading paragraph given as a summary.

## Impact

- Modifies [[openspec:tg-roles#Hidden links in visible text]].
- lat.md sections: `cli`, `tests/tg-roles`.
- `packages/core`: `parseMarkdown` keeps the lines of the leading paragraph; `packages/cli`: the role lens.
