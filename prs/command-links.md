---
title: "site(docs): link commands to their help on the documentation pages"
head: claude/clever-feynman-6duc0m
base: main
pr: 117
---
Wherever the [documentation](https://typedgraph.org/docs.html) mentions a `tg` command, it now links to the help for it, so you can look up a command without the sidebar or the search.

- **Commands** such as `tg validate` or `tg ontology check` lead to their section below [Commands](https://typedgraph.org/docs/cli.html). This covers the text, tables, option descriptions and *See also* on every documentation page.
- **Help topics** such as `tg help diagnostics` lead to the page of the topic. A topic without a page, such as `tg help embeddings`, leads to `tg help`.
- **Options and arguments** do not matter: `tg export --format okf` leads to `tg export`, and `tg help check` to `tg check`.
- **No link to the same page:** `tg validate` stays plain on *Check*, where its help is, and so does `tg help diagnostics` on the page of that topic.

In the text these look like other links. In the help of a command they keep the color of commands, as the links to help topics did before. Headings and code blocks have no such links, and the output of `tg help` does not change.

## For writers of the documentation

In `docs/user-guide/`, write a command as code and the website adds the link. Links written by hand still work and are only needed where the text should link on GitHub too.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. New tests check each mention on the documentation pages and where it leads.
