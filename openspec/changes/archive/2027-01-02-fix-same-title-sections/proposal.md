## Why

Sections of one file may have the same titles, such as two `Example` headings, and then share their id. Behind a role, results looked the text up by that id, so each of them was shown with the text of the first. The leading paragraph of a later one was not redacted either, and the text of a link to a hidden note stayed in it.

## What Changes

- Behind a role, `locate`, `search` and `summary` in queries show each section's own text, redacted.
- `tg role show --content` prints each of them. It printed one, with the line of the last and the text of the first. `tg role show` and `tg role list` count each.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tg-roles`: sections with the same titles are told apart.

## Impact

- Adds [[openspec:tg-roles#Sections with the same titles]].
- lat.md sections: `cli`, `tests/tg-roles`.
- `packages/cli`: the role lens, and its callers in `section`, `locate` and `search`.
