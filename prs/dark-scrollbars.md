---
title: "fix(site): make scrollbars blend in in dark mode"
head: claude/inspiring-tesla-3hu4cw
base: main
pr: 119
---
In dark mode, browsers drew light scrollbars on the website, which stood out most beside the list of pages in the [documentation](https://typedgraph.org/docs/edges.html). Scrollbars now have a muted purple thumb, and the page shows behind it.

- **Every scrollbar** on the website changes: the page itself, the list of pages, wide code blocks and tables, and the text fields of the live demo.
- **Both ways to dark mode** are covered: the system setting and the button in the navigation.
- **Form controls** that the browser draws, such as the list of examples in the live demo, now use its dark look too.
- **Light mode** looks as before.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. A new test checks the scrollbar colors in both dark variants. The documentation and the live demo were also looked at in Chromium.
