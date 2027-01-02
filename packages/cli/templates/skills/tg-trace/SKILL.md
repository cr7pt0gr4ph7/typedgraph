---
name: tg-trace
description: Trace spec requirements (OpenSpec, Spec Kit, Kiro, BMAD, GSD) and architecture decision records to the code that implements them, the tests that verify their scenarios and the docs that explain them, with tg, and keep user-facing documentation current when a requirement or its code changes. Use when implementing or testing a requirement, when a project has openspec/, specs/, .kiro/specs/, a BMAD PRD, .planning/REQUIREMENTS.md or docs/adr/, before archiving a change, or when asked what is implemented, tested, documented or covered.
---

# Requirement traceability with tg

`tg` reads the requirement files of the spec frameworks a project uses ({{spec-names}}). Every requirement and scenario has an id in its framework's scheme, code and tests point at those ids in comments, and `tg trace` reports what is implemented, verified and documented.

## Ids

Each framework has its own scheme, so ids never collide with lat.md sections or each other. Matching ignores case and collapses whitespace, aliases resolve (a user story's title, an ADR number without zeros), and a typo fails `tg check` with a did-you-mean suggestion. Never renumber or rename an id that code points at.

{{spec-frameworks}}

## Link code, tests and docs

Put one comment line directly above the declaration that realizes a requirement. Annotate the entry points (one to three symbols), not every helper. The examples use OpenSpec ids; an id of any framework above works the same way:
```ts
// @tg: implements:: [[openspec:auth#Token expiry]]
export function checkToken(token: Token): Result {
```

Put one line per scenario directly above the test call that proves it. It attaches to the test and records its name; keep any `@lat:` line for the test spec next to it:

```ts
// @lat: [[tests/auth#Expired token]]
// @tg: verifies:: [[openspec:auth#Token expiry#Expired token]]
it('rejects an expired token with 401', () => {
```

Put what you know about the link on the link: `{confidence: partial}` when the symbol covers only part of the requirement, `{since: "2.3"}` for the version that introduced it, `{level: integration}` on a `verifies` for the kind of test. `tg ontology` lists the properties each edge takes.

Several edges fit on one line: `// @tg: verifies:: [[openspec:a#X#S1]], verifies:: [[openspec:a#X#S2]]`. Python and shell use `#` comments, SQL `--`.

Docs relate to requirements with typed edge lines too, after a section's leading paragraph: a `Constraint` section that binds a requirement writes `- constrains:: [[openspec:auth#Token expiry]] {strength: must}`, a `Decision` that knowingly departs from one writes `- -contradicts:: [[openspec:auth#Token expiry]] {ticket: "AUTH-12"}`. Use only edge names `tg ontology` lists.

Name what a lat.md file explains in its frontmatter (lat.md ignores both keys): `openspec:` takes bare OpenSpec capabilities, `specs:` takes ids of any framework with their scheme:

```yaml
---
openspec: [auth, "billing#Refunds"]
specs: ["speckit:001-user-auth", "adr:0003"]
---
```

## Documentation for readers

A section that describes a requirement to the readers of the product points at it with `describes`, one edge per line, when `tg ontology` lists that edge type (from the `docs` ontology of the gallery). It counts only in the files that `docs` in `.tg/config.json` names, a list of folders or globs with `!` to take files out:

```markdown
- describes:: [[openspec:auth#Token expiry]] {confidence: partial}
```

Intent flows from requirements and code to these files, never back: do not let code `implements` a page or a decision be `motivated_by` one. When a page is the only place that states a rule, write the requirement first and let the page describe it.

In a page for readers, hide the edge in a comment: `<!-- @tg: describes:: [[openspec:auth#Token expiry]] -->`.

Whether a requirement needs documentation stands in a comment directly below its heading: `<!-- @tg: {docs: required} -->` or `<!-- @tg: {docs: omit} -->`. A required one without a `describes` edge fails `tg drift` (`doc-missing`) and `tg trace --strict`. Write the section it asks for; never change the mark to make a check pass.

To bring documentation up to date after a change:

1. `tg drift --since main` lists `doc-requirement-changed`, `doc-code-changed` and `doc-requirement-missing`, each at the edge; `tg impact --since main --docs` prints the sections a branch affects, also before anything is confirmed.
2. Read the section against the requirement and the code the finding names. Correct the text where it is wrong. For a missing requirement, follow the suggested link or remove what no longer exists.
3. `tg confirm "<section>" --write` records that the section is right, as fingerprints on the edge. Editing the text does not clear a finding, only this does. Never confirm a section you have not read, and never write the fingerprints by hand.

`--requirement-only` is for a section that only the requirement's text can make wrong, and `--change <name>` for documentation written ahead of an OpenSpec change that is not archived yet. `tg trace --undocumented` lists the requirements no documentation describes.

## Check and report

```bash
tg check                       # broken spec targets and frontmatter entries fail here
{{if:lat-integration}}
lat check                      # lat.md's own validator must pass too
{{end}}
tg trace                       # every capability: implements, verifies, docs per requirement
tg trace auth billing --gaps   # only requirements still unimplemented, unverified or without required docs
tg trace speckit:001-user-auth adr   # one Spec Kit feature, every ADR
tg trace --json                # for scripts
tg trace --html trace-site     # a static site for readers without a terminal
tg trace --undocumented        # requirements without documentation, except those marked docs: omit
tg trace --strict              # exit 1 while any gap remains (CI, once coverage is complete)
tg edges --type verifies --to "openspec:auth#Token expiry"
tg ontology check              # typed edges with undeclared names, wrong endpoints or properties
```

A requirement is **implemented** when an `implements` edge reaches it or one of its scenarios, **verified** when every scenario has a `verifies` edge (or, with no scenarios, the requirement has one), and **documented** when a section of the user documentation has a `describes` edge to it; in a project without `docs` in `.tg/config.json`, when a lat.md file names it in its frontmatter. Decision records need no test; retired ones (superseded, deprecated, rejected, out of scope) are listed but never a gap. Missing links never fail `tg check`; only `tg trace --strict` enforces coverage.

## Rules that keep links working

- **Never rename a requirement or scenario that code points at.** Rewrite its sentence instead. If a rename is unavoidable, update every annotation in the same change: `tg edges --to "<old id>"` lists them, and `tg check` catches the rest.
- **Write the annotation with the code**, in the same edit, not afterwards.
- **A requirement with no test is a finding, not a failure.** Report it; do not invent a test name to silence it.
- **Negative edges** (`-implements::`) are ignored by the trace. Use `-contradicts::` for code that knowingly breaks a requirement, with `{until, ticket}`.

## Graph

The same links are graph data: `Requirement`, `Scenario` and (for ADRs) `Decision` nodes joined by `contains`, with their framework's own label (`UserStory`, `AcceptanceCriterion`, `ADR`, ...), reached by `implements`, `verifies` and `references` and by typed doc edges such as `constrains`, with their properties (`r.confidence`, `r.level`).
Partly implemented requirements: `MATCH (c)-[i:implements {confidence: "partial"}]->(q:Requirement) RETURN q.title, c.symbol`. See the `tg-graph` and `tg-impact` skills for queries.
