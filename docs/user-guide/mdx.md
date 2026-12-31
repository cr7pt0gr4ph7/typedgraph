---
description: "Typed notes in .mdx pages."
icon: braces
---
# MDX notes {#mdx}

*Let `tg` read the MDX pages of a documentation website as notes, and link their parts to what they implement.*

The `tg` CLI reads `.mdx` files like Markdown notes: frontmatter, headings, links and typed edges. Name them in [`notes`](cli/topics/configuration.md) with an entry that ends in `.mdx`, for example `{ "notes": ["docs/**/*.{adoc,md,mdx}"] }`; `docs` or `docs/**` reads every other kind of note, but no `.mdx` file.

`import` and `export` blocks, JSX tags and `{expressions}` are left out; Markdown between tags is read.

```mdx title="docs/setup.mdx"
---
type: Guide
---
import { Tabs, TabItem } from '../components'

# Setup

- explains:: [[limits]] \{since: "2.3"\}

<Tabs>
  <TabItem value="npm">
    ## With npm

    - depends_on:: [[registry]]
  </TabItem>
</Tabs>
```

| Form | Meaning |
| --- | --- |
| `\{since: "2.3"\}` | Edge properties. MDX reads `{…}` as JavaScript, so escape the braces; `tg check` warns about unescaped ones and reads the edge without its properties. |
| `{/* @tg: … */}` | The MDX form of the HTML comment `<!-- @tg: … -->`. An edge in it is not shown to readers, and its properties need no escaping. Other comments are left out. |
| `[[setup]]`, `[Setup](./setup)` | Finds `setup.mdx`. With `setup.md` in the same folder, `[[setup]]` is reported as ambiguous and `[Setup](./setup)` finds `setup.md`; write `setup.mdx` to name the MDX page. |

Not read: links in component attributes such as `<Card href="/setup">`, text from imported snippets, and a heading or edge that follows a tag on the same line. Obsidian, VS Code and the sidecar do not read `.mdx` files as notes, and the docs folder holds Markdown files only.

## Code annotations in MDX pages {#mdx-code}

An `.mdx` file is also scanned for [code annotations](code.md#annotations), note or not. `{/* @tg: implements:: [[reqs#Lockout]] */}` belongs to the section, the component with an `id` or the `export` right below it; else to the innermost one around it; else to the page.

In `tg cypher` these parts are `CodeSymbol` nodes, such as `docs/login.mdx#Login#Sign in` and `docs/login.mdx#^form`, and a page that is also a note is one node with its own type and `CodeFile`. `tg link` and `tg unlink` write and remove these comments.
