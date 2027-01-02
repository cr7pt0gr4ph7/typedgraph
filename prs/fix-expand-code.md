---
title: feat(cli): resolve links to code in tg expand with --code
head: claude/fix-expand-code
base: main
pr: 101
---
`tg check` accepts a link to code such as `[[src/auth.ts#login]]`, but `tg expand` failed on it with "No section found". The new option `--code off|annotated|all` says which links to code it resolves, with the same levels as in `tg cypher`:

| Level | Links to code that are resolved |
|---|---|
| `off` (default) | None, as before |
| `annotated` | Those to files and symbols with an `@lat` or `@tg` comment, and to the code such comments point at |
| `all` | Every link that `tg check` accepts |

- `tg expand --code all "see [[src/auth.ts#login]]"` gives the file, the lines and the first line of the declaration. A link to a whole file gives the file. `--json` lists them under `refs`, like sections.
- A link to code that the level leaves out exits 1, and the message names `--code all`.
- With `annotated` or `all`, a broken link to code exits 1 and says why, for example `symbol "gone" not found in "src/auth.ts"`.
- Behind a role, a link to a hidden MDX page shows its marker only. A silent role gets the message for a missing file.

`TG_CODE` does not change the default, unlike in `tg cypher` and `tg dashboard`. The prompt hook and the `tg_expand` MCP tool do not use the option, so they work as before.

## Checks

Type checks, the full test suite, `tg check`, `lat check`, `tg ontology check` and the website build pass on the branch.
