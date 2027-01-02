---
title: "test(cli): share the helpers of the CLI tests"
head: claude/shared-tg-test-helpers
base: main
pr: 124
---
Dozens of CLI test files had their own copies of the same helpers, which had drifted apart in small ways. They now use one set in `packages/cli/test/support/`. Nothing changes for users of `tg`: only tests and their documentation are touched.

## For writers of tests

| To | Use |
|---|---|
| Run a command in-process | `tg`; `tgJson` for its parsed `--json` output, `rows` for the rows of a Cypher query |
| Make a project | `folder`, which is removed after the tests, and `write`, `read`, `edit` and `files` |
| Check that a command wrote nothing | `snapshot` |
| Set up a repository | `git`, `gitOut`, `initRepo`, `commit`, `shallowClone` |
| Answer prompts as a person at a terminal | `terminal` |
| Talk to the MCP server | `mcpClient`, `connectClient` |
| Turn color on | `useForcedColor`, `forceColor`, `FORCED` |
| Use fixture transcripts of agent sessions | `addClaudeSession`, `claudeSessions`, `sessionFixture` |
| Put annotations in fixtures | `TG`, `LAT` |
| Read files of this repository | `REPO`, `bundled` |

`CONTRIBUTING.md` and "Shared test helpers" in `lat.md/cli.md` now ask to use these helpers, and to extend them rather than write a copy in a test file.

## Stricter tests

No test was added or removed, but some now check more:

- `tgJson` and `rows` fail on an unexpected exit code or any output on stderr. A command that is meant to exit with findings passes `code: 1`.
- `edit` fails when the text to replace is missing, instead of doing nothing.
- `snapshot` compares folders, file contents and modification times. The local versions compared only some of these.

## Reviewing

The commits each move one helper or one group of test files, so they are easiest to read one by one.

## Checks

The type check of the CLI and the full test suite pass, as do `tg check`, `lat check` and `tg ontology check`.
