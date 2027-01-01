# Audit: explorer wishes in the chat vs. the specs (commit c0c5b67c, read-only, nothing changed)

Most wishes are covered. I found 9 points missing from or different from the spec text, and one contradiction in a proposal. All 9 behaviours are already in the code; only the written specs need work.

## 1. Counts and how the tools did

**Messages** (the covered/partial split is my own judgement, so treat it as approximate):

| | Count |
|---|---|
| Distinct user messages read | 133: 32 typed in chat, 100 relayed mockup comments, 1 set of AskUserQuestion answers |
| Workflow or questions (git, PRs, watching, subagents, "implement the latest round") | 13 |
| About the mockup only | 6 |
| Withdrawn or replaced by a later message | 17 |
| Purely visual fine-tuning | 23 |
| Behaviour or content wishes still valid | about 74 |
| of these, covered by a requirement or scenario | about 56 |
| of these, missing or different in the spec (section 2) | about 14, merged into 9 rows |
| of these, held only in design, docs or roadmap | 4, see end of section 2 |

I also compared the artifact comment threads that could be parsed in the transcript. They held no extra user wish, only two spelling-corrected versions of comments already read.

**`tg sessions`: missed 70 of the 133.**
- It has 62 user prompts, in full and uncut, plus 3 interrupts. It missed the 69 messages sent while the agent was working, and the AskUserQuestion answer is not a user turn.
- 58 of the 69 queued messages are in no user turn at all. The other 11 appear only inside compaction summaries.
- **Cause:** `packages/core/src/sessions/claude.ts` (lines 7-11) ignores the record types `attachment` and `queue-operation`. They are deliberately not counted as skipped, so `tg sessions status` gives no hint of the loss.
- I read the missing messages from the raw transcript.
- `sessions search` mostly returned tool output and summaries for my two test queries.

**`tg harvest`: not useful here.** It gave 3 candidates from 62 episodes.
- Two are only the relay text "[Artifact comment sent to Claude]…", without the comment itself.
- One is real (`.tg/dist/explorer` as default, `#t452`) and already in the spec.

**`tg trace`** for both specs reports 43 of 43 requirements implemented, verified and documented. It cannot see missing wishes.

## 2. Missing or different

Anchors `#tN` mean `session:claude/2ad6ff1b#tN`. Messages `tg` lacks have a UTC timestamp. Unless noted, the spec is `openspec/changes/add-explorer/specs/explorer/spec.md`, and code paths are below `packages/explorer/src/`.

| # | User's wish | Spec now | In code? | Suggested wording and place |
|---|---|---|---|---|
| 1 | "The default page title should be 'Typed Graph Explorer' instead of 'Explorer'" (`#t539`) | **Missing**, also in lat.md. Only a server test holds it | Yes: `page.ts:19`, `web/App.svelte:45` | *Addressable pages*: "The browser title SHALL name the shown page and the project, and SHALL be 'Typed Graph Explorer' until a page is known." |
| 2 | "When focused, the shortcut symbol should be hidden, resp. replaced with an `x`" (`#t2673`) | **Different**. *Explorer search*: "The empty field SHALL show the key that leads to it", so also when focused | Yes: `web/app.css:102` hides it on focus | "The empty field SHALL show the key that leads to it until the field has the focus, …" |
| 3 | "**If no filter is currently set** and the user is currently hovering … show 'Click to set filter'" (01-01 18:34:09) | **Different**. *Requirements behind a figure* shows the hint on every hover | Yes: `web/Overview.svelte` (`idle: pinned \|\| !hovered`) | "…, with the hint 'Click to set filter' while none is set" |
| 4 | "Do not add an icon here" (capability name on the phone page, 01-01 18:39:30) | **Different**. *Icons by kind* asks for an icon "wherever it lists or titles one" | Yes: `web/app.css:461` hides it on phones. The left list also has no capability icon (`web/RequirementList.svelte`) | *Icons by kind*: "…, except for the capabilities in the list of requirements and above the title on a phone" |
| 5 | `circle-dashed` icon "to represent a rejected option" (`#t1313`); "Tests and rejected options" was also chosen in the answers of 01-01, asked 18:09 | **Missing**. *Icons by kind* and *Typed parts of a section* name no icon for an option's outcome | Yes: `markdown.ts:25` | *Typed parts of a section*: "A chosen and a rejected option SHALL each have an icon beside the word." |
| 6 | "Add a small 'speaking bubble' triangle … that points at the link" (`#t1412`); also for the right pane and left list (01-01 19:24:08, 19:29:31) | **Partly**. *Tooltips* says "points at it"; *Link previews* only says "beside it" | Yes: `web/LinkPop.svelte`, `.tipend` in `web/app.css` | *Link previews*: "The preview SHALL point at its link, SHALL NOT cover it, …" |
| 7 | "When hovering over this card, a hash icon should appear after the id. Clicking it should add the fragment … to the browser URL. Make it a link." (01-01 19:28:44) | **Partly**. *Typed parts*: "an element with an `id` SHALL offer a link to itself"; not when it shows, nor the address | Yes: `markdown.ts:112`, `web/app.css:265-267` (hover, keyboard, always on touch) | "… SHALL offer a link to itself after its `id`, shown while the pointer is on the element or the keyboard on the link, always on touch. Choosing it SHALL put the element's address in the browser." |
| 8 | Hits show "the kind (e.g. `test`, `method`, `function`) instead of `symbol`" (`#t2635`); "should be 'decision', not 'section'" (`#t2787`) | **Partly**. Only indirectly through *Icons by kind*; neither search requirement says it | Yes: `search.ts:9` (`kindWord`) | *Explorer search*: "Each hit SHALL name its own kind, such as function, test or decision, and not only symbol or section." |
| 9 | Fixed tooltip text: "7 of 11 requirements are complete (i.e. code is linked, and every scenario has a test)" (01-01 16:29:20) | **Partly**. Scenario *Meaning of a count* gives the meaning, not the words | Yes, word for word: `web/RequirementList.svelte` | Put the sentence into the THEN of *Meaning of a count* |

