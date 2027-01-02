---
title: test(cli): cover AsciiDoc notes in the OKF export and check
head: claude/okf-asciidoc-export-test
base: main
pr: 108
---
Adds a command-level test for how `tg export <out> --format okf` treats `.adoc` notes. Nothing changes for users: 0.49.0 already behaves this way.

For a folder with `b.adoc` and a note `a.md` that links to it, the test checks that

- the change report lists `b.adoc` as `skipped-asciidoc` and counts the links to it as `asciidoc-link`, not as broken links,
- the links are written as plain text, and a typed edge keeps its type (`appears_in:: b`),
- `tg okf check` still reads only the `.md` file.

The existing test of the command covers the skipped note and a plain link in the printed report, but not the link count, typed edges or `tg okf check`.

## Checks

The full test suite, the type check of the CLI, `tg check`, `lat check` and `tg ontology check` pass on the branch.
