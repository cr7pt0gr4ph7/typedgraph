# User guide

These files are the source of the Typed Graph documentation. **Read it at [typedgraph.org/docs.html](https://typedgraph.org/docs.html)**, where it has search, navigation and the full help of every `tg` command.

The website is built from the [`site/`](../../site/) folder. To see your changes while you edit, run `npm install` once and then `npm run site` in the root of the repository.

Each file is one page: `edges.md` becomes `docs/edges.html`, and `cli/check.md` becomes `docs/cli/check.html`. A new page also needs an entry in [`site/src/docs.ts`](../../site/src/docs.ts), which holds the order of the pages.

Published addresses have to keep working. When you rename a page, add its old name to `aliases` in the frontmatter, relative to the page and without an extension:

```yaml
aliases: [finding-codes]
```

A file with `redirect-to` in its frontmatter is not a page: its address leads somewhere else. Use it for an address that no page replaces under a new name.

```yaml
redirect-to: {page: cli/check.md#tg-check}          # a page of this guide, by its file, with or without a section
redirect-to: {url: "https://typedgraph.org/blog.html"} # any other address
```

Such a file holds nothing but its frontmatter and `<!-- @tg: … -->` comments. It is not listed in `docs.ts`.
