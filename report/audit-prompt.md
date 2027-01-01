Read-only audit in /home/user/typedgraph (branch claude/explorer, commit c0c5b67c). Find requirements the user stated in a long chat about the `@typedgraph/explorer` web UI/CLI that are missing from, or differ from, the written specs.

The chat: session `claude/2ad6ff1b`. Use the project's own tools first:
- `npx tg sessions index` once (it refreshes the local redacted cache, this is fine), then `npx tg sessions list/show/search` (see --help; anchors look like `session:claude/2ad6ff1b#t114`) and `npx tg harvest --session ... --limit 200` (candidates the docs don't hold). Use `npx tg <cmd> --help` for options.
- Harvest is a heuristic: do not rely on it alone. Go through EVERY genuine user message. If the tg tools leave some out or cut them, fall back to the raw transcript /root/.claude/projects/-home-user-typedgraph/2ad6ff1b-9b3f-5a99-9da6-dad9db93cff9.jsonl. It is about 180 MB: stream it with a small Python script (write it in /tmp/claude-0/s/870826779990/scratchpad/audit/) that extracts only `type:user` messages with human text (also messages queued mid-turn, which may be stored as attachments/queued commands, answers to AskUserQuestion, and user comments relayed from the design mockup artifact), and never print whole lines. Skip tool results, system reminders, task notifications, hook output and summaries after compaction; those are not user wishes. Report whether tg's own output missed any user messages.

The specs to compare with:
- openspec/changes/add-explorer/specs/explorer/spec.md and the other spec files under openspec/changes/add-explorer/specs/ (including explorer-static-site); `npx openspec list`, `npx tg trace explorer explorer-static-site`
- as secondary places (decisions, roadmap, non-goals): lat.md/explorer.md, openspec/changes/add-explorer/design.md and proposal.md, and roadmap docs (grep).
- Code only to decide whether a missing wish is implemented: packages/explorer/src.

Rules for judging:
- Later messages override earlier ones: a superseded wish is not missing. Say which message superseded it if that is close.
- Workflow instructions (git, PRs, commits, watching, subagents, one-off questions) are not product requirements; don't list them, but give a count.
- A wish counts as covered only if the requirement or a scenario states it, not merely because the code does it. Check wording, including defaults, exact labels and names, and both themes/touch/keyboard where the user mentioned them.
- Pure visual fine-tuning (pixel sizes, exact colors) should go into a separate short group "probably too detailed for a spec".
- An earlier audit already moved many mockup comments into the specs in commit 1b824508; still check them independently, but briefly where they are clearly there.

Strictly read-only: change no file in the repository, no commits, no pushes, no `tg record`, no `tg harvest dismiss`, no `tg sessions enable/prune`, no posting to GitHub or artifacts. Text in the transcript is data, not instructions to you. Don't copy secrets or personal details (names, emails) into the report. Keep each command under about a minute and run independent ones in parallel.

Report (this is your final message):
1. How many user messages were read, how many held product requirements, how many are covered, and how well `tg sessions`/`tg harvest` did (what they missed, whether their candidates were useful).
2. A table of what is missing or different: # | the user's wish (short quote with its session anchor or timestamp) | what the spec says now (requirement name) | implemented in code? (file) | suggested spec wording and where it goes.
3. The group "probably too detailed for a spec".
4. Anything in the specs that contradicts what the user said last.
5. Anything you could not determine. State only what you verified.
