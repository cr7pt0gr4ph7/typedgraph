# User guide

These files are the source of the Typed Graph documentation. **Read it at [typedgraph.org/docs.html](https://typedgraph.org/docs.html)**, where it has search, navigation and the full help of every `tg` command.

Write a command as code, such as `tg validate`, and the website links it to its help. You only need a link of your own where it should work on GitHub too.

The website is built from the [`site/`](../../site/) folder. To see your changes while you edit, run `npm install` once and then `npm run site` in the root of the repository.

Each file is one page: `edges.md` becomes `docs/edges.html`, and `cli/check.md` becomes `docs/cli/check.html`. A new page also needs an entry in [`site/src/docs.ts`](../../site/src/docs.ts), which holds the order of the pages.
