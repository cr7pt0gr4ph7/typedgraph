# tg-check Specification

## Purpose
Defines the read and validate commands and the rule that `tg check` agrees with lat.md on whether a project is valid.

## Requirements

### Requirement: Locate and section
The system SHALL find sections by id or fuzzy name with `tg locate` and print a section with its content, outgoing and incoming references with `tg section`, whose `--json` SHALL hold the section's text as `text`. The outgoing references SHALL cover links to sections, requirements, scenarios, elements and code, and links that lead nowhere, marked as such. With `--json`, `outgoing` and `referencedBy` SHALL hold the lines of the text output, and beside them `outgoingLinks` and `incomingLinks` SHALL list the same links as objects with the `id`, `file` and `line` of the node or code a link leads to, and of the section a link is written in with the line of the link. A link that leads nowhere SHALL have `missing: true` in place of file and line, and for a role a hidden node SHALL give only what the role shows of it. The JSON of a requirement or scenario SHALL have `incomingLinks` too.

#### Scenario: Fuzzy locate
- **WHEN** `tg locate "Edge Syntax"` runs and a section has that title
- **THEN** it prints that section's id and file range

#### Scenario: Word inside a name
- **WHEN** `tg locate token` runs and the only name with the word is `Checks token`
- **THEN** it says that there is no exact or fuzzy match, points to `tg search` and exits 1

#### Scenario: Incoming references
- **WHEN** `tg section "graph-model#Nodes"` runs and another section links to it
- **THEN** the output lists that section under incoming references

#### Scenario: Outgoing references
- **WHEN** `tg section` prints a section that links to `[[openspec:auth#Login]]` and to `[[notes#Gone]]`, which does not exist
- **THEN** the section's references list the requirement by its id, and `[[notes#Gone]]` as not found

#### Scenario: Text in the JSON
- **WHEN** `tg section "login#Checks token" --json` runs
- **THEN** `text` holds the section's markdown from its heading on, as for a requirement

#### Scenario: Links in the JSON
- **WHEN** `tg section "notes#Cache" --json` runs, the section links to `[[notes#Other]]` and to `[[notes#Gone]]`, which does not exist, and another section links to it in line 9
- **THEN** `outgoingLinks` gives the id, file and first line of `notes#Other` and marks `notes#Gone` as missing, `incomingLinks` gives the id and file of the linking section with line 9, and `outgoing` and `referencedBy` hold the lines of the text output

### Requirement: Refs and expand
The system SHALL list the sections and code locations referencing a section with `tg refs [--scope md|code|md+code] <query>` (default `md+code`). With `tg expand [--stdin] [--code off|annotated|all] [text]` it SHALL rewrite each `[[ref]]` to the canonical id of the section it locates and append a `<lat-context>` block giving, for each ref, the section id, its `file:start-end` location and the first line of its leading paragraph; with `--json` it SHALL print the rewritten text and the resolved refs instead. Both SHALL accept the id of a requirement or scenario, looked up in the specs only. When any ref cannot be located, `tg expand` SHALL name it, ask the user to correct it and exit 1. Without text and without `--stdin` it SHALL be a usage error.

#### Scenario: Code reference listed
- **WHEN** a source file has `// @lat: [[tests#Login]]`
- **THEN** `tg refs tests#Login` lists that file and line

#### Scenario: Expand text
- **WHEN** `tg expand "see [[architecture#Source of truth]]"` runs
- **THEN** the link becomes `[[lat.md/architecture#Architecture#Source of truth]]` and a `<lat-context>` block lists `lat.md/architecture.md:<start>-<end>`

#### Scenario: Unknown ref
- **WHEN** `tg expand "[[zzz]]"` runs and no section name is close to `zzz`
- **THEN** it names `zzz`, asks the user to correct the reference and exits 1

#### Scenario: No text given
- **WHEN** `tg expand` runs without text and without `--stdin`, also when text is piped in
- **THEN** stderr says that there is no text to expand and names `--stdin`, stdout is empty and the exit code is 2; with `--stdin`, empty input prints nothing and exits 0

#### Scenario: References of a requirement
- **WHEN** `tg refs "openspec:auth#Token refresh"` runs, a section links to that requirement and a source file implements it
- **THEN** the section and the file with its line are listed

