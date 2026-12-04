# Color schemes

Builds a single HTML page for trying color schemes on `tg ontology` output. It shows the real output of `tg ontology` (on this repository) and `tg ontology check` (on a small generated project), with every styled run tagged by the style key in `packages/cli/src/colors.mts` that colored it. In the page you can switch between schemes, add, duplicate, rename and delete them, compare two side by side, try several terminal palettes, and edit each key in `node:util` `styleText` syntax: a space-separated list of formats, another key's name to reuse its style, or nothing for plain text. Export gives the scheme as a `DEFAULT_STYLE_OPTIONS` object.

| File | What it does |
|---|---|
| `generate.mjs` | Bundles `capture.mts` with esbuild, runs it on the repository and on a generated project, and writes the page |
| `capture.mts` | Runs one `tg` command with every style key set to its own name and prints the output as JSON segments `{t, k}` |
| `shim-util.mjs` | Stands in for `node:util` inside `colors.mts`: its `styleText` tags a run with its key instead of coloring it |
| `page.html` | The page; `generate.mjs` replaces its `/*DATA*/null` with the captured segments |

## Usage

From the repository root, after `npm install`, `npm run cli-color-schemes` writes `.color-preview/tg-color-schemes.html`. It bundles the CLI from source, so it needs no `npm run build:cli` first. The step it runs, with a path of your choice:

```bash
node scripts/color-schemes/generate.mjs . /tmp/tg-color-schemes.html
```

`.color-preview/` is git-ignored. The page needs no server; open the file in a browser. Schemes you edit are kept in the browser's local storage.
