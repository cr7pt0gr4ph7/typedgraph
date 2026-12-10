## 1. CLI

- [x] 1.1 Declare the global `--json` as a choice-bool over `pretty`, `compact` and `minify`; pass `Ctx.jsonFormat`
- [x] 1.2 Print every command's JSON through `toJson(value, ctx.jsonFormat)`; run MCP tools with `--json=compact`

## 2. Tests and docs

- [x] 2.1 Output tests in `packages/cli/test/cli-core.test.ts` and `check.test.ts`
- [x] 2.2 Update `lat.md/cli.md`, `lat.md/tests/cli-core.md` and the CLI README
- [x] 2.3 `npm test`, `tg check`, `lat check` and `tg ontology check` pass
