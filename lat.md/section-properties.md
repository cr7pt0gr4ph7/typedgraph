---
type: Decision
openspec: [section-properties]
---
# Section Properties

A section, requirement, element, note or piece of code carries properties of its own in a `@tg:` comment, which queries read and the ontology checks.

## Comment below the heading

`<!-- @tg: {audience: admins} -->`, usually directly below a heading, sets properties on that section, hidden in rendered Markdown and accepted by `lat check` and OpenSpec.

[[packages/core/src/latmd/comments.ts#tgComments]] finds every comment that opens with `@tg:` and the headings around it; [[packages/core/src/latmd/properties.ts#readSectionProps]] reads those that hold a property block, with the syntax of [[edge-syntax#Inline edge form]]. A comment that holds edge lines instead is read as [[edge-syntax#Edges in comments]]. The comment's lines are blanked before the docs and spec parsers run, so it is in no summary or requirement text, while a role or `tg section` still shows the source as written.

Text after `-->` on the same line belongs to the HTML block and is reported.

A MODIFIED delta has to repeat the comment, because `openspec archive` replaces the whole block. In a decision record the comment goes below the title: GSD reads one below `## Status` as the status.

- motivated_by:: [[cli#Compatibility contract]] {weight: primary, note: "lat check and openspec validate and archive accept the comment"}

## Same owner as an edge

A property comment belongs to the node an edge written in its place would start at, so there is one rule for where `@tg:` works.

In Markdown that is the element node around it, else the section, else the note; above the first heading of a docs file nothing owns an edge, so `tg check` reports the comment. In a spec file it is the innermost requirement, scenario or record above it, also from below a subheading, or the list item it is indented below, or the table row it stands in. In code it is the declaration that follows, else the file ([[cli#Annotations]]); in AsciiDoc the section [[asciidoc#Comments anchor forward]] names, else the note.

Allowing it only directly below a heading was the first design, because a comment that moves with its paragraph changes owner. Edge lines do the same, and a second rule was harder to learn than that is risky.

A requirement that is a list item, such as Spec Kit's `FR-001`, takes the comment as Markdown nests it: indented it is part of the item, unindented it ends the list and belongs to the heading. Taking an unindented one for the item above would be ambiguous for a story whose last criterion it follows.

Whether an element without an `id` is a node is for the ontology to say, which parsers do not read. Its section has the properties until [[packages/core/src/elements/nodes.ts#elementProperties]] gives them to the element.

- motivated_by:: [[section-properties#Comment below the heading]]
- motivated_by:: [[edge-syntax#Inline edge form]]

## Derived properties win

What tg derives for a node, such as `title`, `file`, `summary`, `text` or `status`, keeps its value when a comment sets the same name, and `tg check` reports the comment.

Tools and stored queries rely on these properties, so letting the comment win was rejected. [[packages/core/src/latmd/properties.ts#withoutDerived]] holds the rule; framework facts such as an ADR's `date` count as derived. Frontmatter, an AsciiDoc note's leading block and an element's attributes win in the same way ([[packages/core/src/latmd/properties.ts#withoutWritten]]), because other tools read only those.

- motivated_by:: [[section-properties#Comment below the heading]]

## Note sections as nodes

In a note outside the docs folder only a section that has properties is a node: labeled `Section`, joined to the note by `contains`, and without the note's type.

A node for every section was rejected, because existing queries on whole notes would return more. For the same reason links to such a section still end at the note, as [[cli#Markdown notes]] describes. A role sees the section when it sees the note or selects the section, and `exclude.types: [Section]` takes it out of the note's text ([[packages/core/src/roles/visibility.ts#roleVisibility]]). In a spec file that is also a note, properties below a requirement or record title belong to that node only.

- motivated_by:: [[section-properties#Comment below the heading]]
- motivated_by:: [[cli#Markdown notes]]

## MDX notes

`{/* @tg: {audience: admins} */}` in an MDX note sets the properties `<!-- @tg: … -->` sets in a Markdown note, since both are read after the page is converted.

A section that also holds an annotation already has a node, a `CodeSymbol` with the same id. [[packages/core/src/latmd/graph.ts#buildLatGraph]] joins the two into one node that is also a `Section`, because two nodes for one section would split its properties from its edges. Components and exports take no properties: the comment belongs to the section around them, as an edge does for readers of the note.

- motivated_by:: [[mdx#Comments in the MDX form]]
- motivated_by:: [[section-properties#Note sections as nodes]]

## Merged Section type

What the ontology says about the built-in type `Section` holds for every section, requirement and scenario, and each `Types/` file may add to it.

[[packages/core/src/latmd/property-check.ts#checkSectionProperties]] looks a property up on the section's types and their supertypes, then on `Section`. Elements, whole notes, declarations (`CodeSymbol`) and files (`CodeFile`) are checked against their own types only. It judges only what a comment sets: undeclared names, values and lists. Missing required properties are not reported, since files carry them in frontmatter. Any other type declared twice is still a duplicate ([[graph-model#Schema notes]]), because merging it would hide a mistake.

- motivated_by:: [[section-properties#Comment below the heading]]
- motivated_by:: [[code-ontology#Two layers]] {note: "a project extends types that a bundled ontology declares"}
