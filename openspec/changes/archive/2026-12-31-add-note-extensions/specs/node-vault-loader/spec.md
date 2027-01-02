# Spec Delta

## MODIFIED Requirements

### Requirement: List markdown files
The loader SHALL list note files (`.md` and `.markdown`, and `.adoc` and `.asciidoc` unless the caller turns AsciiDoc off) under a directory with `/`-separated relative paths, sorted, skipping any dot-prefixed folder and any folder named in a caller-supplied ignore list.

#### Scenario: Dot folders skipped
- **WHEN** a directory contains `.obsidian/x.md`, `.trash/y.md` and `a.md`
- **THEN** only `a.md` is listed

#### Scenario: Ignore list honored
- **WHEN** the ignore list contains `node_modules` and a nested `node_modules/pkg/README.md` exists
- **THEN** that file is not listed

#### Scenario: AsciiDoc listed
- **WHEN** a directory contains `a.md` and `book/ch01.adoc`
- **THEN** both are listed, and only `a.md` when AsciiDoc is turned off

#### Scenario: Both spellings listed
- **WHEN** a directory contains `a.markdown` and `b.asciidoc`
- **THEN** both are listed, and only `a.markdown` when AsciiDoc is turned off
