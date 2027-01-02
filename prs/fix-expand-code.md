---
title: feat(cli): resolve links to code in tg expand with --include-code
head: claude/fix-expand-code
base: main
pr: 101
---
`tg check` accepts a link to code such as `[[src/auth.ts#login]]`, but `tg expand` failed on it with "No section found".

- `tg expand --include-code "see [[src/auth.ts#login]]"` now gives the file, the lines and the first line of the declaration. A link to a whole file gives the file. `--json` lists them under `refs`, like sections.
- A broken link to code exits 1 and says why, for example `symbol "gone" not found in "src/auth.ts"`.
- Without `--include-code`, a link to code still exits 1, but the message now names the option.
- Behind a role, a link to a hidden MDX page shows its marker only. A silent role gets the message for a missing file.

The prompt hook and the `tg_expand` MCP tool do not use the option, so they work as before.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
