---
type: Scenario
openspec: [tg-docs-trace]
lat:
  require-code-mention: true
---
# Docs Trace Tests

Test specifications for `describes` edges in `tg trace`, `tg drift`, `tg impact` and `tg confirm`, in `packages/cli/test/docs-trace.test.ts`, on temporary git repositories. See [[cli#Documentation of requirements]].

## Bookkeeping does not count

A `@tg:` comment added to a confirmed requirement and a new requirement after it leave the documentation current.

## Moved code does not count

Moving and reindenting the implementing declaration leaves the documentation current.

## Section and note listed

The text trace, its JSON and the HTML report list a lat.md section and a section of a note under the requirement they describe, with the location and a partial confidence.

## Undocumented requirements

`--undocumented` lists only requirements nothing describes and with `--strict` exits 1 while there are any; an unimplemented one does not count.

## Required documentation missing

A requirement marked `docs: required` that only a file's frontmatter names fails `tg trace --strict` and `tg drift`, also under `--since`, until a section describes it.

## Documentation omitted

A requirement marked `docs: omit` is not listed by `--undocumented`, nor shown as undocumented.

## Required for a section

A lat.md section marked `docs: required` is reported at its heading until a section describes it.

## Mark inside an element

A `docs: required` inside an element that is a node belongs to the element, so its requirement and section need no documentation.

## Requirement of an unarchived change

Drift does not report a required requirement a change still adds; the trace lists it as a gap.

## Section of a guide

In a note a `describes` edge starts at its section, which impact and drift name, and other edges start at the note.

## Above the first heading

A `describes` edge above a note's first heading starts at the note.

## Requirement changed

A changed text or scenario is reported at the edge with the confirm command; editing the page does not clear it, undoing the change does.

## Code changed

A change of the implementing declaration is reported and names it, another declaration in the file does not count, and `--since` limits it to the change.

## Implementers added and removed

A second implementing declaration is reported, and so is a requirement whose last one is gone.

## Requirement only

An edge confirmed with `--requirement-only` ignores code changes and still reports requirement changes.

## Requirement renamed

A missing requirement is an error under `--since` too, for sections and notes, and names the requirement that has the confirmed text when there is one.

## Confirmed for a pending change

Confirming against an unarchived change is current before and after the archive, and naming a change that does not touch the requirement exits 2.

## Never confirmed

An edge without fingerprints is reported only when the requirement was committed after the section, with both commits.

## Sections to read again

`tg impact --docs` prints each section once for changed code and changed requirements, nothing without a change, and refuses `--tests` beside it.

## Documentation removed

A removed `describes` edge is lost coverage, marked when nothing else describes the requirement; renaming the section is not.

## Confirmed after reading

The fingerprints are written beside the other properties, a second run writes nothing, and confirming again clears the findings.

## Dry run

Without `--write` a diff and a base are printed, a stale base is refused, and the printed one is accepted.

## One of several requirements

Naming a requirement confirms that edge and leaves the section's other one alone.

## Edge in a comment

The fingerprints go inside the comment, of one line or several, and the path of a note stands for its one documenting section.

## Edge in an MDX page

Confirming writes escaped braces on an edge line and plain ones inside a comment of one or several lines, and refuses a line whose braces MDX would evaluate.

## Nothing to confirm

Several links on one line, a section without a `describes` edge, a missing requirement and a note with several documenting sections exit 2 without writing.

## Confirm through MCP

An agent finds outdated documentation with `tg_drift`, confirms it with `tg_confirm` and lists undocumented requirements with `tg_trace`.

## Skill covers documentation

The `tg-trace` skill describes the `describes` edge, `--undocumented`, `tg impact --docs` and `tg confirm`.

## Globs with exclusions

`docs` takes folders, globs and `!` entries where the last match wins, makes files outside lat.md notes, and `tg check` reports entries that match nothing or are no list.

## MDX pages

A section of an `.mdx` page describes a requirement with an edge line or a comment, for trace, impact and drift alike, and `docs` names the page only with an entry that ends in `.mdx`.

## Described elsewhere

A `describes` edge in a file `docs` does not name counts for neither trace nor confirm, and `tg check` warns at its line.

## No documentation named

Without `docs`, `tg trace --undocumented` exits 2 and names the setting, and the plain trace works.

## Intent taken from documentation

`implements` from code, `motivated_by` from a decision and `constrains` from a guide are errors when they make intent follow the user documentation.

## Documentation that follows

A guide may describe a requirement and be motivated by a decision, and lat.md sections may link and own guides.

## Documentation edited

Editing a guide changes no intent: impact lists nothing to read again and drift reports no stale code.

## Docs ontology in a project

The downloaded schema notes accept a `describes` edge from a section, and `tg ontology check` reports an unknown confidence and an unknown `docs` value.
