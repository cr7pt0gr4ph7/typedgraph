# Proposal

## Why

`tg` reads, links and traces seven spec frameworks, but the explorer shows only OpenSpec. Projects that write their requirements with Spec Kit, Kiro, BMAD, GSD or OpenFlow, or keep decision records, see nothing of them.

## What Changes

- The explorer shows the requirements of every framework that `tg` finds in a project.
- Decision records stand among the design docs.
- The overview has figures for each framework.
- `--include-design` also decides on decision records, and never on the requirements of a framework.
- The explorer uses the readers that `tg` already has for these frameworks.

Out of scope: frameworks that `tg` cannot read, files that describe how a framework is shown, and editing.

## Capabilities

### New Capabilities
- `explorer-frameworks`: where the frameworks' requirements and decisions stand, how they are counted, and what can leave them out.

### Modified Capabilities

None yet. Requirement list in the change `add-explorer` says that the explorer lists OpenSpec requirements "and none of other frameworks", with a scenario that the list holds no ADR. Start command and Overview page also name OpenSpec. That change is not archived, so they are adapted together with the code that makes them untrue.

## Impact

- `packages/explorer`: the model, the pages, the search and the static build.
- Docs: [[explorer]], the package's README and the changelog.
