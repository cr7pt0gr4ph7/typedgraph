## Why

MDX notes and property comments were built side by side. MDX already turns `{/* @tg: … */}` into the comment Markdown readers get, so a property comment should work there, also on a section whose node comes from a code annotation.

## What Changes

- **MDX notes.** `{/* @tg: {key: value} */}` sets properties on the note or the section around it, as `<!-- @tg: {key: value} -->` does in a Markdown note, and `tg check` reports a malformed one.
- **Annotated sections.** A section of an MDX note that has an annotation and properties is one node with both labels, `CodeSymbol` and `Section`.

Out of scope: MDX files that no `notes` entry names, and properties on components and exports.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `section-properties`: notes written in MDX.

## Impact

- Adds [[openspec:section-properties#Properties in MDX notes]].
- lat.md sections: `section-properties`, `mdx`, `tests/property-comments`.
- `packages/core`: the note index and the graph builder.
