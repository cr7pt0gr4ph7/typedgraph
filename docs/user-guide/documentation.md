---
description: "Link your help pages to requirements, and learn when to read them again."
icon: file-text
---
# User documentation

*Find the sections of your documentation that a change made out of date.*

With the [docs ontology](https://typedgraph.org/ontologies.html#docs), a section of your documentation names the requirement it describes, and `tg` tells you when to read it again.

## Name the files

List the files of your documentation as `docs` in [`.tg/config.json`](cli/topics/configuration.md), as folders or globs. `!` takes files back out, and the last match wins:

```json
{ "docs": ["help/**/*.{md,mdx}", "!help/drafts", "lat.md/guide.md"] }
```

MDX pages need an entry that ends in `.mdx`, as here. Files outside the lat.md docs are read as notes, without a `notes` entry.

## Link a section to a requirement

In these files, write one edge per requirement:

```markdown
## Staying signed in

You stay signed in for 30 days.

- describes:: [[openspec:auth#Token expiry]] {confidence: partial}
```

- To hide the link from readers, put it in a comment: `<!-- @tg: describes:: [[openspec:auth#Token expiry]] -->`, or `{/* @tg: describes:: [[openspec:auth#Token expiry]] */}` in an MDX page. `tg check` still follows it.
- Only the files in `docs` can describe a requirement. `tg check` warns about a `describes` edge anywhere else.
- Intent flows from requirements and code to the documentation, not back: `tg check` fails when code `implements` a help page, a decision is `motivated_by` one, or a page `constrains` a requirement. Plain links are fine both ways.

## Say what needs documentation

Without a mark, missing documentation fails nothing. Below the heading of a requirement, you can say whether it needs any:

```markdown
### Requirement: Token expiry
<!-- @tg: {docs: required} -->
```

- `docs: required`: `tg drift` (`doc-missing`), `tg trace --gaps` and `tg trace --strict` report it until a section describes it. It also works on a section of the lat.md docs, for `tg drift`.
- `docs: omit`: `tg trace --undocumented` leaves it out.

## Keep it current

Every option is listed in [Trace and review](cli/trace.md) and [Edit](cli/edit.md#tg-confirm).

|  |  |
| --- | --- |
| `tg trace --undocumented` | The requirements no documentation describes. With `--strict` it exits 1 while there are any. |
| `tg impact --since main --docs` | The sections a branch affects, one per line, through the code it changes or the requirements it edits. |
| `tg drift` | `doc-requirement-changed` when the requirement's text or a scenario changed, and `doc-code-changed` when the code that implements it did. Two findings are errors: `doc-requirement-missing` when the requirement was renamed or removed, with the new name as a suggestion, and `doc-missing` when nothing describes what is marked `docs: required`. |
| `tg confirm <section> [<requirement>] [--requirement-only] [--change name] [--write] [--base hash]` | Records that the section was read again and is right, as `reviewed` and `reviewed_code` fingerprints on the edge. Only this clears a finding; editing the text does not. `--requirement-only` stops following the code, and `--change` confirms against the text an OpenSpec change that is not archived yet gives the requirement. MCP: `tg_confirm`. |

An edge that was never confirmed is judged by git history: it is reported when the requirement or its code was committed after the section.
