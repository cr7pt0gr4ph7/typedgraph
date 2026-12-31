---
type: Decision
openspec: [section-properties]
---
# Section Properties

A section, requirement or scenario carries properties of its own in an HTML comment below its heading, which queries read and the ontology checks.

## Comment below the heading

`<!-- @tg: {audience: admins} -->` directly below a heading sets properties on that section, hidden in rendered Markdown and accepted by `lat check` and OpenSpec.

[[packages/core/src/latmd/properties.ts#tgComments]] finds every comment that opens with `@tg:` and the heading it stands below; [[packages/core/src/latmd/properties.ts#readSectionProps]] reads those that hold a property block, with the syntax of [[edge-syntax#Inline edge form]]. Edges in such comments can be added to the same reader. Only blank lines and other comments may stand in between. The comment's lines are blanked before the docs and spec parsers run, so it is in no summary or requirement text, while a role or `tg section` still shows the source as written.

A comment anywhere in the section was rejected, because one that moved with its paragraph would change owner without a word. Text after `-->` on the same line belongs to the HTML block and is reported.

A MODIFIED delta has to repeat the comment, because `openspec archive` replaces the whole block. In a decision record the comment goes below the title: GSD reads one below `## Status` as the status. A requirement written as a list item, such as Spec Kit's `FR-001`, has no heading and cannot carry one.

- motivated_by:: [[cli#Compatibility contract]] {weight: primary, note: "lat check and openspec validate and archive accept the comment"}

## Derived properties win

What tg derives for a node, such as `title`, `file`, `summary`, `text` or `status`, keeps its value when a comment sets the same name, and `tg check` reports the comment.

Tools and stored queries rely on these properties, so letting the comment win was rejected. [[packages/core/src/latmd/properties.ts#withoutDerived]] holds the rule; framework facts such as an ADR's `date` count as derived.

- motivated_by:: [[section-properties#Comment below the heading]]

## Note sections as nodes

In a note outside the docs folder only a section that has properties is a node: labeled `Section`, joined to the note by `contains`, and without the note's type.

A node for every section was rejected, because existing queries on whole notes would return more. For the same reason links to such a section still end at the note, as [[cli#Markdown notes]] describes. A role sees the section when it sees the note or selects the section, and `exclude.types: [Section]` takes it out of the note's text ([[packages/core/src/roles/visibility.ts#roleVisibility]]). In a spec file that is also a note, properties below a requirement or record title belong to that node only.

- motivated_by:: [[section-properties#Comment below the heading]]
- motivated_by:: [[cli#Markdown notes]]

## Merged Section type

What the ontology says about the built-in type `Section` holds for every section, requirement and scenario, and each `Types/` file may add to it.

[[packages/core/src/latmd/property-check.ts#checkSectionProperties]] looks a property up on the section's types and their supertypes, then on `Section`. It judges only what a comment sets: undeclared names, values and lists. Missing required properties are not reported, since files carry them in frontmatter. Any other type declared twice is still a duplicate ([[graph-model#Schema notes]]), because merging it would hide a mistake.

- motivated_by:: [[section-properties#Comment below the heading]]
- motivated_by:: [[code-ontology#Two layers]] {note: "a project extends types that a bundled ontology declares"}
