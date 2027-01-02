# Explorer: support for the other spec frameworks

Analysis for extending `@typedgraph/explorer` beyond OpenSpec. Made on 2027-01-01, code references checked again on 2027-01-02 against `claude/explorer` at `7ae28fbd`.

Each finding is marked **run** (seen in the experiment of 1 January, on an older build) or **read** (from the code only).

## Summary

`tg` itself already reads, links and traces all seven frameworks: OpenSpec, Spec Kit, Kiro, BMAD, GSD, OpenFlow and ADRs. The explorer keeps only OpenSpec with one filter, at `packages/explorer/src/model.mts:93`. With the filter removed, all of them appear (**run**), but with empty texts, bare ids, merged groups and wrong counts. The remaining work is in the explorer.

## Decisions needed first

> Decided on 2027-01-02 as recommended below. They are requirements in the change `add-explorer-frameworks`.

1. **ADRs**: with the requirements or with the design docs? Recommended: design docs, since they are decisions.
2. **Overview**: one total or one per framework? Recommended: per framework, because their gaps mean different things.
3. **`--include-design off|stats`**: should it also hide the other frameworks' spec files? Today it would, while OpenSpec files are always shown. Recommended: treat them like OpenSpec files, and ADRs like design docs.

## What has to change

| Area | What goes wrong or is missing | Where | Size |
|---|---|---|---|
| Grouping | `auth` from OpenSpec and from Kiro become one entry (**run**). Core's `qualifiedGroup(r)` already gives distinct names | `readCapabilities`, `model.mts:180-197`; `links.ts:16,18`; `RequirementList.svelte:26` | Small |
| Names and texts | Titles are only "FR-001" or "0001"; one-line requirements and criteria have no text (**run**), because `body()` drops the first line as a heading. `props.title` and `props.text` hold what is needed | `body()`, `model.mts:801` | Medium |
| Scenarios | Given/When/Then is only recognized as `- **WHEN** …` lines. Spec Kit has it on one line, Kiro uses EARS, OpenFlow has it in the frontmatter | `steps()`, `model.mts:810` | Medium |
| Kinds without scenarios | ADRs and `FR-001` show "No scenarios" as a gap (**run**). Decisions need no tests; such requirements are verified by a test on the requirement itself | `RequirementPage.svelte`, `Overview.svelte`, `types.ts` | Medium |
| Status | Proposed ADRs look active and give "2 of 1" in the overview; replaced ones disappear (**run**). BMAD drafts and proposed ADRs are `pending` without a change, but the pages recognize pending only by its change | `model.mts:188-197`, `types.ts`, `Overview.svelte:35`, `CapabilityPage.svelte:17` | Medium |
| Changes | Only `openspec/changes/` is known, so OpenFlow's `docs/changes/` is missing (**read**). Two frameworks could use the same change name | `changeOf`, `model.mts:43` | Small |
| What counts as a spec file | `startsWith('openspec/')` decides on the unreadable-file check, the area and the part of the search | `model.mts:78,84-85,582,606`; `show.ts:23-25` | Small |
| Markdown view | Finding the shown part strips only the `openspec:` prefix (**read**) | `source.ts:67` | Small |
| Wording | The help text and the "no requirements" page name only OpenSpec | `command.mts:26`, `NoSpecs.svelte:10` | Small |
| Mockup, requirements, tests, docs | Each framework needs a test project; the mockup shows only OpenSpec | see below | Medium |

### New since the first analysis

These parts were built later and also assume OpenSpec (**read**):

- **Capability pages**: their addresses are `openspec:<name>` (`links.ts:16`), and the static build names its data files by the bare capability name (`build.mts:45`). Both need the qualified group.
- **"About" texts** on capability pages take the first paragraph of `body()`, so they would be empty for one-line requirements (`model.mts:355`).
- **Full-text search** finds passages by heading (`passages()`, `model.mts:565`). One-line requirements have none, so a hit would probably lead to the file, not to the requirement.

## How the frameworks differ

