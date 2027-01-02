---
title: fix(cli): hide the text of hidden links in search results for roles
head: claude/fix-search-role-leak
base: main
pr: 104
---
Behind a role, search results no longer show the text of links to sections that the role hides.

Say a visible section starts with this paragraph, and the role hides the linked decision:

```markdown
One hour, see [rotating tokens](decisions.md#token-rotation).
```

| | `tg_search` and `tg_locate` show |
|---|---|
| Before | `One hour, see rotating tokens.` |
| Now | `One hour, see hidden:reviewer/1a2b3c4d (Decision).` |

- A role that hides the section silently shows `another section` in place of the link, as `tg_section` already did.
- The same applies wherever the first paragraph of a section is shown as its summary, such as `summary` in `tg_cypher`.
- In MDX pages, the text of `<a href>` links to hidden notes is hidden too.
- A paragraph that stands entirely inside a component linking a hidden note is left out of the results.

Links to visible sections read as before, and nothing changes without a role. Wiki links were already hidden.

## Checks

New tests cover Markdown links, reference links, HTML links and components in the first paragraph, for roles that show markers and roles that hide silently. All tests, the type check, `tg check`, `lat check` and `tg ontology check` pass on top of 0.49.0.
