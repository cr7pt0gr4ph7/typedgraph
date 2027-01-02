---
title: fix(cli): report a usage error for tg expand without text
head: claude/fix-expand-empty
base: main
pr: 102
---
`tg expand` without any text printed an empty line and exited 0, so a forgotten argument looked like success.

It now exits 2 and says what to do:

```
no text to expand; give it as an argument, or use --stdin to read it from standard input
```

Empty text from `--stdin`, or an empty argument such as `tg expand "$TEXT"`, still exits 0.

**May need a change in scripts:** a script that runs `tg expand` with no argument at all, for example through an unquoted empty variable, now gets exit code 2. Quote the variable or use `--stdin`.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