| Framework | Files | Requirements | Scenarios | Special |
|---|---|---|---|---|
| Spec Kit `speckit:` | `specs/<feature>/spec.md` | `US1` stories (title, priority); `FR-001`, `SC-001` list items | `Scenario N`, one numbered Given/When/Then line; none for `FR`/`SC` | "Needs clarification" mark |
| Kiro `kiro:` (also cc-sdd, spec-workflow-mcp) | `.kiro/specs/<spec>/requirements.md`, `.spec-workflow/specs/…` | `Requirement N` (title, user story) | Criteria `N.M`, one line, with EARS pattern | |
| BMAD `bmad:` | PRD and story files | `FR1`, `NFR1` in group `prd`; `Story 1.2` in `epic-1` | `AC1`…; none in the PRD | Drafts are pending without a change |
| GSD `gsd:` | `.planning/REQUIREMENTS.md` | `AUTH-01` list items (category, scope, done) | None | Out of scope counts as retired |
| OpenFlow `openflow:` | `docs/current/<capability>/spec.md`, `requirements.md` | `SC-001` from the frontmatter; `R1`, `US-001` table rows | Each frontmatter scenario is a requirement of its own | `docs/changes/<change>/` is pending; group and change are the folder name |
| ADRs `adr:` | `docs/adr/` and similar, or the folder in `.adr-dir` | The whole record, `adr:0003` without `#` | None | Status, date, supersedes/amends |

`tg` detects a framework by its marker folders (`detectSpecs`, `packages/cli/src/specs.mts`): `openspec/`, `.specify/`, `.kiro/specs/` or `.spec-workflow/`, `_bmad/`, `.bmad-core/` or `_bmad-output/`, `.planning/REQUIREMENTS.md`, `.openflow/` or `openflow.json(c)`, and a folder with numbered records. Without the marker, nothing of that framework is read. In the experiment, Spec Kit, BMAD and OpenFlow appeared only after theirs was added.

## What core already provides

- `packages/core/src/openspec/frameworks.ts`: `SPEC_FRAMEWORKS`, `locateSpecFile`, `parseSpecFile`, `frameworkOfTarget`.
- `SpecRequirement` has `framework`, `kind` (`requirement` or `decision`), `labels`, `aliases`, `props`, `relations` and `status` (`active`, `pending`, `retired`).
- `SpecIndex.source(id)` returns the text in every framework. For list items, the first line is the requirement itself.
- `traceRequirements` and `designIntent` cover all frameworks. Decisions always count as verified.
- Once the filter is off, links such as `[[adr:0001]]` in design docs work (**run**).

## Requirements that have to change

In `openspec/changes/add-explorer/specs/explorer/spec.md`:

- "Requirement list" says it lists OpenSpec requirements "and none of other frameworks"; its scenario "Other framework" says "the list holds no ADR".
- "No OpenSpec requirements" (line 20), and the totals "for active OpenSpec requirements" (line 117).
- The source files that may be served name only OpenSpec specs (line 72).

"Areas left out" in `add-explorer-build` depends on decision 3. `add-explorer` lists the other frameworks as out of scope (`proposal.md:27`) and notes that the ids already carry their scheme, so adding them needs no new addresses (`design.md:20`).

## Suggested order

1. Shared parts (grouping, names and texts, scenarios, status) together with Spec Kit and Kiro
2. ADRs
3. BMAD, GSD and OpenFlow

As an OpenSpec change of its own, in a separate PR based on PR 27.

## Test material

- `sample-project/`, beside this file: the experiment's project, with one small spec per framework and its marker folders.
- `packages/core/test/spec-frameworks.test.ts` and `packages/cli/test/spec-frameworks.test.ts` have texts for every framework.
- `packages/explorer/test/support/project.ts` already contains an ADR.

## Not checked

- Whether the live pages follow changes in the other frameworks' files. They probably do, since `specPaths()` lists them.
- The static build with other frameworks.
- The experiment has not been repeated with the current build.
