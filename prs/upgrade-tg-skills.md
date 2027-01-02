---
title: "chore: update the tg skills for Claude Code to 0.49.0"
head: claude/upgrade-tg-skills
base: main
---
Claude Code sessions in this repository now get the `tg` skills of version 0.49.0, as written by `tg upgrade`.

- **New: `tg-harvest`** proposes decisions and constraints from past agent sessions, for a person to review.
- **`tg-impact`** starts with `tg impact` and `tg context` instead of Cypher queries, which remain as a fallback.
- **`tg-docs`** covers `tg context`, `tg record`, `tg link`, `tg unlink`, hidden edges and evidence from agent sessions.
- **`tg-graph`** explains how to query the ontology itself with `tg ontology cypher`.
- **`tg-team`** covers the handle check of `tg review`, and citing the session a decision came from.
- **`tg-trace`** mentions `tg trace --html`.

`tg-audit` and `tg-migrate` were already up to date.

## Not included

`tg upgrade` also offers a `PreToolUse` hook in `.claude/settings.json` and a line about `tg ontology cypher` in `CLAUDE.md`. Both are left out, so this changes skills only. Running `tg upgrade` again adds them.

## Checks

`tg check`, `lat check` and `tg ontology check` pass. No code changed, so the test suite was not run.
