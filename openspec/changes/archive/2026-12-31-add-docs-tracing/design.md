## Context

`tg drift` judges code against intent by git history, silenced by a `reviewed` fingerprint of the declaration. Documentation has two things under it, the requirement and the code that implements it, and either can make it wrong.

## Goals / Non-Goals

**Goals:**
- Say which section to read again, and why, after a requirement or its code changes.
- Let an agent close the loop: find, correct, confirm.
- Add nothing a project without `describes` edges notices.

**Non-Goals:**
- Judging whether the text is right. A person or an agent reads it.
- Writing documentation.
- Following code that has no `implements` edge, such as a helper an implementing function calls.

## Decisions

**1. Fingerprints instead of dates.** An edge records what it was confirmed against: `reviewed` for the requirement, `reviewed_code` for all declarations that implement it. Dates cannot tell a section that was corrected from one that was edited for another reason, and they are lost in a shallow clone, a squash or a rebase. A change that is undone clears its own report. Rejected: treating any later edit of the section as a review, as `stale-doc` does, because fixing a typo would hide a wrong paragraph.

**2. An edge that was never confirmed falls back to history.** Documentation gets useful reports on the day its edges are written, without confirming everything first.

**3. The requirement's name is not part of its fingerprint.** A renamed requirement breaks the link, which is an error anyway, and the unchanged text tells where it went. `@tg` comments in the spec are left out too.

**4. All implementing code is one fingerprint.** It is taken over the sorted fingerprints of the declarations, so moving or reindenting code changes nothing, while adding or removing an implementer does. Code changes alone make documentation outdated: behaviour often changes before its requirement does. A section that only repeats the requirement opts out with `tg confirm --requirement-only`, which leaves `reviewed_code` out.

**5. The text of an unarchived change counts.** Documentation is often written with the change. `tg confirm --change <name>` confirms against the pending text; drift accepts it before and after the archive. The default stays the current text, so an archived change is reported unless someone confirmed for it.

**6. `tg confirm` is its own command.** `tg drift` never writes. There is no way to confirm everything at once, because that would silence the reports nobody read. Links that share a line share their properties, so confirm asks for one edge per line.

**7. A missing requirement is an error in `tg drift`.** In a note, `tg check` only warns about a missing target. Documentation of something that is gone is wrong for certain, so it also fails with `--since`.

**8. What needs documentation is said at the requirement.** `docs: required` and `docs: omit` stand in its property comment, where whoever writes the requirement sees them, not in a list of capabilities in `.tg/config.json`. Without the property nothing fails, because many requirements are internal. `required` asks for a `describes` edge: a lat.md file that names the capability is written for developers. `doc-missing` is an error, because nobody marks a requirement by accident, but not for a requirement whose change is still open.

**9. Hidden edges.** A guide should not show its bookkeeping to readers, so `<!-- @tg: describes:: [[…]] -->` is an edge. Any edge type may be written this way; `tg check` follows the link, since nobody sees a broken one in the page.

**10. In a guide the edge starts at its section.** Naming a whole guide says too little about what to read again. Only `describes` edges move, so queries over other edges of notes return what they did.

**11. The config names the user documentation.** `docs` in `.tg/config.json` takes the same globs as `notes`. A lat.md section written for developers may name a requirement too, and without the list nothing told the two apart. Matches outside `lat.md/` are notes without a second entry. A `describes` edge elsewhere is a warning instead of being dropped silently.

**12. Intent flows from requirements and code to the documentation.** A page describes what was decided. If code could implement a page, or a page constrain a requirement, a correction for readers would silently change what the product must do. The check looks at the direction each edge type gives intent, so a page may still be `motivated_by` a decision, and ownership edges stay free.

## Risks / Trade-offs

- [Refactoring reports documentation that is still right] → `--requirement-only` per section, and confirming takes one command.
- [A typo fix in a requirement is reported] → Accepted: telling a typo from a change of meaning needs a reader.
- [Someone confirms without reading] → The diff of the marker shows in review like any other line.

## Migration Plan

Nothing to migrate. A project copies `docs-types.md` into its schema folder, lists its documentation in `docs` and adds `describes` edges as it goes.
