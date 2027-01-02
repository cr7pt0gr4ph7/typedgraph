## ADDED Requirements

### Requirement: reStructuredText notes
The extension SHALL index `.rst` files under its roots as notes, with the properties, links and edges the CLI reads from them, unless `typegraph.rst` is off. It SHALL follow `:doc:`, `:ref:` and `toctree` links when a note, a label or a `conf.py` is added, moved or removed. It SHALL NOT write into an `.rst` file.

#### Scenario: Page in the graph
- **WHEN** `docs/cache.rst` has `:type: Decision` before its title and the line ``- motivated_by:: :ref:`limit` ``, and `docs/ops/limits.rst` defines the label `limit`
- **THEN** the graph has a `Decision` node for the first page, and the Backlinks view of the second lists it under `motivated_by`

#### Scenario: Label moves to another page
- **WHEN** the label `limit` is moved from one page to another and both are saved
- **THEN** links to it end at the other page without a reload

#### Scenario: Setting off
- **WHEN** `typegraph.rst` is `false`
- **THEN** no `.rst` file is in the graph

#### Scenario: Inverse edges
- **WHEN** `worksAt` has an inverse edge type, a Markdown note has `worksAt:: [[Site]]`, `Site.rst` exists, and missing inverse edges are written
- **THEN** `Site.rst` is unchanged and the summary counts it as skipped
