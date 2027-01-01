**Reviews:** I re-read `Panes.svelte` against the Scrollbars requirement and its design decision. Both still hold, so I recorded and pushed both reviews. Both warnings are gone and CI is green. 25 similar warnings from earlier changes remain on this branch; I left them, because each needs its own re-read.

**Mockup comment:** I added the spec overview page and its sidebar entry, and my reply is in the thread.

**Chat compared with the specs:** the subagent read 133 of your messages, and about 74 hold a wish that still applies. Nine points are missing from the explorer spec or differ from it. All nine are already built, so only the spec text would change:

| # | Your wish | Spec today | Suggested change |
|---|---|---|---|
| 1 | Default page title "Typed Graph Explorer" | Missing | Add it to "Addressable pages" |
| 2 | Hide the `/` key in the search field when it has the focus | Shows the key whenever the field is empty | "… until the field has the focus" |
| 3 | "Click to set filter" only while no filter is set | Shows it every time | "… while none is set" |
| 4 | No icon at the capability name on the phone page | Asks for an icon everywhere | Exempt that place and the list of requirements |
| 5 | An icon for rejected options | Missing | Chosen and rejected options each get an icon beside the word |
| 6 | Previews have a tip that points at the link | Only "beside it" | "The preview SHALL point at its link" |
| 7 | The `#` link appears on hover and changes the address | Only says there is a link | Say when it shows and what it does |
| 8 | Search hits say "function" or "decision", not "symbol" or "section" | Only implied | Each hit names its own kind |
| 9 | Your exact tooltip text for "7 of 11" | Only its meaning | Put your sentence into the scenario |

- **Outdated proposal:** it still lists a static version as out of scope, although you asked for one and it is built.
- **Left out on purpose:** exact icons, colors and spacing seem too detailed for a spec.

**How useful `tg` was:**
- **`tg sessions`:** it missed 70 of the 133 messages, mostly those you sent while I was working. It skips those records without saying so, so the subagent read the raw transcript instead. That is worth fixing separately.
- **`tg harvest`:** it found one real decision, which was already in the spec.

Should I put all 9 points into the spec and correct the proposal?
