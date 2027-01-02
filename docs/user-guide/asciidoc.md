---
description: "Typed notes in .adoc and .mdx files."
icon: file-text
---
# AsciiDoc notes {#asciidoc}

*Use AsciiDoc files as notes, with the same typed links and properties as Markdown.*

An `.adoc` file is a note like a Markdown one. Everything the graph reads hides in a comment or a header attribute, so Asciidoctor renders the file exactly as it would without it.

```asciidoc title="Notes/Metagraphs.adoc"
////
type: Chapter
status: draft
////
= Metagraphs
:tg-pages: 12

// @tg: cites:: [[Pavlyshyn 2024]] {page: 12}
[#definition]
== Definition

A metagraph generalizes a hypergraph.
```

| Form | Meaning |
| --- | --- |
| leading `////` block | YAML properties, as frontmatter; `type` gives labels. A block that is not YAML is reported. |
| `:tg-key: value` | A property with a one-line YAML value. The leading block wins when both set a key. |
| `// @tg: type:: [[X]]` | A typed edge. A `////` block starting with `@tg` holds one edge per line. Edge syntax outside a comment is not an edge. |
| anchoring | A comment above a heading belongs to that section; elsewhere to the section it sits in. The edge records it as `section`. |
| `xref:`, `<<…>>` | Plain links when link edges are on. |
| `include::` | An ordered `includes` edge with `leveloffset`, `tags` and `lines`; a source file include ends at its code node. |

A link without an extension matches `.md` and `.adoc` notes; when both exist it is reported as ambiguous. Obsidian, VS Code and the sidecar index `.adoc` files by default (a setting turns it off); `tg` reads the files matched by `notes` in `.tg/config.json`, for example `{ "notes": ["book", "!book/drafts"] }` (files, folders or globs; a folder means its `.md` and `.adoc` files, and [MDX](#mdx) needs its own entry). `tg init` proposes entries for the `.adoc` files it finds. The OKF export skips AsciiDoc notes. Details are in [TGS 0.3](https://typedgraph.org/spec/tgs/v0.3/#2-1-asciidoc-notes).

## MDX notes {#mdx}

The `tg` CLI reads `.mdx` files like Markdown notes: frontmatter, headings, links and typed edges. Name them in `notes` with an entry that ends in `.mdx`, for example `{ "notes": ["docs/**/*.{adoc,md,mdx}"] }`; `docs` or `docs/**` reads only `.md` and `.adoc` files. `import` and `export` blocks, JSX tags and `{expressions}` are left out; Markdown between tags is read.

```markdown title="docs/setup.mdx"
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

An `.mdx` file is also scanned for code annotations, note or not. `{/* @tg: implements:: [[reqs#Lockout]] */}` belongs to the section, the component with an `id` or the `export` right below it; else to the innermost one around it; else to the page. In `tg cypher` these parts are `CodeSymbol` nodes, such as `docs/login.mdx#Login#Sign in` and `docs/login.mdx#^form`, and a page that is also a note is one node with its own type and `CodeFile`. `tg link` and `tg unlink` write and remove these comments.
