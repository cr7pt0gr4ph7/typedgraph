---
title: fix(cli): report a broken config in every scope of tg check
head: claude/fix-check-config
base: main
pr: 100
---
A broken `.tg/config.json` was only reported by `tg check` and `tg check md`. `tg check code-refs`, `index` and `sections` passed, although they had read the project with the default settings instead.

Every scope of `tg check` now reports a broken config and exits 1.

**May need a change in CI:** a job that runs only `tg check code-refs`, `index` or `sections` now fails if the config is broken. Running `tg check` shows what to correct.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
