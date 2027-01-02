---
title: docs(cli): fill gaps in the command help, user guide and query cheatsheet
head: claude/cli-help-gaps
base: main
pr: 99
---
The command help and the docs now say what readers had to find out by trying. No command behaves differently.

- **`tg hook`**
  - `PreToolUse` adds the context of a file once per session, and again when that context has changed.
  - `SessionStart` only works when sessions are enabled.
  - Claude Code treats exit code 2 as a block, also after a mistake in the hook's command line.
- **`tg gen --integrations`**: `github-action` changes nothing in the printed text.
- **`tg import --mount`**: the link holds an absolute path, so a committed link does not work on another machine.
- **`tg search --limit`**: each ranking, by words and by meaning, stops at 50 results.
- **Query cheatsheet**: the `Element`, `Session` and `Episode` nodes with their properties, and the `episode_of` and `touched` edges.
- **Agent writes**: the introduction mentions `tg unlink --all`.

## Checks

Type checks, the full test suite, `tg check`, `lat check` and `tg ontology check` pass on the branch, and the website builds.
