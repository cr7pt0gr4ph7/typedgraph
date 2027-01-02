# Design

## Context

`tg` has a reader for each framework. All of them give the same form: groups, requirements with a name, text, labels and further fields, and their scenarios. The explorer turns this into pages, and it is there that OpenSpec is written into the code: words such as "capability", the `## Purpose` section, the form of the steps, and what counts as a gap.

## Decisions

### The readers of tg, and no files that describe frameworks

The explorer takes what `tg`'s readers return and shows it by code. It reads no spec file in its own way, so that `tg trace`, `tg check` and the explorer agree on what a requirement is and when it counts as tested.

Alternative, postponed: a YAML file for each framework that names the words, icons, fields and forms its pages use. An example, its reasons and what is needed to go on with it are on the branch `claude/context/explorer-framework-files`. What differs between frameworks should therefore stay in one place in the code, where such files could replace it later.

## Risks

- The readers keep the text of a list item without its Markdown. Where code marks matter, the explorer has to use the source line.
