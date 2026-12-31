---
type: Scenario
openspec: [section-properties]
lat:
  require-code-mention: true
---
# Property Comments Tests

Test specifications for properties written in a comment below a heading. See [[section-properties]].

## Paragraph right after the comment

The paragraph on the line after a property comment is the summary, and its links are checked.

## Several lines and comments

Comments below one heading add up, may span lines, and the last value wins.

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

## Section of a note

A note's section with properties is a `Section` node the note contains.

## Whole notes unchanged

Queries on notes and links to a note's section give the same results as without the comment.

## Role that selects a note section

A role that selects one section of a note reads that section only; one that excludes sections does not read it in the note.

## Comment sets a derived property

The derived value stays, the other properties are set and `tg check` names the clash.

## Misplaced or malformed comment

`tg check` names the line of a comment it cannot read or that has no heading.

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

## Merged Section type

Properties from several `Types/` files add up, and a name given twice is reported.
