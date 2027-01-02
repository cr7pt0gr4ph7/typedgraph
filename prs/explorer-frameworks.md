---
title: "feat(explorer): show every spec framework that tg reads"
head: claude/explorer-frameworks
base: main
pr: 122
---
`npx @typedgraph/explorer` showed only OpenSpec requirements. It now shows those of Spec Kit, Kiro, BMAD, GSD and OpenFlow too, with their scenarios, tests, code and design docs, in the live view, in search and in a static site.

- **Overview.** In a project with several frameworks, each has its own figures under its name. They are never added up. With one framework, the page looks as before.
- **List of requirements.** The name of each framework stands above its specs when there are several.
- **Requirement pages** say what a requirement is, such as "User story", and what its file says about it, such as "Priority P1" or "Needs clarification". Outside OpenSpec, a requirement may have no scenarios; it then counts as tested when a test links to the requirement itself.
- **Architecture decision records** are listed with the design docs, with their status. They count in no figure.
- **`--include-design`** now also decides on decision records. Requirements of every framework are always shown.

It works without new settings: the explorer shows what `tg trace` finds.

## Fixed: search for words with a hyphen

A search for `sign-in` or `FR-001` ended in an error in 0.49.0. This is a commit of its own.

## Changed: entries are clickable anywhere

Subsections, pending changes, the table rows of the overview and the links from a section open on a click anywhere in the entry, as the entries of the right pane already did. Their text can no longer be selected. This is a commit of its own.

## Limits

BMAD and GSD have no word for a set of requirements, so the pages call it a "Group".

## Checks

Type checks, the full test suite, `tg check`, `lat check`, `tg ontology check` and `openspec validate --strict` pass on the branch. The pages of all six frameworks were opened in a browser with a small sample project, not with real projects that use them.
