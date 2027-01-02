---
title: feat(cli): read Quarto and R Markdown pages as notes
head: claude/quarto-notes
base: main
based_on: claude/rst-notes
pr: 114
---
`tg` reads `.qmd` and `.Rmd` files as it reads Markdown notes: checked by `tg check`, found by `tg locate`, `tg section` and `tg search`, and queryable with `tg cypher`.

Name them in `.tg/config.json` with an entry that ends in the extension. A folder entry alone does not take them in, as with `.mdx` and `.rst`.

```json
{ "notes": ["docs/**/*.{md,qmd,Rmd}"] }
```

A page with a property and a typed edge:

````markdown
---
title: Setup
type: Guide
---

## Install {#sec-install .unnumbered}

- explains:: [[limits]] {since: "2.3"}

```{r}
install.packages("walrus")
```
````

- **Titles.** Attributes such as `{#sec-install .unnumbered}` are not part of a title, so the section is `Install`.
- **Callouts and tabs.** Their text is read, and their titles are text, not sections.
- **Code cells** make no section, link or edge, and `tg` runs no code. Comments with `@tg:` or `@lat:` in them are read as code annotations.
- **Links.** `[[setup]]` finds `setup.qmd` or `setup.Rmd`. If `setup.md` is in the same folder, as with a `README.md` generated from `README.Rmd`, `tg check` reports the link as ambiguous. Write the extension, or leave the generated file out with `!README.md`.

## Links by heading id

`[[setup#sec-install]]` and `[Install](setup.qmd#sec-install)` reach the section `## Install {#sec-install}`, and still do when the heading is renamed. The id works wherever a title does: in notes and docs, in code annotations, and in commands such as `tg section setup#sec-install`.

- If another heading has the same text as an id, the heading wins.
- `tg check` fails when two headings of a file have the same id.
- Output still names the section by its titles.
- Behind a role, `tg_locate`, `tg_search` and `summary` in `tg_cypher` used the text of the first of several sections with the same title for all of them, and could show the text of a link to a hidden note. Each section now shows its own text. This applies to all notes and docs.

## Notes left out of `tg export`

`tg export` still writes only `.md` and `.markdown` notes. Its report named the AsciiDoc notes it left out, and now names notes in every other format too:

```
3  notes left out, since only .md and .markdown notes are exported (e.g. setup.qmd, docs/limits.rst, docs/start.mdx)
```

- When a folder has no Markdown note to export, the error names the notes left out.
- In an OKF bundle, a link to such a note is plain text instead of a link to a missing file.
- **Changed names in `--json`.** The report entries `skipped-asciidoc` and `asciidoc-link` are now `left-out` and `left-out-link`, because they cover every format. Scripts that read the old names need the new ones.
- The exit code does not change.

## Limits

- Ids that Quarto makes from titles are not link targets; only ids written in the file are.
- Not read: cross references (`@sec-install`), citations, and what shortcodes such as `{{< include >}}` or inline code put in the page.
- Quarto shows a typed edge line as text, with its properties.
- Only the CLI reads these files. Obsidian, VS Code and the sidecar do not, and the docs folder stays Markdown only.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on top of the branch this one is based on.

On 282 pages of 30 R packages, the section titles match Pandoc's in 278. How callouts, tabs and typed edge lines look was checked by rendering two small test pages with Quarto. No full Quarto or R Markdown project was rendered.
