## Why

`tg` follows a requirement to the code that implements it and the tests that verify it, but not to the page that describes it to readers. A requirement or its code can change and nothing says which part of the documentation is now wrong. `tg trace` knows which lat.md file lists a capability in its frontmatter, which is too coarse to act on, and `tg drift` compares code with intent and lat.md with code, never documentation with a requirement.

## What Changes

- **A `docs` ontology** in the gallery with one edge type, `describes`, from a section of the user documentation to the requirement it describes: the counterpart of `implements`, for text instead of code.
- **`docs` in `.tg/config.json`** lists the folders or globs of the user documentation, `!` to take files out. An `.mdx` file needs an entry that ends in `.mdx`, as in `notes`. Only these files can describe a requirement.
- **Intent flows one way.** `tg check` fails when a requirement, a decision or code takes its intent from the user documentation.
- **`tg trace` lists the sections that document a requirement**, and `--undocumented` the requirements that none describes.
- **`tg impact` lists the documentation a change affects**; `--docs` prints only that, one section per line, and documentation the change removed is listed as lost.
- **`tg drift` reports outdated documentation**: `doc-requirement-changed`, `doc-code-changed` and, as an error, `doc-requirement-missing`.
- **`tg confirm`** records that a section was read again and is right, as fingerprints on the edge. Until then the finding stays, also after the text was edited.
- **`docs: required` and `docs: omit`** below a requirement's heading say whether it needs documentation: `tg drift` and `tg trace --strict` fail on a required one without any, `--undocumented` leaves out an omitted one.
- In a guide outside `lat.md/` a `describes` edge starts at its section.
- `tg_confirm` over MCP, and the bundled skills tell agents how to keep documentation current.

## Capabilities

### New Capabilities

- `tg-docs-trace`: which documentation describes which requirement, and whether it is still current.

### Modified Capabilities

- `ontology-gallery`: the `docs` ontology.
- `tg-write`: `tg confirm`, and what it may write.
- `tg-agent-integration`: `tg_confirm` and the skills.

## Impact

- `packages/core/src/openspec/`: a requirement's whole text, with the text pending changes give it; `describes` links in the trace.
- `packages/cli/src/documents.mts` (new): the state of every `describes` edge, used by trace, drift, impact, review and confirm.
- JSON output gains fields and codes; none is renamed or removed.
- Projects without `describes` edges see no change in any command's findings.
