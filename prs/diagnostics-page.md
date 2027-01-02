---
title: docs(site): rename the finding codes page to Diagnostics
head: claude/gifted-keller-iavc4c
base: main
pr: 113
---
The documentation page that explains the codes of `tg check`, `tg validate` and the other checks is now called **Diagnostics**, like the help topic `tg help diagnostics` that it shows.

- **New address:** `docs/cli/topics/diagnostics.html`. The sidebar, *Additional topics* and the links from `tg check` and `tg drift` lead there.
- **Old links keep working:** `docs/cli/topics/finding-codes.html` forwards to the new page and keeps the anchor, so `finding-codes.html#tg-check` still opens that section.

The content of the page is the same, and `tg` itself does not change.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. A new test covers the forwarding.
