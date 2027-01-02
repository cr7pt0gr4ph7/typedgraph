---
title: "chore: update the tg setup for Claude Code to 0.49.0"
head: claude/upgrade-tg-skills
base: main
pr: 116
---
Claude Code sessions in this repository now get the `tg` skills, hooks and instructions of version 0.49.0, as written by `tg upgrade`.

## Skills

- **New: `tg-harvest`** proposes decisions and constraints from past agent sessions, for a person to review.
- **`tg-impact`** starts with `tg impact` and `tg context` instead of Cypher queries, which remain as a fallback.
- **`tg-docs`** covers `tg context`, `tg record`, `tg link`, `tg unlink`, hidden edges and evidence from agent sessions.
- **`tg-graph`** explains how to query the ontology itself with `tg ontology cypher`.
- **`tg-team`** covers the handle check of `tg review`, and citing the session a decision came from.
- **`tg-trace`** mentions `tg trace --html`.

`tg-audit` and `tg-migrate` were already up to date.

## Hook and instructions

- **New `PreToolUse` hook** in `.claude/settings.json`: before Claude edits a file, it is shown the constraints, decisions and requirements that bind that file, once per file and session unless they change. The hook never blocks an edit.
- **`CLAUDE.md`** mentions `tg ontology cypher`.

The hook needs a `tg` that knows it, so update an older install with `npm install -g @typedgraph/cli`.

## Checks

`tg check`, `lat check` and `tg ontology check` pass. Run by hand on `packages/cli/src/update.mts`, the hook returned context for that file. No code changed, so the test suite was not run.
