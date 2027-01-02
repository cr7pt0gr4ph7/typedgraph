# Context: a display file per spec framework

Temporary branch with what is needed to take up this idea again: a YAML file for each spec framework that tells `@typedgraph/explorer` how to show it, instead of code for each. It shares no history with `main` and is not meant to be merged.

**State on 2027-01-02:** postponed. The explorer first uses the readers that the `tg` CLI already has, without such files. Nothing reads these YAML files yet, and the format has no schema.

## What is here

| File | What it is |
|---|---|
| `examples/openspec.yaml` | The example that was shown and explained. Describes what the explorer does for OpenSpec |
| `examples/speckit.draft.yaml`, `examples/adr.draft.yaml` | Drafts that show which keys other frameworks need. Not reviewed |
| `analysis.md` | What the explorer has to change for the other frameworks, with places in the code at `7ae28fbd` |
| `reader-output.json` | What `tg`'s readers return for `sample-project/`, with each item's source lines and whether `tg trace` counts it as implemented and verified. Empty fields are left out. Made with `main` at `82e2d93b` |
| `read.mts` | The script that wrote it |
| `sample-project/` | A small project with one spec per framework. `.gitkeep` files keep the marker folders by which `tg` detects a framework |

Related: the change `openspec/changes/add-explorer-frameworks/` on the branch `claude/explorer-frameworks`.

## Settled

These are requirements in `add-explorer-frameworks`, with or without YAML files:

- Decision records stand among the design docs and do not count in the overview.
- The overview has figures for each framework, never a sum.
- `--include-design` never hides the requirements of a framework, but does decide on decision records.

## Principles of the format

- **Reading stays in `tg`.** No paths and no patterns for ids in the file; else `tg trace`, `tg check` and the explorer could disagree on what a requirement is. So a file alone cannot add a framework that `tg` does not read.
- **Counting stays in `tg`.** `needs` only chooses which links matter. An item is tested when every scenario has a test, or, without scenarios, when a test names the item itself.
- **Sentences stay in the explorer.** The file gives nouns, not whole sentences.
- `show` decides on the place and on `--include-design` at once.

## Keys, and where the explorer has this in its code

Places are in `packages/explorer/src`, at `7ae28fbd`.

| Key | What it replaces |
|---|---|
| `framework` | The filter on `openspec` in `model.mts:93`; `openspec:` in `links.ts:16,18`, `source.ts:67`, `RequirementList.svelte:26` |
| `show` | Which files belong to the area `docs`: `show.ts:23-25`, `model.mts:84-85` |
| `empty` | `NoSpecs.svelte:10` |
| `group.name`, `plural`, `icon` | "capability" in `Overview`, `CapabilityPage`, `RequirementPage`, `RequirementList` and `DocPage`; `typeIcon('Capability')` |
| `group.about` | The `## Purpose` patterns in `purpose()` and `capability()`, `model.mts` |
| `items[].name`, `icon` | "requirement" in the same pages; `typeIcon('Requirement')` |
| `items[].title`, `text` | `name`, and `body()` in `model.mts:801`, which drops the first line |
| `items[].needs` | The parts of the bar and `complete` in `Overview.svelte` and `text.ts` |
| `scenarios.required` | "No scenarios" as a gap in `RequirementPage` and `CapabilityPage` |
| `scenarios.steps` | `steps()` in `model.mts:810` |
| `changes` | `changeOf` in `model.mts:43`, the "Pending changes" of the overview and the "Pending" filter |

## What the other frameworks add

Seen in `reader-output.json`:

- **Kinds of items** differ by `labels`: `UserStory`, `FunctionalRequirement`, `NonFunctionalRequirement`, `SuccessCriterion`, `Story`, `BehaviorScenario`, `ADR`.
- **Titles** are in `props.title` where there is one; `name` is then only an id such as `US1` or `0001`. `FR-001`, `AUTH-01` and `R1` have no title.
- **Text**: list items and table rows have no heading, so `body` would be empty. `text` and `props.text` hold the line, but without its Markdown: `` `passwords` `` loses its code marks. The source line keeps it.
- **Steps**: in one sentence (Spec Kit), in capitals with IF and SHALL (Kiro, with the pattern in `props.ears`), in a joined sentence (OpenFlow). BMAD criteria have none.
- **Facts**: `priority`, `criticality`, `adrStatus`, `date`, `category`, `scope`, `done` (the text "true" or "false"), `clarification`, `ears`, `epic`, `status`.
- **Pending without a change**: proposed decision records and BMAD drafts.
- **Retired**: superseded records and GSD's "Out of Scope".

## Open questions

1. Can a project add or change these files, or do they only come with the package? Suggested: only built in at first, so that the format can still change.
2. The form of the keys marked NEW in the drafts.
3. Whether frameworks that only differ in words need a file of their own, or a shared base.

## Taking it up again

1. See what the explorer has by then: support for the other frameworks may have moved the places above, or put their differences into one module, which the files would replace.
2. Write a JSON schema; an unknown key or icon should be an error, as in `.tg/explorer.json`.
3. Let OpenSpec run from its file first, and check that its pages do not change.
4. Add the other frameworks one by one against `sample-project/`.

To write `reader-output.json` again, with a checkout of the repository beside this one as `../typedgraph`, after `npm ci` there. Run it in this folder:

```bash
../typedgraph/node_modules/.bin/esbuild read.mts --bundle --platform=node --format=esm --outfile=/tmp/read.mjs --external:@ladybugdb/* --loader:.md=text --loader:.node=copy --banner:js="import{createRequire}from'module';const require=createRequire(process.cwd()+'/');"
```

```bash
node /tmp/read.mjs sample-project > reader-output.json
```
