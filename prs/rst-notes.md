---
title: feat(cli, vscode): read reStructuredText pages as notes
head: claude/rst-notes
base: main
based_on: claude/note-extensions-upstream
pr: 111
---
`tg` reads `.rst` files, such as the pages of a Sphinx project, as it reads Markdown notes: checked by `tg check`, found by `tg locate`, `tg section` and `tg search`, and queryable with `tg cypher`.

Name them in `.tg/config.json` with an entry that ends in `.rst`. A folder entry alone does not take them in, as with `.mdx`.

```json
{ "notes": ["docs/**/*.{md,rst}"] }
```

A page with properties and typed edges:

```rst
:type: Decision
:status: accepted

Session cache
=============

Sessions live in Redis.

- motivated_by:: [[limits]] {since: "2.3"}
- motivated_by:: :ref:`session-limit`
```

- **Properties** are the field list before the title, which Sphinx does not show. Docutils alone shows it as a table.
- **Links.** `:doc:`, `:ref:` and `toctree` entries are links to the notes they name, next to wiki links. `:doc:` and `:ref:` can also be the target of an edge line.
- **Edges readers do not see** are written as `.. @tg: implements:: [[x]]`.
- **New warnings in `tg check`.** An edge line whose `:doc:` or `:ref:` target is not found, and a wiki link such as `[[private_]]`, which reStructuredText reads as a reference. `[[private\_]]` works in both.
- **Roles** that hide a note also hide its name in `:doc:`, `:ref:` and `toctree`.

Python and docutils are not needed.

## VS Code

The extension shows the `.rst` files of the workspace in the graph and the Backlinks view, with the same properties, links and edges. It reads all of them, without a `notes` entry; the new setting `typegraph.rst` turns that off. Links stay right when a page, a label or a `conf.py` is added, moved or removed.

## Limits

- Not read: text from `include` and `autodoc`, `:glob:` in a `toctree`, links in a title, and links to other projects.
- Obsidian and the sidecar do not read `.rst`, VS Code writes no inverse edges into `.rst` files, a type's template cannot be one, `tg export` leaves the files out, and the docs folder stays Markdown only.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.

On 3,581 `.rst` files of 31 Python projects, section titles and levels agree with docutils in 98% of the files. The differences seen were mostly in how markup inside a title is spelled out. Which links are found was not compared with Sphinx, and no Sphinx site was built with the final version. The extension was tested through its index, not in a running VS Code.
