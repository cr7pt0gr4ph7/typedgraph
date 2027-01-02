---
type: Scenario
lat:
  require-code-mention: true
---
# TG Validate Tests

Test specifications for `tg validate`, covering every scenario in the tg-validate spec. See [[cli#Vault validation]].

## Findings reported

A Person note without its required `email` and a disallowed edge are listed per note with severity, code and 1-based line, the summary counts them, the exit code is 0 and no file changes.

## Clean vault

A vault without findings prints one summary line and exits 0.

## Vault without schemas

With no schema notes the first finding is a `missing-ontology` error on `Types` and exit 1, then only `edge-syntax` and `embed` findings appear, with their lines; `--ignore missing-ontology` exits 0.

## Empty schema folder

With no schema notes directly in `Types/` the text output shows the `missing-ontology` error with one error counted, `--schema-only` exits 1 too, and a `--schema-folder` that does not exist is named in the finding.

Notes in `Types/` without frontmatter, or whose frontmatter is not a valid YAML mapping, count as no schema notes; the message then counts them and names each with its reason.

## Finding codes

A disallowed edge gives `edge-not-allowed` as a warning with path and line; `edges: 5` in a schema note gives `invalid-declaration` as an error and exit code 1.

## Invalid frontmatter

Unparseable Markdown frontmatter, a YAML list as frontmatter and an AsciiDoc leading block that is not YAML each give exactly one `frontmatter-yaml` warning.

## Exit codes

Warnings exit 0, `--strict` makes them exit 1, and a missing vault or an unknown format exits 2 with an error.

## Selecting findings

`--ignore` and `--only` filter findings and counts by code, and `--schema-only` reports a duplicate type but not a malformed edge in a data note.

## Broken config

A `.tg/config.json` that is not JSON, or has invalid keys, is an `invalid-config` error that names the file once and exits 1, and `--ignore invalid-config` skips it.

## Only hides a missing ontology

With no schema notes, `--only edge-syntax` exits 0 but warns on stderr as `tg ontology check` does; `--ignore missing-ontology` silences the warning.

## Unknown finding code

A misspelled code in `--only` or `--ignore` is named on stderr with the code it resembles and exits 2, instead of hiding every finding.

## Frontmatter edges flag

`--frontmatter-edges` makes a frontmatter link to the wrong type a finding, and without it the same vault is clean.

## Frontmatter edges from the config

`parser.frontmatterEdges: true` in the vault's `.tg/config.json` reads frontmatter links as edges without the flag, and a value that is not a boolean is reported and off.

`--no-frontmatter-edges` and `--frontmatter-edges=false` turn it off, and `--frontmatter-edges` turns it on over `false`.

## Choosing notes

The options that choose which notes are read, each checked through the notes that get a finding. See [[cli#Vault validation#Choosing the notes to read]].

### Default selection

Without options, and with `--no-exclude-gitignore`, a Git-ignored README in `node_modules` is read and a dot folder is not.

### Exclude wins

A note that matches both `--include` and `--exclude` is left out, in either order of the options.

### Include only narrows

An include that names a dot folder or a folder `--exclude-gitignore` leaves out brings neither back.

### Glob syntax

Run from another folder, a bare name matches at any depth, a leading `/` or `./` anchors it to the vault, a folder selects everything below it, and spaces after commas do not count.

### Glob files

Comments, blank lines, CRLF line ends and `!` work, the file is found from the working directory, and a `!` takes nothing back from another option's list.

### Unusable selection

Includes that match no note, and a glob file that is missing or a directory, exit 2 with a message and no output; one matching include is enough, and an exclude may match nothing.

### Git rules

In a vault below the repository root, parent and nested `.gitignore` files, `.git/info/exclude` and a submodule's own rules apply, a tracked note stays, and `!` below an ignored folder does nothing.

### Outside a Git repository

A warning says that Git cannot be asked, and nested `.gitignore` files inside the vault apply as Git would apply them.

### Link to a left-out note

A note whose edges lead to left-out notes has no finding under `--strict`.

### Schema notes left out

An include without the schema folder reports `missing-ontology` and warns why; including the folder, or `--ignore missing-ontology`, removes both.

## Output formats

`--json` and `--format json` print one document with `ok`, note count, counts by severity and findings; `--format sarif` prints a SARIF 2.1.0 log with rules, levels and physical locations.

## Plugin and command agree

The example vault gives the same findings through `tg validate --json` and through the plugin's `VaultIndex.diagnostics()` without lat.md link findings.
