# Design

## Context

See proposal.md for the motivation. About twenty files each had their own test for `.md`, `.adoc` or `.mdx`.

## Goals / Non-Goals

**Goals:**
- One place that knows the note extensions, so the next spelling is one line.
- The same results for a file whatever its spelling.

**Non-Goals:**
- `.asc`: the files of that name found in published packages were PGP keys and signed statements.
- `.markdown` or `.asciidoc` in the docs folder, which `lat check` rejects or ignores.
- `.markdown` as a schema note, a spec file or an input of `tg export`, whose names are part of their formats.
- Editing properties of a `.markdown` note in Obsidian's graph view: Obsidian has no metadata for it.

## Decisions

**1. A table says how each extension is read,** and every reader asks it.
- Rejected: longer regular expressions in each file. Every new spelling would mean finding all of them again.

**2. Both spellings are shared by every host.** Core functions take a scope that is `shared` by default, so an extension only the CLI reads can stay out of the others.
- Obsidian knows only `.md` as Markdown, so the plugin reads the other files itself, as it does `.adoc`, and asks for each spelling of a link.

**3. Folders take both spellings in.** They are other names for formats a folder already covers. MDX keeps its own entry, because it is a format of its own.
- Rejected: an entry of their own. A file that is plainly Markdown would be skipped in silence.

**4. A link falls back from the usual spelling to the others,** as `.md` already does to `.mdx`, only when no file has the exact name. `include::` does not, because Asciidoctor would fail on it.

**5. `.markdown` stays in the code scan, `.asciidoc` leaves it.** `lat check` reads annotations in `.markdown`, and the two tools must agree. AsciiDoc notes read their own comments as edges, so a scan would count them twice.

## Risks

- New findings after an upgrade. The changelog and the site name the entry that takes the files out.
