---
title: "feat(explorer): open links to source beside the page"
head: claude/explorer-source-links-in-sidebar
base: main
pr: 123
---
In `npx @typedgraph/explorer`, a link to code in the text of a requirement, capability or design doc led away to the file's own page. It now opens the code in the right pane, and the page you are reading stays.

- **Where it works.** In the rendered text, in the Markdown view, and in comments of source that is already shown in the right pane.
- **Address.** Going back closes the source again. A link that is copied or opened in a new tab shows the page and the source together.
- **Static sites** made with `build` behave the same.
- **Unchanged.** Results of the search still open the file's own page, and so do links on that page itself.

## Checks

Type checks, the full test suite, `tg check`, `lat check`, `tg ontology check` and `openspec validate --strict` pass. New browser tests follow such links from a design doc, from a requirement in both views and from a file's own page, and check their address in a static site.
