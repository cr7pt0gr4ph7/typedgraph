# Tasks

## 1. One table of extensions

- [x] 1.1 Replace the extension checks in core and the CLI with `packages/core/src/notes.ts`, without a change in behavior
- [x] 1.2 Resolve links and titles the same in every host, verified by `packages/core/test/note-extensions.test.ts`

## 2. Both extensions in the CLI

- [x] 2.1 Read, find, link and check both, verified by `packages/cli/test/note-extensions.test.ts`
- [x] 2.2 Hide links to hidden notes, verified by `packages/cli/test/role-mcp.test.ts`
- [x] 2.3 Propose `.asciidoc` files in `tg init`, verified by `packages/cli/test/note-extensions.test.ts`

## 3. Other hosts

- [x] 3.1 List and read both in the node loader, the sidecar and VS Code, verified by their tests
- [x] 3.2 Read both in Obsidian through the vault, verified by `packages/plugin/test/asciidoc-index.test.ts`
- [x] 3.3 Write inverse edges into `.markdown` notes, verified by `packages/core/test/note-extensions.test.ts`

## 4. Exports and schema notes

- [x] 4.1 Write `.markdown` notes as `.md` in both exports, verified by `packages/cli/test/note-extensions.test.ts`
- [x] 4.2 Read `.markdown` schema notes in every host and keep their name on import, verified by `packages/cli/test/note-extensions.test.ts` and `packages/plugin/test/asciidoc-index.test.ts`

## 5. Documentation

- [x] 5.1 Record the decisions in `lat.md/cli.md`, the test specs in `lat.md/tests/note-extensions.md`, and update help, the config schema, the site, the README and the changelog
- [x] 5.2 Run `tg check`, `lat check`, `tg ontology check` and `tg trace tg-cli`
