# Design

## Context

See proposal.md for the motivation. Quarto and R Markdown are Pandoc's Markdown with code cells. Most of a page already reads as Markdown; headings with attributes and fenced divs do not.

## Goals / Non-Goals

**Goals:**
- A page has the sections a reader sees in the rendered page, under the titles the reader sees.

**Non-Goals:**
- Running cells, computing inline code, following `{{< include >}}` or child documents.
- Cross references (`@sec-setup`) and citations as links.
- Explicit heading ids as link targets of their own. A link with one already ends at the note.
- Other hosts: Obsidian, VS Code, the sidecar.

## Decisions

**1. Converted to Markdown before any reader sees it,** as MDX is, with every line number kept.

**2. No Pandoc.** The conversion knows headings, div lines and fences, and needs no dependency.
- Rejected: calling `pandoc`. It would have to be installed, and gives no line numbers for this format.

**3. Only valid Pandoc attributes leave a heading.** `## Set {a, b}` keeps its braces, as Pandoc keeps them.

**4. The titles of callouts and tabs are text.** Quarto takes these headings out of the outline. As sections they would also take in everything that follows the callout or the tabs.
- Rejected: tabs as sections. `tg locate` would find a tab by name, but the text after the tabs would belong to the last one.

**5. Edge properties stay unescaped.** Quarto shows `{since: "2.3"}` as text; nothing fails.

**6. The files stay code.** Annotations in them were read before, and `lat check` reads them too. In a note, edge lines come from the note and `@tg:` comments from the scan, so none counts twice.

**7. An entry has to end in the extension,** as for MDX, so an upgrade brings no new findings.
