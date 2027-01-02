---
title: fix(cli): let tg sync fail without an ontology
head: claude/fix-sync-no-ontology
base: main
pr: 106
---
In a vault without schema notes, `tg sync` reported that there was nothing to do and exited 0. A wrong `--schema-folder` therefore looked like a vault in order.

`tg sync` now says that no ontology is declared, names the folder it looked in and exits 2, as `tg ontology` does.

**May need a change in scripts or CI:** a job that runs `tg sync` in a vault without schema notes now fails. Remove the step there, or point `--schema-folder` at the right folder.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
