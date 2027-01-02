## Why

Quarto and R Markdown authors give headings ids such as `{#sec-install}` so that links survive a new title. tg dropped the id, so `[[setup#sec-install]]` was a broken link in the docs folder and in code.

## What Changes

- The id written on a heading of a `.qmd` or `.Rmd` note names its section wherever a title does.
- A title wins over an id. Output keeps the ids made of titles.
- `tg check` fails on two headings with one id in a file.
- Cross references such as `@sec-install` and ids that Pandoc derives from titles are still not read.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tg-cli`: heading ids in Quarto notes.

## Impact

- Adds [[openspec:tg-cli#Heading ids in Quarto notes]].
- lat.md sections: `quarto`, `tests/quarto-notes`.
- `packages/core`: `quartoParts`, `LatIndex`; `packages/cli`: `tg check`.
