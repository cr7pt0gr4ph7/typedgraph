---
title: fix(cli): accept paths and folders in tg harvest --file
head: claude/fix-harvest-file
base: main
pr: 103
---
`tg harvest --file` only matched a path written exactly as from the project root. Any other spelling silently gave no candidates.

It now also accepts:

- `./src/auth.ts` and absolute paths
- a folder, such as `src/auth`, for candidates that touched any file in it

This matches what `tg edges --file` accepts.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
