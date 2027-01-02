---
title: feat(cli): one finding shape and consistent colors for findings and diffs
head: claude/diagnostic-colors
base: main
pr: 112
---
Every command that reports findings now prints and serializes them the same way, and colored output names more of what it shows, so themes can style each part on its own.

# Findings in text output

- **`tg drift`, `tg review`, `tg record` and `tg link`** print findings as `tg validate` does: `file:line: severity code: message`, with gray locations and codes, red errors, yellow warnings and highlighted `[[links]]`.
- **Count lines and verdicts** of `tg drift` and `tg review` are red when there are errors, yellow when only warnings remain and green otherwise, as the count line of `tg validate` is.
- **Names in messages are styled.** `tg drift` colors section ids, commits, the working tree, tickets and dates, and prints the `reviewed` marker it suggests in its own style. `tg check` now also styles its index, coverage and leading-paragraph findings, including the lines to add below an index finding. `tg review`, `tg record` and `tg link` keep the styles of the findings they pass on. The schema errors of `tg validate` style the keys they quote.

# One finding shape in `--json`, MCP and SARIF (breaking)

Each finding has `code`, `severity` (`error`, `warning` or `info`), `file`, a 1-based `line` (null for a whole file), an optional `column` and `message`, plus fields of its own such as the `target` of `tg check`.

When upgrading:

- `kind` is now `code` in `tg check`, `tg ontology check`, `tg okf check`, `tg export`, `tg record` and `tg link`.
- `path` is now `file` in `tg validate`.
- Every finding has a `severity`, and `tg check` and `tg okf check` list every severity in one `findings` array.

# Diffs

Every printed diff uses the diff style keys (`diffHeader`, `diffAdded`, `diffRemoved`, `diffUnchanged`, `diffHunk`). Before, the dry runs of `tg record` and `tg link` borrowed the heading, success, error and location styles, so a theme that styled diffs did not reach them. The other diffs, from `tg init`, `tg upgrade`, `tg migrate`, `tg sessions enable` and `tg role agent`, already used these keys.

# Themes

- **New style keys:** `wikiLink` for `[[links]]`, `link` for a section or file that a message names, `diagnosticLocation` for the `file:line` of a finding, `commitHash`, `commitRef`, `ticket`, `date` and `suggestion`. `tg help themes` describes each of them.
- **Existing themes** no longer underline `[[links]]`. All of them except `monochrome` give `link` and `wikiLink` the same style.
- **The color-schemes page** (`scripts/color-schemes/`) now shows every command that prints colors, including `tg drift`, `tg review`, `tg impact`, `tg record`, `tg link` and `tg sessions enable --dry-run`, sorted by name.

# Checks

The type check and the full test suite pass, as do `tg check`, `lat check` and `tg ontology check`. New tests cover the finding shape, the colors of drift messages, finding locations and the colored diff of a `tg link` dry run under a custom theme.