**Smaller wording gaps, optional:**
- **Linked words:** the user's examples include the command `tg trace` (12-31 16:43:17). The spec excludes code blocks but does not say that words in inline code are linked. `words.ts` links them.
- **Live files:** "(animated) icons" (01-01 18:07:09). The spec says only "an icon". The code turns it, except with reduced motion.

**Held only outside the specs, which looks right to me:**
- User documentation beside a requirement (12-31 16:46:17), and the VS Code dev container (`#t98`): `lat.md/roadmap.md:213-214` and `proposal.md`. Neither is built; the user called both later work.
- `npm run explorer` (`#t469`): `lat.md/explorer.md`, built.
- Svelte instead of Preact (01-01 16:21:35): `design.md` decision 5 and `lat.md/explorer.md`, built.

## 3. Probably too detailed for a spec

- **Exact icons:** split, lightbulb, filled diagonal plug, `code`, `mouse-pointer`, `eye`, filled circle with a white x.
- **Overview bar:** outline color, round corners, how far other parts fade, common baseline grid for both tables.
- **Requirement page:** filter chips directly after the heading, colors of "Tested"/"Untested", look of the green status text.
- **Inline code:** color, bolder font, gray background.
- **Alignment:** icon spacing, text indents, space before an option's ID, popover 1-2 px lower, centered icon, gray icon like its text.
- **Positions:** chevron at the right, copy icon at the right of a code block.

## 4. Specs that contradict the user's last word

- **Static version:** `openspec/changes/add-explorer/proposal.md` still lists "a hosted or static version" as out of scope, and its usage line has no `dev`/`build`/`preview`. The user asked for the static build (12-31 18:39:32) and then to "include the static build feature in the first PR instead" (01-01 16:21:35). `add-explorer-build` specifies it. Suggested: drop "static" there and point to `add-explorer-build`.
- **Rows 2, 3 and 4** above: taken literally, the spec asks for something other than the user's last word and the code.

**For the user to know, not clear contradictions:**
- **Scrollbars "should appear as overlays"** (`#t3465`): the spec says they lie in the free space at the pane's edge. The agent told the user that this is not a true overlay (`#t3488`); the user has not answered that point.
- **`scroll-behavior: smooth`** (`#t3497`): the spec adds exceptions the user did not ask for (reduced motion, opening another page, going back).

## 5. Not determined

- I did not run the explorer or its tests. "In code" means I read the code.
- I did not view the scrollbar screenshot or the live mockup, so "should match the mockup" (`#t3069`) is unchecked.
- Some later comment reads in the transcript could not be parsed. Comments the user never sent to Claude and that appear only there would be missing.

