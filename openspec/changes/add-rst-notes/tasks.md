# Tasks

## 1. Read reStructuredText

- [ ] 1.1 Settle the open questions in design.md with the user
- [ ] 1.2 Convert reStructuredText to Markdown with its lines kept, with unit tests and a comparison of headings against docutils by hand
- [ ] 1.3 Read properties, and read `.. @tg:` in the annotation scan without counting an edge twice

## 2. Notes in the CLI

- [ ] 2.1 Add `.rst` to the table of note extensions and match `.rst` files in `notes`, in checks, roles, impact and review
- [ ] 2.2 Resolve `:doc:`, `:ref:`, `toctree` and links without an extension
- [ ] 2.3 Report a missing target of an edge line and a wiki link that ends in `_`

## 3. Documentation

- [ ] 3.1 Record the decisions in `lat.md/rst.md` and the test specs in `lat.md/tests/rst-notes.md`; update help, the config schema, the site, the README and the changelog
- [ ] 3.2 Run `tg check`, `lat check`, `tg ontology check` and `tg trace tg-cli`
