---
type: Scenario
openspec: [section-properties]
lat:
  require-code-mention: true
---
# Property Comments Tests

Test specifications for properties written in `@tg:` comments. See [[section-properties]].

## Paragraph right after the comment

The paragraph on the line after a property comment is the summary, and its links are checked.

## Summary behind a role

A role that hides an element of the section reads the same summary, without the property comment above it.

## Several lines and comments

Comments below one heading add up, may span lines, and the last value wins.

## Comment further down

A comment after a paragraph belongs to the innermost section around it.

## Other comments

Fenced, evidence and non-block `@tg:` comments set nothing and are not reported.

## Query by section property

A docs section is found by a property from its comment.

## Edge line added below the comment

`tg link` keeps the comment directly below the heading.

## Requirement with a property

A requirement has the property, and its text does not hold the comment.

## Scenario and decision record

Scenario headings and ADR titles take properties too.

## Comment below a subheading

Below a subheading of a requirement or an ADR, the requirement or the record has the properties.

## Requirement as a list item

An indented comment below `FR-001` is that requirement's only, in Spec Kit, GSD, BMAD and OpenFlow files.

## Criterion as a numbered item

Indented below a numbered criterion, the criterion has the properties; after the list, the requirement around it.

## Unindented comment below an item

`tg check` reports the comment when no heading around it is a requirement, and says to indent it.

## Comments in nested lists and code

Comments in deeply indented items are read, those in indented or fenced code are not.

## List item in a note

A section of a spec file that is also a note keeps only the properties that belong to no requirement.

## Requirement as a table row

A comment in any cell of a row gives that requirement the properties, and its text and priority stay clean.

## Table in a section

A comment in a table of a docs section belongs to the section and is not in its summary.

## Table with a hidden link

Behind a role, the summary of a table that links a hidden section has the marker and still not the comment.

## Unreadable comment in a cell

`tg check` reports malformed and unclosed comments in cells, and those in a spec row that is no requirement.

## Comment shown in a table

Comments in code spans and in tables inside fences are left alone.

## Element with an id

The element has the properties, its attributes win, and its section, requirement and text stay clean.

## Element the ontology makes a node

An element without an `id` has the properties only when `Types/` makes it a node; otherwise the section has them.

## Comment at the top of a note

Above the first heading the note has the properties, and its frontmatter wins.

## Section of a note

A note's section with properties is a `Section` node the note contains.

## Whole notes unchanged

Queries on notes and links to a note's section give the same results as without the comment.

## Role that selects a note section

A role that selects one section of a note reads that section only; one that excludes sections does not read it in the note.

## Comment sets a derived property

The derived value stays, the other properties are set and `tg check` names the clash.

## Misplaced or malformed comment

`tg check` names the line of a comment it cannot read, or that stands above the first heading of a docs file.

## Heading that is no requirement

A comment below another heading of a spec file is reported, unless the file is also a note.

## Property not declared

`tg ontology check` reports a property neither the type nor `Section` declares.

## Value not allowed

Values outside the declared ones, and lists for a single-valued property, are reported.

## No declaration

Without a declaration for the section's types there is nothing to report.

## Section property on a requirement

A property declared for `Section` is allowed on a requirement.

## Element and code

Properties of elements and code are checked against `Element`, `CodeSymbol` and `CodeFile` only.

## Declaration

A property comment in code sets properties on the declaration that follows, and later comments win.

## File

Without a declaration, or above a test, the file has the properties and a warning says so.

## Comment that cannot be read

`tg check` reports a malformed code comment or a derived name, but not a string that quotes a comment.

## AsciiDoc sections and the note

Comments give properties to the section they belong to, and to the note before the first section.

## AsciiDoc comment that cannot be read

`tg check` reports a malformed block and a property the leading block already sets; listings are not read.

## Comments of an MDX note

Comments in the MDX form give properties to the note and its sections, and `tg check` reports a malformed one.

## Annotated section of an MDX note

A section with properties and an annotation is one node with both labels, below the same parent.

## Merged Section type

Properties from several `Types/` files add up, and a name given twice is reported.
