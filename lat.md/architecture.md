---
type: Decision
openspec: [node-vault-loader]
---
# Architecture

A standalone Obsidian plugin that turns a vault into a typed, labeled, signed property graph with openCypher queries, plus an optional sidecar that serves the same graph as RAG storage.

## Standalone plugin

The plugin owns its parser, index and graph view and does not require Dataview or Graph Link Types. It reads Graph Link Types' inline-field syntax for compatibility only.

Edge properties, signed edges and typed nodes do not fit Dataview's page-and-field model, and the core graph view cannot draw labeled edges, so building on either would mean fighting both.

## Monorepo layout

Packages share one model: `core` (no Obsidian APIs), `plugin` (Obsidian UI), `sidecar` (headless Node service), `cli` (`tg`), and three host-independent helpers, `node-vault`, `graph-ui` and `vscode`.

`core` holds the [[edge-syntax|edge parser]], the [[graph-model|graph model]], schema handling, the [[query-engine|Cypher subset engine]] and the [[vector-search#Edge verbalization|edge verbalizer]]. Keeping it free of Obsidian imports lets the [[sidecar]] reuse it unchanged.

`node-vault` is the stateless Node half of reading a vault: [[packages/node-vault/src/index.ts#listNotes]] (Markdown and AsciiDoc) and [[packages/node-vault/src/index.ts#readNote]] turn a directory into note inputs for the graph. The sidecar and the VS Code extension both use it; watching stays per host. `graph-ui` is the shared renderer, see [[visualization#Shared renderer]]. `vscode` is the extension, see [[vscode]].

## Source of truth

Markdown files are the only source of truth; every other store (in-memory index, Ladybug mirror, vector index) is derived and rebuildable.

See [[ladybug-mirror#One-way mirror]] for why writes never flow from a database back into notes.

## Stub re-resolution by name

A new note re-resolves only the links whose stubs carry its file name. Before, it re-resolved every note linking to any stub, which made indexing quadratic.

- motivated_by:: [[graph-model#Nodes]] {weight: primary, since: "0.25.0", note: "stubs are keyed by link text"}
- motivated_by:: [[architecture#Source of truth]] {weight: secondary, note: "the index is rebuilt from the files at every start, so build time is felt every time"}

Every host's resolver (Obsidian's metadata cache, [[packages/core/src/graph/resolve.ts#pathResolver]], the lat.md name map) resolves a link only to a note whose file name matches the link's last segment, case-insensitively. That makes the file name a safe key. Names that share a key by accident only cost an extra re-resolve. In issue #11, a vault of 5,600 notes and 230,000 edges took about 20 minutes to index. On a synthetic vault of that shape, core indexing went from about 12 minutes (extrapolated from 5.2 s for 500 notes and 21.8 s for 1,000) to 1.2 s.

## Inferred supertype labels

A node carries the supertypes of its written types as extra labels, set by `Graph.setTypeHierarchy`. A query on a base type is not rewritten into its subtypes.

- motivated_by:: [[graph-model#Type inheritance]] {weight: primary, since: "0.32.0", note: "a query, edge type or edge rule names a whole family"}
- motivated_by:: [[graph-model#Node types]] {weight: secondary, note: "every consumer already matches on labels"}

Labels are what every consumer already matches: the built-in Cypher engine, the Ladybug mirror (which copies node labels into its rows), edge endpoint and target checks, `tg ontology check` and node styles. So adding supertypes once, where the graph is built, makes all of them agree.

<option id="rewrite" outcome="rejected">

Expand `(a:LegalEntity)` into `(a:Person|Company)` at match time. This needs the same expansion in the built-in engine, in the Ladybug backend's Cypher translation and in each validator. Any host that forgot one would disagree with the others.

</option>

The cost is that `labels(n)` lists the supertypes, and so do the mirror's rows. `Graph.writtenLabels` gives the labels as written, for the `abstract-type` check and for messages.

## Any type can be a supertype

`is` may name any declared type, abstract or concrete. A concrete supertype behaves like an abstract one: its subtypes inherit from it and carry its label.

- motivated_by:: [[graph-model#Type inheritance]] {weight: primary, since: "0.32.0", note: "existing types get refined into subtypes"}
- motivated_by:: [[architecture#Inferred supertype labels]] {weight: secondary, note: "one rule for every supertype keeps matching uniform"}

Ontologies grow by refining a type that already has notes: a vault of `Person` notes later wants `Employee` to be a `Person` with an employer. With abstract-only supertypes that meant making `Person` abstract, adding a `GeneralPerson` and retyping every person. `abstract` now only says that no note may be written with a type.

<option id="abstract-only" outcome="rejected">

Allow only abstract supertypes, so that a query on a concrete type returns exactly its own notes, and a node never carries a concrete type it was not written with. This was the first rule of `is` (Volland/typedgraph#21). It was dropped because the price, a parallel concrete subtype for every family with members of its own, fell on every existing vault. The exact set is still one filter away: `WHERE n.type = 'Person'`.

</option>

<option id="no-label" outcome="rejected">

Let a concrete supertype pass on its declarations without adding its label to subtype notes. `MATCH (p:Person)` would then stay exact, but there would be two kinds of inheritance to explain, and an edge rule naming `Person` would reject an `Employee`, though an `Employee` has everything a `Person` has.

</option>

## No parse cache yet

The plugin re-reads and re-parses every indexed note at startup instead of persisting parsed results keyed by modification time and size.

- motivated_by:: [[architecture#Source of truth]] {weight: primary, since: "0.25.0", note: "a persisted parse is one more derived store that can go stale"}
- motivated_by:: [[architecture#Stub re-resolution by name]] {weight: secondary, note: "with linear indexing the remaining startup cost is reading files"}

Revisit this when startup on a large vault, measured after the linear fix, is still slow. The cache would need to cover edges, diagnostics, embeds and AsciiDoc sections, and be rebuilt whenever an edge setting or the cache format changes.

## Unknown type names are warnings

`unknown-type` is a warning, and the unknown name stays in the declaration or on the note, unlike `unknown-base-type`, which is an error whose supertype is ignored.

- motivated_by:: [[graph-model#Unknown type names]] {weight: primary, since: "0.33.0", note: "a misspelled type went unnoticed everywhere but in is"}
- motivated_by:: [[architecture#Any type can be a supertype]] {weight: secondary, note: "a supertype changes what a type is, an endpoint only narrows a check"}

An unknown supertype changes what a type inherits, so it must not take effect. An unknown endpoint, rule target, element type or note type changes nothing else: validation is advisory, and the name may be declared by an ontology that is not installed yet. Keeping it means the typo still shows as `wrong-target-type` on the edges it rejects. The check needs at least one declared type, so that an ontology of edge types alone, like the shared core, can name the types of others.

<option id="error" outcome="rejected">

Report it as an error, like `unknown-base-type`. It would fail CI for a name that an ontology not yet installed may declare, for a mistake that breaks no declaration.

</option>

<option id="drop" outcome="rejected">

Drop the unknown name from `from`, `to` or the targets. An endpoint that named only unknown types would then accept any type, hiding the typo instead of showing it.

</option>

<option id="host-labels" outcome="chosen">

tg treats the labels it gives the nodes it makes itself, `Section`, `CodeFile` and `CodeSymbol`, as declared. Those nodes exist in every tg graph whatever the ontology says, so a project whose own schema, or whose code ontology from before 0.33, names them gets no warning. The code ontology still declares the two code types, so other TGS tools see them too; TGS lets a host do this with a MAY. The built-in types do not switch the check on: an ontology of edge types alone stays quiet.

</option>

<option id="declare-only" outcome="rejected">

Rely only on the code ontology declaring `CodeSymbol` and `CodeFile`. Every project with an older `code-types.md` or its own ontology would see warnings for nodes tg itself made, and `Section` would need a declaration nobody writes.

</option>