#### Scenario: Expand a spec id
- **WHEN** `tg expand "see [[openspec:auth#token refresh]]"` runs
- **THEN** the link holds the id as the spec writes it, and the `<lat-context>` block gives its file, lines and first line of text

#### Scenario: Unknown spec ref
- **WHEN** `tg expand "[[openspec:auth#Token refrsh]]"` runs
- **THEN** it exits 1 with the nearest requirement as a suggestion

### Requirement: Expand links to code
With `--code all`, `tg expand` SHALL also resolve links to code, which `tg check` accepts, before it looks for a section: it SHALL keep the link as written and give its file, the lines of the declaration and the declaration's first line, or only the file when the link names no symbol or the language is not read for symbols. A link to code that `tg check` reports as broken SHALL be named with the reason, and the exit code SHALL be 1. With `--code annotated` it SHALL do so only for files and symbols that are in the graph in the code mode `annotated`; any other valid link to code SHALL stay unresolved with exit 1, and the message SHALL name `--code all`. With `--code off`, which SHALL be the default whatever `TG_CODE` says, every link to code SHALL stay unresolved with exit 1, and the message SHALL name `--code all` when the link is valid. Behind a role, a link to an MDX page that is a note the role hides SHALL be given as a hidden node, and a silent role SHALL treat it as a missing file.

#### Scenario: Link to a declaration
- **WHEN** `tg expand --code all "see [[src/auth.ts#login]]"` runs and `login` is declared in lines 3 to 5
- **THEN** the `<lat-context>` block gives `src/auth.ts:3-5` and the first line of the declaration, and the exit code is 0

#### Scenario: Broken link to code
- **WHEN** `tg expand --code all "[[src/auth.ts#gone]]"` runs and the file has no such symbol
- **THEN** it says that the symbol is not in the file, asks the user to correct the reference and exits 1

#### Scenario: Code not asked for
- **WHEN** `tg expand "see [[src/auth.ts#login]]"` runs
- **THEN** it says that the link leads to code, names `--code all` and exits 1

#### Scenario: Annotated code only
- **WHEN** `tg expand --code annotated` gets links to a function with an `@tg:` comment and to one without, in the same file
- **THEN** it resolves the first, says that the second leads to code without an annotation, names `--code all` and exits 1

#### Scenario: Link to a hidden MDX page
- **WHEN** `tg expand --code all "[[book/plan.mdx#Budget]]"` runs for a role that hides the note `book/plan.mdx`
- **THEN** it gives the marker of the note and nothing of its content, and a silent role gets the message for a missing file

### Requirement: Check
The system SHALL report every broken wiki link, broken code reference (including `openspec:` annotation targets and unknown entries in `openspec:` frontmatter), leading-paragraph violation and uncovered `require-code-mention` section, and SHALL exit 1 when any exist. A broken `.tg/config.json` SHALL be a finding whatever the scope. Missing OpenSpec traceability SHALL NOT be a finding.

#### Scenario: Broken config in every scope
- **WHEN** `.tg/config.json` is not valid JSON or has an invalid key, and `tg check` runs without a scope or with `md`, `code-refs`, `index` or `sections`
- **THEN** it reports one finding on `.tg/config.json` and exits 1

#### Scenario: Uncovered test spec
- **WHEN** a file with `require-code-mention: true` has a leaf section no code comment references
- **THEN** `tg check` reports that section and exits 1

#### Scenario: Clean project
- **WHEN** all links resolve and all rules hold
- **THEN** `tg check` prints a success line and exits 0

#### Scenario: Unknown frontmatter capability
- **WHEN** a lat.md file has `openspec: [no-such-cap]`
- **THEN** `tg check` reports the file and the unknown name and exits 1

#### Scenario: Untraced requirement
- **WHEN** a requirement has no `implements` annotation
- **THEN** `tg check` does not report it

#### Scenario: Spec link in docs
- **WHEN** a lat.md file links `[[openspec:cap#Req]]` or `[[openspec:cap#Req#Scenario]]`, as a plain link or a typed edge line
- **THEN** `tg check` resolves it against the spec index like a `@tg:` target, reporting only a link that names no requirement or scenario, and a plain link is a `references` edge to that node in the graph

