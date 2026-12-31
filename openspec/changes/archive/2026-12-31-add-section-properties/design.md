## Context

A docs section, a requirement and a scenario are nodes with properties tg derives; a note outside the docs folder is one node with the properties of its frontmatter. `lat check` and OpenSpec read the same files. Tried with lat.md 0.13 and OpenSpec 2.5.0: both accept a comment below a heading, with or without a blank line after it, and `openspec archive` keeps it. Yet tg read the comment as part of a requirement's text, and skipped a paragraph directly below it.

## Decisions

**1. A comment directly below the heading.** Only blank lines and other comments may stand between them; several comments add up and the last value of a property wins. Rejected: a comment anywhere in the section, since one that moved with a paragraph would silently change owner; and a visible property line, which GitHub would show. Motivated by [[cli#Compatibility contract]].

**2. The comment is blanked before parsing.** Lines keep their numbers, and no reader (docs, notes, any spec framework) has to know about it. Only property comments are blanked; every other comment is read as before.

**3. Derived properties win.** `title`, `file`, `text`, `status` and the others tg sets keep their value, and `tg check` reports the clash. Rejected: letting the comment win, which would break queries and tools that rely on them.

**4. Only sections with properties become nodes in a note.** Their label is `Section`, without the note's type, so `MATCH (g:Guide)` finds what it found. Links to such a section still end at the note. Rejected: a node for every section, which would change the results of existing queries.

**5. `Section` holds properties for any section.** Schema notes may declare properties on it, and their declarations are merged, because tg and no ontology owns the type. Rejected: merging every type declared twice, which would hide accidental duplicates.

**6. Required properties are not enforced.** `tg ontology check` judges what is written. Today's ontologies have required properties, such as `source` on `Constraint`, that files carry in frontmatter.

## Spec tools and the comment

**OpenSpec 2.5.0, run.** The comment stood directly below `### Requirement:` and `#### Scenario:`, in a main spec and in a change with ADDED, MODIFIED, REMOVED and RENAMED deltas.

- `validate`, also with `--strict`, passes, and `list` is unaffected.
- `archive` keeps the comment once on untouched, added, modified and renamed requirements. A MODIFIED delta replaces the whole block, so one without the comment removes it, as it does with any other line it leaves out.
- `show --json` has the comment in the requirement's `text`, the scenario's `rawText` and a delta's `description`.
- Two checks read the comment as requirement text: it counts toward the 500 characters above which `validate` warns, and the word MUST or SHALL inside a comment satisfies the check for it.

None of this calls for another placement.

**Spec Kit, Kiro and cc-sdd, BMAD, GSD, OpenFlow and ADR tools, not run.** Their command-line tools were not installed for this change, so how they treat the comment is untested. Only tg's own readers were: for a file of each format they give the same requirements, texts, statuses and scenarios with the comment as without it.

Only a requirement with a heading can carry the comment: Spec Kit user stories, Kiro requirements, BMAD `#### FR-1` headings and stories, and ADRs. Those written as list items or table rows cannot (Spec Kit `FR-001` and `SC-001`, Kiro criteria, BMAD v4 `FR1:` lines, GSD, OpenFlow); `tg check` reports a comment below one.

## Risks / Trade-offs

- [A MODIFIED delta without the comment removes it on archive] → The agent guidance says to repeat it.
- [`openspec show` includes the comment in a requirement's text] → That is OpenSpec's own output; its validation and archiving are not affected.
- [While a change is active, the main spec's properties are used, not those of a MODIFIED delta] → As with the requirement's text.
