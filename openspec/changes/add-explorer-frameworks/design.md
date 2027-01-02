# Design

## Context

`tg` has a reader for each framework. All of them give the same form: groups, requirements with a name, text, labels and further fields, and their scenarios. The explorer turns this into pages, and it is there that OpenSpec is written into the code: words such as "capability", icons, the `## Purpose` section, the form of the steps, and what counts as a gap.

## Decisions

### A file describes how a framework is shown (draft)

Each framework gets a YAML file that names the words, icons, fields and forms its pages use. [examples/openspec.yaml](examples/openspec.yaml) describes what the explorer does for OpenSpec today.

The file says how things are shown, and nothing else:

- **Reading stays in `tg`.** The file has no paths and no patterns for ids. `tg trace`, `tg check` and the explorer would otherwise disagree on what a requirement is.
- **Counting stays in `tg`.** `needs` chooses which links matter. When a requirement counts as tested is the same as in `tg trace`.
- **Sentences stay in the explorer.** The file gives only nouns, as in "3 of 5 **requirements** have code". Whole sentences would have to be repeated in every file.

`show` decides on more than the place: what is shown with the design docs is also left out with them by `--include-design`.

Alternatives: code for each framework spreads the same few choices over a dozen files. A file that also describes how to read a framework would need a language for patterns, and the readers in `tg` exist already.

### Open

- Whether a project can add or change such files, or whether they only come with the package.
- Which further keys the other frameworks need. Expected: `label`, to tell kinds of items apart; several fields for `title`; and `facts`, such as a priority or a date.

## Risks

- A file with a typing error could hide requirements. The files are checked against a JSON schema, and an unknown key or icon is an error.
