---
description: "Typed notes in .qmd and .Rmd pages."
icon: file-text
---
# Quarto and R Markdown notes {#quarto}

*Let `tg` read the `.qmd` and `.Rmd` pages of a Quarto or R Markdown project as notes.*

The `tg` CLI reads `.qmd` and `.Rmd` files like Markdown notes: frontmatter, headings, links and typed edges. Name them in [`notes`](cli/topics/configuration.md) with an entry that ends in the extension, for example `{ "notes": ["docs/**/*.{md,qmd,Rmd}"] }`; `docs` or `docs/**` does not read them.

````markdown title="docs/setup.qmd"
---
title: Setup
type: Guide
---

## Install {#sec-install .unnumbered}

::: {.callout-tip}
## Use a mirror
It is faster.
:::

- explains:: [[limits]] {since: "2.3"}

```{r}
#| label: setup
install.packages("walrus")
```
````

| Form | Meaning |
| --- | --- |
| `## Install {#sec-install}` | The section `Install`. `[[setup#sec-install]]` and `[Install](setup.qmd#sec-install)` reach it too, and still do when you rename the heading. |
| `::: {.callout-tip}` | The lines of a div are left out and its text is read. The title of a callout or a tab is text, not a section. |
| ```` ```{r} ```` | A code cell makes no section, link or edge. `tg` runs no code. |
| `[[setup]]`, `[Setup](./setup)` | Finds `setup.qmd` or `setup.Rmd`. With `setup.md` in the same folder, `[[setup]]` is reported as ambiguous; write the extension. |

An id works wherever a link to a section does, such as in `tg section setup#sec-install` or a code annotation. If another heading has the same text as an id, the heading wins. `tg check` fails when two headings of a file have one id. Ids that Quarto makes from titles are not link targets.

A `README.md` generated from `README.Rmd` is such a pair; a `!README.md` entry leaves it out. Not read: cross references (`@sec-install`), citations, and what `{{< include >}}`, other shortcodes or inline code put in the page. Quarto shows a typed edge line as text. Obsidian, VS Code and the sidecar do not index these files, `tg export` leaves them out and says so, and the docs folder holds Markdown files only.

Both kinds of file are also scanned for [code annotations](code.md#annotations), notes or not.
