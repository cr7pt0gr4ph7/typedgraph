## Context

`<!-- @tg: {…} -->` had to stand directly below a heading. The first design rejected a comment anywhere in the section, because one that moved with a paragraph would change owner without a word. Edge lines have always worked that way, and one rule for both is easier to learn than a safer second one.

## Decisions

**1. The owner is the source of an edge in the same place.** Element node, else section, else note, in Markdown; the declaration that follows, else the file, in code; the next or enclosing section, else the note, in AsciiDoc. Each reader asks the code that already places its edges. Supersedes decision 1 of `add-section-properties`.

**2. In a spec file the nearest requirement above counts.** The spec readers take no edges outside elements, so there is no rule to copy. A comment below `#### Notes` of a requirement or `## Status` of an ADR belongs to the requirement or the record, whose text the lines are part of.

**3. Where an edge is dropped, `tg check` reports the properties.** Above the first heading of a docs file nothing owns an edge. Rejected: giving the properties to the title section, which would differ from edges.

**4. Elements without an id wait for the ontology.** Only the ontology says whether such an element is a node, and the parsers do not read it. The section keeps the properties until the graph or the check, which know the ontology, give them to the element.

**5. Written properties of the node win.** Frontmatter, the leading AsciiDoc block and element attributes win over a comment, as derived properties do, and `tg check` reports the clash. Rejected: letting the comment win, since readers other than tg see only the first form.

**6. In code a block stands on one line,** as an edge does. A malformed one is an error only when the comment starts its line: elsewhere the text may be part of a string.

**7. A comment above a test sets properties on the file,** with the warning of a comment that found no declaration. An edge there records the test's name; a file's property has no place for it.

**8. `Section` stays out of elements, notes and code.** What a project declares for every section says nothing about a function. `CodeSymbol`, `CodeFile` and `Element` can be declared like any type.

## Risks / Trade-offs

- [A comment moved with its paragraph changes owner] → As an edge line does; the usual place stays directly below the heading.
- [A property comment in code makes a node in mode `annotated`] → Only where an author wrote one.