### Requirement: Colored check output
When color is allowed (see the tg-cli Color opt-out requirement), `tg check` SHALL show each finding's location in gray, every `[[wiki link]]` in a message in cyan, the error count in red, the success line in green, the word `warning` in yellow and the scan summary in gray. The text with the escape sequences removed SHALL be exactly the text printed without color, so the findings still compare with `lat check`.

#### Scenario: Colored findings
- **WHEN** `tg check` finds a broken link in a terminal that shows color
- **THEN** the location, the link and the error count are colored, and stripping the escape sequences gives the same findings as `tg check --no-color`

#### Scenario: Colored success
- **WHEN** `tg check` passes in a terminal that shows color
- **THEN** `All checks passed` is printed in green

### Requirement: Parity with lat.md
The system SHALL produce the same set of findings as `lat check` on every fixture project in the parity suite, except for differences recorded as intentional.

#### Scenario: This repository
- **WHEN** both tools run over this repository's `lat.md/`
- **THEN** both report no findings

#### Scenario: Seeded breakage
- **WHEN** a fixture contains a broken link, an overlong leading paragraph and an uncovered spec
- **THEN** both tools report the same three findings

### Requirement: Directory index files
The system SHALL require each directory in `lat.md/` that has children to have an index file `<dir>.md` listing every child as `- [[name]]` with a description, and `tg check` SHALL report a missing index file, a child missing from it and an entry for a file that does not exist, suggesting the listing to add.

#### Scenario: Child missing from the index
- **WHEN** `lat.md/tests/new.md` is added and `lat.md/tests/tests.md` does not list it
- **THEN** `tg check` reports `new` as missing from `tests.md`, shows the line to add and exits 1

### Requirement: Check JSON report
`tg check --json` SHALL print one JSON document holding `ok`, `findings`, `warnings`, the number of scanned files per extension and the elapsed time, and SHALL use the same exit codes as text output.

#### Scenario: JSON with findings
- **WHEN** `tg check --json` runs on a project with one broken link
- **THEN** stdout is one JSON document with `ok` false and that link in `findings`, and the exit code is 1

### Requirement: Spec ids in locate and section
`tg section` SHALL accept the id of a requirement or scenario of any spec framework the project uses, and print its full text, scenario steps included, with its file, line and the sections and code that reference it. `tg locate` SHALL find requirements and scenarios by id or by name, listed after matching sections. A spec id SHALL be looked up in the specs only. Any other query that matches a section today SHALL give the same section as before.

#### Scenario: Requirement by id
- **WHEN** `tg section "openspec:auth#Token refresh"` runs and that requirement has two scenarios
- **THEN** its text and the steps of both scenarios are printed with file and line, and the code that implements it is listed

#### Scenario: Scenario by id
- **WHEN** `tg section "openspec:auth#Token refresh#Expired token"` runs
- **THEN** only that scenario's steps are printed, with its file and line

#### Scenario: Locate by name
- **WHEN** `tg locate "Token refresh"` runs and a section and a requirement have that name
- **THEN** both are listed, the section first

#### Scenario: Section named like the requirement
- **WHEN** `tg section "openspec:auth#Token refresh"` runs and a section `lat.md/tests/auth#Token refresh` exists
- **THEN** the requirement is printed, not the section

#### Scenario: Unknown spec id
- **WHEN** `tg section "openspec:auth#Nothing"` runs
- **THEN** it exits 1 with the nearest requirement as a suggestion, when there is one

### Requirement: Drawings
A Markdown file with `excalidraw-plugin` in its frontmatter SHALL be read as a drawing: one node named after the file, typed by its `type` frontmatter. Its wiki links outside the drawing data SHALL be checked, except links to embedded assets. It SHALL produce no edges, be exempt from the leading-paragraph rule and the index listing, and never be written to by `tg link`.

#### Scenario: Edge syntax as drawn text
- **WHEN** a drawing holds the text `- motivated_by:: [[decisions#Other]]`
- **THEN** no edge is created

#### Scenario: Broken shape link
- **WHEN** a drawing links a shape to a section that does not exist
- **THEN** `tg check` reports the broken link
