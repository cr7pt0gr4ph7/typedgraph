# Proposal

## Why

The CLI reads `.rst` pages as notes, but the VS Code extension does not, so a Sphinx project has no backlinks and no graph in the editor its authors use.

## What Changes

- The extension indexes `.rst` files under its roots with the properties, links and edges the CLI reads.
- A new setting, `typegraph.rst`, on by default, leaves them out, as `typegraph.asciidoc` does for AsciiDoc.
- Links between pages stay right while files, labels and `conf.py` change.
- Inverse edges are not written into `.rst` files, and a type's template cannot be one.

## Capabilities

### New Capabilities

### Modified Capabilities
- `vscode-extension`: indexes reStructuredText notes.
- `node-vault-loader`: lists `.rst` files when the caller asks for them and reads their properties.

## Impact

`packages/vscode`, `packages/node-vault` and, for links that an `.rst` note of the same name makes ambiguous, the inverse-edge plan in `packages/core`. The Obsidian plugin and the sidecar read the same files as before.

Binds: [[vscode#Workspace index]], [[rst#Links between pages]].
