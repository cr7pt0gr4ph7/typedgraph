---
title: "site(docs): link commands to their help on the command pages"
head: claude/clever-feynman-6duc0m
base: main
pr: 117
---
On [Commands](https://typedgraph.org/docs/cli.html) and its sub-pages, every mention of a `tg` command now links to the help for it, so you can go from one command to another without the sidebar or the search.

- **Commands** such as `tg validate` or `tg ontology check` lead to their section. This covers the text, tables, option descriptions and *See also*.
- **Help topics** such as `tg help diagnostics` lead to the page of the topic. A topic without a page, such as `tg help embeddings`, leads to `tg help`.
- **Options and arguments** do not matter: `tg export --format okf` leads to `tg export`, and `tg help check` to `tg check`.
- **No link to the same page:** `tg validate` stays plain on *Check*, where its help is, and so does `tg help diagnostics` on the page of that topic.

The links look like the code they are on, as the links to help topics did before. The other documentation pages and the output of `tg help` do not change.

## For writers of the documentation

In `docs/user-guide/cli.md` and the files in `cli/`, write a command as code and the website adds the link. Links written by hand still work and are only needed where the text should link on GitHub too.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. New tests check each mention on these pages and where it leads.
