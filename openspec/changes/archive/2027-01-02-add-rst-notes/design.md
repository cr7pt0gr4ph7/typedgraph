# Design

## Context

See proposal.md for the motivation. MDX notes set the pattern: a format is converted to Markdown once, and no reader of edges, sections, chunks or search text knows about it.

Rendering was checked with docutils 0.23.2 and Sphinx 9.2.0. Counts come from the 3,580 `.rst` files in the source packages of 34 widely used Python projects.

## Goals / Non-Goals

**Goals:**
- An `.rst` note gives what the same text as `.md` gives.
- A page with properties and edges still builds in Sphinx without warnings.

**Non-Goals:**
- Running directives: `include`, `autodoc` and generated pages.
- Links that need more than the notes: intersphinx, `autosectionlabel`, and Python roles such as `:class:`.
- `:glob:` in a `toctree`, used by 10 of 395.
- `.rst` in the docs folder, and hosts other than the CLI.
- `tg export`: both formats leave `.rst` notes out, as they do `.mdx`. The report counts links to them as links outside the export and does not name the files.

## Decisions

**1. Converted to Markdown, line by line.** Titles become `#` headings, literal blocks and code directives become fenced code, and every line keeps its number.
- Rejected: docutils. It needs Python at runtime.
- Rejected: a separate parser, as AsciiDoc has. AsciiDoc needs one because its edges stand in comments; here they stand in the text, as in Markdown.

**2. Properties are a field list before the title**. A value is read as YAML, so `[a, b]` is a list and `3` a number; a value that starts with `[[`, or that YAML cannot read, is text. A bullet list is a list. A field without a value, such as `:orphan:`, is no property. Fields after the title are text, because Sphinx shows them.

**3. `:doc:`, `:ref:` and `toctree` are links**. `:doc:` paths are relative to the page; those that start with `/` begin at the nearest folder above it that holds `conf.py`, else at the project root. `:ref:` labels are looked up in an index of all `.rst` notes. The first note in path order wins when two define one label.

**4. Only edge lines report a missing target.** A role or `toctree` entry in the text that finds no note is passed over: Sphinx checks those itself, and the target may be generated or belong to another project.

**5. A line that starts with `.. ` is no edge line.** Otherwise ``.. seealso:: :ref:`x` `` would be an edge of the type `seealso`.

**6. A wiki link whose name ends in `_` is reported.** reStructuredText reads `b_` in `[[b_]]` as a reference and fails. `[[b\_]]` works, and tg drops the backslash.

**7. `.. @tg:` comments are read by the code scan,** which covers `.rst` files by default: the row for `.rst` in the table of note extensions has `scanned: true`, and `ownEntry`. In a note such a comment is also an edge of the note, see C, and counts once.
- `.. @lat:` is not read, because `lat check` does not read it either.

**8. Ids and links follow MDX.** Section ids keep `.rst`, a link without an extension finds an `.rst` note, and `setup.md` beside `setup.rst` makes `[[setup]]` ambiguous.

## Settled Questions

The user chose the recommended option in all three.

**A. Where do properties stand?**

| | Field list (recommended) | Comment block |
|---|---|---|
| Written as | `:type: Decision` before the title | `.. tg:` with indented YAML below |
| Sphinx | hidden | hidden |
| docutils alone | shown as a table | hidden |
| Values | text, numbers, flat lists | all of YAML |
| Existing files | 217 start with fields, nearly all `orphan` or `LastChanged…` | 115 start with a comment, so a marker is needed |

The field list is the page metadata Sphinx itself defines, so other tools see it too. The comment block is better if pages are published with docutils alone, or if properties need nested data.

**B. Which links does the first version read?**

| Form | Uses | Cost |
|---|---|---|
| `:doc:` | 1,148 | small |
| `:ref:` | 7,190, of which 76% lead to another file, 18% stay in the file and 6% are not found | an index over all notes |
| `toctree` | 2,844 entries | small once `:doc:` works |

Recommended: all three. Without `:ref:` most links between pages are missing. `toctree` adds an edge from each index page to its chapters, as a list of links in a Markdown index does.

**C. Is `.. @tg: implements:: [[x]]` an edge of the note?**

In Markdown and MDX notes, an edge in an `@tg:` comment is an edge of the note that the page does not show. Recommended: the same here. The comment becomes `<!-- @tg: … -->` in the conversion, so the rules that count a hidden edge once and let it end at a whole note apply as they are. Otherwise the comment is an annotation of the file only, which `tg edges` and `tg trace` list and `tg cypher` does not show.
