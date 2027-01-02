---
title: fix(cli): show each of several sections with the same titles behind a role
head: claude/fix-same-title-role-leak
base: main
pr: 115
---
When a file has several sections with the same titles, a role now sees each of them with its own text. Before, the text of the first one was used for all.

Say a visible file has two sections `Example`, and the role hides the decision that the second one links:

```markdown
## Example

One hour.

## Example

Two hours, see [rotating tokens](decisions.md#token-rotation).
```

| Behind the role | Before | Now |
|---|---|---|
| `tg_locate` with `Example`, second result | `Two hours, see rotating tokens.` | `Two hours, see hidden:reviewer/1a2b3c4d (Decision).` |
| `tg_search` with words from the second section of a `lat.md/` file | Not found | Found, with the same text |

`summary` in `tg_cypher` also showed the text of the link and now shows the marker.

`tg role show --content` printed only one of the two sections of a `lat.md/` file, with the line of the last and the text of the first. It now prints both, each with its own line and text. `tg role show` and `tg role list` count both, so their counts and sizes can be larger than before.

Nothing changes without a role, or where the titles in a file differ.

## Checks

New tests cover a file in `lat.md/` and a note, and fail without the fix. All tests, the type check, `tg check`, `lat check` and `tg ontology check` pass on top of `main` after #104.
