---
title: feat(cli): give the links in tg section --json as objects
head: claude/fix-section-json
base: main
pr: 105
---
In `tg section --json`, `outgoing` and `referencedBy` are lines of formatted text, which scripts had to parse to find out where a link leads.

The JSON now has two more lists:

- `outgoingLinks`: what the section links to.
- `incomingLinks`: the sections that link to it. Requirements and scenarios have this list too.

```json
{ "id": "lat.md/constraints#Constraints#Session limit", "file": "lat.md/constraints.md", "line": 13 }
```

- For an outgoing link, `file` and `line` are where its target starts. For an incoming link, they are where the link is written.
- `line` is `null` for a link to a whole file.
- A link that leads nowhere is `{ "id": "…", "missing": true }`.
- Behind a role, a hidden end is its marker, or left out if the role is silent.

The existing fields are unchanged.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch.
