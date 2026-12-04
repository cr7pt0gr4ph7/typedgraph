---
type: Scenario
openspec: ["tg-cli#Schema folder", "tg-cli#Templates folder"]
lat:
  require-code-mention: true
---
# CLI Core Tests

Test specifications for the `tg` entry point, root discovery, output contract and packaging described in [[cli#Packaging]].

## Project root discovery

How `tg` decides which directory is the project.

### Run from a subdirectory

Running from `src/auth/` of a project whose root holds `lat.md/` finds that root by walking upward, so hooks work from any directory.

### Explicit directory

`--dir` wins over the working directory, so a command can target another project without changing directory.

### No project found

With no `lat.md/` or `.tg/` above the working directory a command exits 2 and suggests `tg init`.

### tg.md project

A project whose root holds `tg.md/` and no `lat.md/` is found from a subdirectory and checks clean.

### Repository named lat.md

A `lat.md/` folder that is its own git clone does not make its parent a project, so a run beside it finds no project.

## Output and exit codes

The contract hooks and CI rely on.

### Findings

A command that reports findings exits 1, distinct from exit 2 for usage and internal errors.

### JSON output

`--json` makes stdout a single JSON document and nothing else.

### No match

Under `--json`, `section`, `refs`, `locate`, `expand`, `search` and `edges` print exactly one JSON document when nothing matches or a ref fails, and still exit 1.

## Color opt-out

How `--no-color` and `NO_COLOR` reach output that commands do not print themselves, described in [[cli#Color output]].

### Picker without color

The terminal checklist and single choice draw their title, hint line and markers with no SGR sequence when color is off and with them when it is on, and still move the cursor to redraw.

### Pickers get the color setting

`run` hands the pickers of `tg init` the same color setting as the command: off under `--no-color`, on without it.

### No-color flag

`--no-color` turns color off, whatever the environment holds.

### NO_COLOR set

A `NO_COLOR` with any value, `false` included, turns color off; it is read from the environment `run` is given, not from the process.

### NO_COLOR empty

A `NO_COLOR` set to the empty string turns color off too, as Node's `styleText` does.

## Color by default

When `tg` colors without an opt-out, mirroring Node's `styleText` for stdout, described in [[cli#Color output]].

### Piped output

A terminal that supports color gets color; the same command writing to a pipe, or to a host that does not say it is a terminal, does not.

### FORCE_COLOR to a pipe

`FORCE_COLOR` set to empty, `1`, `true`, `2` or `3` colors output that is not a terminal.

### FORCE_COLOR off

`FORCE_COLOR` set to `0` or `false` turns color off even in a terminal.

### Dumb terminal

A terminal with `TERM=dumb`, without `TERM` (outside Windows) or with `NODE_DISABLE_COLORS` is not colored.

### No-color flag beats FORCE_COLOR

`--no-color` turns color off even with `FORCE_COLOR=1`.

### FORCE_COLOR beats NO_COLOR

`FORCE_COLOR=1` colors even with `NO_COLOR` set, empty or not, and with output that is not a terminal, as in Node's `styleText`.

## Colored findings

How `ontology check`, `okf check` and `validate` color their findings through the shared helpers, described in [[cli#Color output]].

### Colored ontology check

Locations are gray; edge names (the unknown one and its suggestion), type names, property names and values have the `tg ontology` styles; the count is red; the stripped text equals the `--no-color` text; JSON has plain messages only.

### Colored OKF check

Locations and the path of an unresolved link are gray, `description` has the property name style, the error count is red and the warning count yellow, and the stripped text equals the `--no-color` text.

### Colored validate

The severities are red and yellow, the codes gray and the summary red, and the stripped text equals the `--no-color` text.

### Marked names

`formatMessage` styles each marked name of a message by its role and highlights links in the plain runs; without color, or when the parts do not spell the message, it prints the plain message.

## Color themes

How `--theme` picks the styles of the colored output, described in [[cli#Color output]].

### Monochrome theme

`--theme monochrome` before the command gives the monochrome styles, and the stripped text equals the default theme's.

### Unknown theme

`--theme neon` after the command exits 2 with an error listing the themes and recommending `./`, `../` or `/` for a theme file, and the command does not run; a bare `mine.json` gets the same error, suggesting `./mine.json`.

### Theme file

`--theme` with an absolute or a relative path to a JSON theme file styles the output with the file's styles, unset keys taking the base styles, and the stripped text equals the default theme's.

### Bad theme file

A theme file that cannot be read or used exits 2 before the command runs, with an error naming the file and the problem.

The cases: a missing file, invalid JSON, a non-object, missing `styles`, an unknown style key or format, a non-string style, a cycle of key references and, on a Node older than 26.1, a hex color.

### Theme without color

`--theme monochrome` with `--no-color` prints no escape sequences.

## Colored ontology listing

How the headings and labels of `tg ontology` are styled, described in [[cli#Color output]].

### Heading keys

`Types`, `Edge types` and the `properties:`, `attributes:`, `elements:`, `edges:` and `sections:` labels each take their own style key, and the output strips to the `--no-color` text.

## Colored diffs

How the diffs of `init`, `upgrade` and `migrate` are colored, described in [[cli#Color output]].

### Diff lines

`unifiedDiff` with a formatter makes headers bold, `+` lines green, `-` lines red and `@@` cyan, leaves context plain unless `diffUnchanged` is styled, and strips to the plain diff; with color off it changes nothing.

### Dry runs

`init --dry-run` and `migrate --dry-run` print colored diffs that strip to their `--no-color` text.

## Single bundled package

The package ships as one npm package.

### Clean install

`@typedgraph/cli` declares no runtime dependencies and exposes the `tg` binary, so `npx` needs nothing else.

## Docs folder

The project's docs folder is `lat.md/` when it exists, else `tg.md/`.

### tg.md sections

Sections in `tg.md/` get ids starting `tg.md/`, an annotation pointing at one resolves, and the root index `tg.md/tg.md` is checked like `lat.md/lat.md`.

### lat.md wins

With both folders present every command reads `lat.md/`, so a section only in `tg.md/` is not found.

### Hook names the folder

The prompt hook of a `tg.md/` project reminds the agent to keep `tg.md/` in sync and never mentions `lat.md/`.

## Schema folder

How commands find the schema folder, described in [[cli#Code ontology#Schema folder]].

### Flag over config over default

`--schema-folder` wins over `schemaFolder` in `.tg/config.json`, which wins over `Types/`; `./Ontology/` reads as `Ontology/`, and absolute, `..` and root values are refused.

### Broken config key

A `schemaFolder` that is not a folder path is reported as a config error, falls back to `Types/` and keeps the `notes` globs.

### Schema text follows the folder

Templates name the schema and type template folders only as `{{schema-folder}}` and `{{templates-folder}}`, never as literal `Types/` or `Templates/`.

`tg gen` fills the first from the config or `--schema-folder`, the second with `Templates/`.

### Reading commands

With the config naming `Ontology/`, `ontology` lists its types, `cypher` finds the element node its schema declares (and none with `--schema-folder Nothing`), `validate` and `schema export` read it, and `migrate` types a link from it.

### Bad flag value

`--schema-folder ../up` exits 2 with the same message in `cypher`, `ontology`, `ontology check`, `validate`, `schema export`, `migrate`, `init` and `upgrade`.

## Templates folder

How commands find the folder of the type templates, described in [[cli#Code ontology#Templates folder]].

### Templates flag over config over default

`--templates-folder` wins over `templatesFolder` in `.tg/config.json`, which wins over `Templates/`, in what `tg gen` prints; a broken key is a config error.

### Templates folder refused

`--templates-folder ../up` exits 2 in `init`, `upgrade`, `migrate` and `gen`; one equal to the schema folder exits 2 in the first three without writing.
