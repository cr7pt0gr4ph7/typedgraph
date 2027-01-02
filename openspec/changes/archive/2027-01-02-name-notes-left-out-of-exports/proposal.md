## Why

`tg export` writes only Markdown notes. A project that keeps pages as `.mdx`, `.rst`, `.qmd` or `.Rmd` got a smaller export that said "Verified" and did not mention the missing pages. Only AsciiDoc notes were named.

## What Changes

- The report of both formats counts the notes left out for their format and names up to three.
- When there is no Markdown note at all, the error names them too.
- In an OKF bundle, a link to such a note is plain text, as it was for AsciiDoc notes. A link finds an exported note first.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `lat-vault-integration`: notes left out of exports.
- `okf-compat`: AsciiDoc notes are reported as left out, like the others.

## Impact

- Adds [[openspec:lat-vault-integration#Notes left out of exports]].
- `--json` reports have the kinds `left-out` and `left-out-link` in place of `skipped-asciidoc` and `asciidoc-link`.
- lat.md sections: `cli`, `okf`, `quarto`, `rst`, `tests/note-extensions`.
- `packages/core`: `exportLattice`, `exportOkf`; `packages/cli`: `tg export`.
