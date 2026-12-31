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
- Other hosts, and the vault commands `tg validate` and `tg sync`.

## Decisions

**1. A table says how each extension is read,** and every reader asks it.
- Rejected: longer regular expressions in each file. Every new spelling would mean finding all of them again.

**2. Core functions take a scope that is `shared` by default.** Only the CLI passes `cli`, so hosts that share the code do not start to resolve links to files they never index.

**3. Folders take both spellings in.** They are other names for formats a folder already covers. MDX keeps its own entry, because it is a format of its own.
- Rejected: an entry of their own. A file that is plainly Markdown would be skipped in silence.

**4. A link falls back from the usual spelling to the others,** as `.md` already does to `.mdx`, only when no file has the exact name. `include::` does not, because Asciidoctor would fail on it.

**5. `.markdown` stays in the code scan, `.asciidoc` leaves it.** `lat check` reads annotations in `.markdown`, and the two tools must agree. AsciiDoc notes read their own comments as edges, so a scan would count them twice.

## Risks

- New findings after an upgrade. The changelog and the site name the entry that takes the files out.
