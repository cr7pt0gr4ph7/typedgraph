---
title: docs(site): rename the finding codes page to Diagnostics, with redirects in frontmatter
head: claude/gifted-keller-iavc4c
base: main
pr: 113
---
The documentation page that explains the codes of `tg check`, `tg validate` and the other checks is now called **Diagnostics**, like the help topic `tg help diagnostics` that it shows.

- **New address:** `docs/cli/topics/diagnostics.html`. The sidebar, *Additional topics* and the links from `tg check` and `tg drift` lead there.
- **Old links keep working:** `docs/cli/topics/finding-codes.html` forwards to the new page and keeps the anchor, so `finding-codes.html#tg-check` still opens that section.

The content of the page is the same, and `tg` itself does not change.

## Redirects for writers of the documentation

Files in `docs/user-guide/` can now declare redirects in their frontmatter, so nobody has to write a forwarding page by hand.

- **`aliases`** lists the former addresses of a page, relative to it and without `.html`. *Diagnostics* uses it for its old name:

  ```yaml
  aliases: [finding-codes]
  ```
- **`redirect-to`** makes a file a redirect instead of a page. It leads to a page of the documentation, with or without a section, or to any other address. `docs/` now leads to the overview this way.

  ```yaml
  redirect-to: {page: cli/check.md#tg-check}
  redirect-to: {url: "https://typedgraph.org/docs.html"}
  ```

  Such a file holds nothing but its frontmatter and `<!-- @tg: … -->` comments.

The anchor of the old link is kept, unless the redirect names a section. The build fails when a redirect leads to a missing page or section, when its address is taken, or when a redirect file has other content.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. New tests cover the forwarding, both kinds of redirect and the mistakes the build refuses.
