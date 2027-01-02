---
title: fix(build): pass options of "npm run cli" on to tg
head: claude/fix-cli-options
base: main
pr: 97
---
`npm run cli` now passes options on to `tg`:

```bash
npm run cli -- --version
npm run cli -- search "edge syntax" --limit 3
```

Before, npm took the options for itself, so the first command printed the version of npm and `npm run cli -- ontology --help` printed the help of npm. Commands without options already worked.

The root script was missing the trailing `--` that `site` and `explorer` have.

## Checks

`--version` and `--limit` were run through the script and reach `tg`. `tg check`, `lat check` and `tg ontology check` pass.
