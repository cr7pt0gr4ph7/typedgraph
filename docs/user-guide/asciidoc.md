---
description: "Typed notes in .adoc files."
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

A link without an extension matches `.md` and `.adoc` notes; when both exist it is reported as ambiguous. Obsidian, VS Code and the sidecar index AsciiDoc files by default (a setting turns it off); `tg` reads the files matched by `notes` in `.tg/config.json`, for example `{ "notes": ["book", "!book/drafts"] }` (files, folders or globs; a folder means its `.md`, `.markdown`, `.adoc` and `.asciidoc` files, and [MDX](mdx.md), [reStructuredText](rst.md), [Quarto and R Markdown](quarto.md) need their own entries). `tg init` proposes entries for the `.adoc` and `.asciidoc` files it finds. `tg export` leaves AsciiDoc notes out and says so. Details are in [TGS 0.3](https://typedgraph.org/spec/tgs/v0.3/#2-1-asciidoc-notes).

## Files named .markdown and .asciidoc {#note-extensions}

The CLI, Obsidian, VS Code and the sidecar read `.markdown` files as `.md` notes, and `.asciidoc` files as `.adoc` notes. A folder in `notes` takes them in. If you upgrade from version 0.49 or earlier, `tg check` and `tg ontology check` can therefore report findings in such files below a folder you already list; an entry such as `!docs/**/*.markdown` takes them out.

A link without an extension finds these files too, and so does one that ends in `.md` or `.adoc` when no file has that exact name. Two files of one name in a folder, such as `setup.md` and `setup.markdown`, make `[[setup]]` ambiguous; write the extension to name one. An `include::` always names its file exactly.

The setting that turns AsciiDoc off covers `.asciidoc`. The docs folder takes `.md` files only. Obsidian's graph view edits the properties of `.md` notes only.

A `.markdown` file in the schema folder (`Types/` by default) is a schema note too. New schema notes are `.md` files, and so are the ones `tg init` and `tg upgrade` install, so keep the names of those. If `Person.md` and `Person.markdown` both declare `Person`, `tg validate` reports an error.

`tg export` writes `.markdown` notes as `.md` and changes the links to them. If `a.md` exists too, `a.markdown` becomes `a-markdown.md` and the report says so.
