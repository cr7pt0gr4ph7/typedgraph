## Why

`--json` printed indented JSON from some commands and one line from others, and a script could not choose. People reading output want it indented; scripts, pipes and agents want it on one line.

## What Changes

- **`--json[=<format>]`.** `--json` and `--json=pretty` indent the document, `--json=minify` prints it on one line without whitespace, and `--json=compact` is the same as `minify` for now, a name kept for a denser layout that still breaks lines. `--json=false` still turns JSON off. The global `--json` becomes a `choice-bool` option with `pretty` as its default choice.
- **Every command follows it.** Each prints its JSON through `toJson(value, ctx.jsonFormat)`, so `locate`, `section`, `refs`, `expand`, `search`, `cypher`, `edges`, `init` and `upgrade` now indent under plain `--json`. Commands with their own `--format json` use the same format.
- **MCP server.** It runs its commands with `--json=compact`, so tool results stay on one line.

## Capabilities

### Modified Capabilities
- `tg-cli`: JSON output formats.

## Impact

- `packages/cli/src/cli/json.mts`: `JSON_FORMATS` and `toJson(value, format)`.
- `packages/cli/src/cli.mts`, `packages/cli/src/cli/context.mts`: the global `--json` and `Ctx.jsonFormat`.
- Every command that prints JSON, and `packages/cli/src/commands/mcp-server.mts`.
