# Docs ontology

User-facing documentation next to the requirements it describes: which requirement a section describes, whether it covers all of it, and what the requirement and its code looked like when someone last checked the section. Copy `Types/docs-types.md` into a project set up with `tg init`, or open this folder as an Obsidian vault with the Typed Graph plugin.

- **Files:** list your documentation as `docs` in `.tg/config.json`, such as `{"docs": ["help/**/*.md", "!help/drafts"]}`. `tg` follows the edges of these files only.
- **Edges:** `describes` (with `confidence`, `note`, and `reviewed` and `reviewed_code`, which `tg confirm` writes).
- **Property:** `docs` on a requirement or section, `required` or `omit`, in a comment below its heading: `<!-- @tg: {docs: required} -->`.
- **Questions:** which requirements does no documentation describe? Which are described only in part? Which sections must be read again after this change?

```cypher
MATCH (r:Requirement) OPTIONAL MATCH (s)-[d:describes]->(r) WITH r, count(d) AS n WHERE n = 0 RETURN r.title
```

It builds on the code ontology, which the download includes: `describes` is to a page what `implements` is to a function. With `tg`, the edges keep the documentation current:

- `tg trace` lists the sections that describe each requirement, and `tg trace --undocumented` the requirements that none describes.
- `tg impact --since main --docs` prints the sections a branch affects.
- `tg drift` reports a section whose requirement, or the code behind it, changed since it was confirmed.
- `tg drift` and `tg trace --strict` fail while nothing describes a requirement marked `docs: required`; `tg trace --undocumented` leaves out one marked `docs: omit`.
- `tg confirm <section> --write` records that the section was read again and is right.
