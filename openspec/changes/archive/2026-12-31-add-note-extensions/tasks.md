# Tasks

## 1. One table of extensions

- [x] 1.1 Replace the extension checks in core and the CLI with `packages/core/src/notes.ts`, without a change in behavior
- [x] 1.2 Keep other hosts as they are, verified by `packages/core/test/note-extensions.test.ts`

## 2. Both extensions in the CLI

- [x] 2.1 Read, find, link and check both, verified by `packages/cli/test/note-extensions.test.ts`
- [x] 2.2 Hide links to hidden notes, verified by `packages/cli/test/role-mcp.test.ts`
- [x] 2.3 Propose `.asciidoc` files in `tg init`, verified by `packages/cli/test/note-extensions.test.ts`

## 3. Documentation

- [x] 3.1 Record the decisions in `lat.md/cli.md`, the test specs in `lat.md/tests/note-extensions.md`, and update help, the config schema, the site, the README and the changelog
- [x] 3.2 Run `tg check`, `lat check`, `tg ontology check` and `tg trace tg-cli`
