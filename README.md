# Dataset: what `tg sessions` and `tg harvest` miss in a long chat

One real Claude Code session (2026-12-31 to 2027-01-01, work on `@typedgraph/explorer`) with a list of every message the person sent, what `tg` 0.47.0 made of it, and an audit that compared the chat with the specs. It is meant for improving `tg sessions` and `tg harvest`. This branch has no common history with `main` and is not meant to be merged.

## Findings

- **`tg sessions` has 66 of the 138 messages.** All 66 that arrived while the agent was idle are there. All 71 that were sent while it was working are missing, and so is the one set of answers to `AskUserQuestion`.
- **Cause:** `IGNORED_TYPES` in `packages/core/src/sessions/claude.ts` holds `attachment` and `queue-operation`. A message sent during a turn is stored only in these, as an `attachment` of type `queued_command` and as `queue-operation` records.
- **Nothing says so:** ignored records are not counted as skipped, so `tg sessions status` prints "skipped records: none".
- **`tg harvest` gives 3 candidates from 63 episodes.** One is a real decision (`.tg/dist/explorer` as the default). The other two quote only the opening of a relayed comment ("[Artifact comment sent to Claude] Artifact: ..."), not the comment.
- **9 wishes were missing from the spec or worded differently**, although all were built (`labels/wishes.json`). `tg trace` showed no gap, as it can only see what a spec says.

## Ideas, not tried

- Read `attachment` records of type `queued_command` as prompts when a person sent them (`humanTurn: true`, or `origin.kind` is `human`). The same type also carries task notifications and agent messages.
- `queue-operation` repeats the same text on `enqueue` and `remove`, so reading both needs a way to drop repeats. "Revert this" was sent twice in earnest, so equal text alone does not make a repeat.
- Read the result of `AskUserQuestion` as a message of the person.
- Count ignored record types that hold a person's text, so that `tg sessions status` shows such a loss.
- In a relayed comment, take the quoted lines between `BEGIN ARTIFACT COMMENT` and `END ARTIFACT COMMENT` as the message, and the rest as context.

## Files

| Path | What it holds |
|---|---|
| `transcripts/2ad6ff1b-....jsonl` | The session up to the request for this dataset, in Claude Code's record format, cleaned |
| `transcripts/audit-subagent.jsonl` | The subagent that compared the chat with the specs, cleaned, with its tool output |
| `labels/messages.jsonl` | The 138 messages: id, time, kind (typed, comment, answer, interrupt), how it was delivered, text, and the transcript lines that hold it |
| `labels/wishes.json` | The 9 wishes, what the spec said at commit `c0c5b67c`, and the messages they come from |
| `tg-output/` | What `tg` 0.47.0 gives for the cleaned transcript: coverage, status, the person's turns, harvest candidates |
| `report/` | The task for the subagent, its report, and the report given to the person |
| `scripts/` | `sanitize.py`, `label.py` and `measure.py`; `audit/` has the scripts the subagent wrote, which need the raw transcript |

## Measure a change

```bash
python3 scripts/measure.py /tmp/out -- node /path/to/typedgraph/packages/cli/dist/tg.mjs
```

It runs `tg` in a temporary project, writes the same files as `tg-output/` and ends with 1 while a message is missing.

## What was removed

This repository is public, so the transcript is not the raw one. `scripts/sanitize.py` keeps only records of the conversation:

- **Left out with a note of their kind or length:** tool output (except answers to questions and refusals), images, summaries after compaction, and text from the harness such as its instructions.
- **Left out entirely:** the agent's thinking, and bookkeeping records.
- **Replaced:** names, email addresses, account, session and artifact ids, and model names.

Order, times, record ids and `tg` turn numbers are those of the original. Without tool output, `tg` cannot tell which edits were kept, so its `before` and `after` hashes are missing.

## Corrections and limits

- Both reports say that `tg sessions` missed 70 of 133 messages. It is 71: 70 sent during a turn, and the answers. The numbers here are higher still because they include 3 interrupts and 2 messages sent after the audit.
- The reports name *Typed parts of a section* for the link of an element (wish 7). Commit `8c174b1a` put it into a requirement of its own, *Links to elements*, which `labels/wishes.json` names.
- The subagent's split into covered, withdrawn and visual wishes was a judgement made once. It kept no list per message, so there are no labels for it.
