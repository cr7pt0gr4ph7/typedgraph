---
description: "Typed notes in .rst pages."
icon: file-text
---
# reStructuredText notes {#rst}

*Let `tg` read the `.rst` pages of a Sphinx project as notes.*

The `tg` CLI reads `.rst` files, such as the pages of a Sphinx project, like Markdown notes. Name them in [`notes`](cli/topics/configuration.md) with an entry that ends in `.rst`, for example `{ "notes": ["docs/**/*.{md,rst}"] }`; `docs` or `docs/**` reads no `.rst` file. Typed edges are written as in Markdown, and Sphinx shows them as a list.

```rst title="docs/cache.rst"
:type: Decision
:status: accepted

Session cache
=============

Sessions live in Redis.

- motivated_by:: [[limits]] {since: "2.3"}
- motivated_by:: :ref:`session-limit`
```

| Form | Meaning |
| --- | --- |
| `:type: Decision` | A property, in the field list before the title. Sphinx does not show these fields; docutils alone shows them as a table. Values may be `[a, b]`, a number or a bullet list. A field without a value, such as `:orphan:`, is no property. |
| ``:doc:`/ops/limits` ``, ``:ref:`session-limit` `` | A link to the page, or to the page with that label. Entries of a `toctree` are links too. In an edge line `tg check` warns when the target is not found; elsewhere it leaves that to Sphinx. |
| `.. @tg: implements:: [[x]]` | An edge readers of the page do not see. It takes wiki links, not roles. |
| `[[private\_]]` | A name that ends in `_` needs the backslash, because reStructuredText reads `private_` as a reference. `tg check` warns without it. |
| `[[setup]]` | Finds `setup.rst`. With `setup.md` in the same folder it is reported as ambiguous; write `setup.rst`. |

Not read: text from `include` and `autodoc`, `:glob:` in a `toctree`, roles such as `:class:`, links to other projects, Markdown links such as `[Setup](setup.rst)` in the text, and a link in a title. Obsidian, VS Code and the sidecar do not index `.rst` files, `tg export` leaves them out, and the docs folder holds Markdown files only.

An `.rst` file is also scanned for [code annotations](code.md#annotations), note or not.
