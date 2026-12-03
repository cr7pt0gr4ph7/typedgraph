#!/usr/bin/env bash
# Creates the fixtures for render.mjs: a docs project, a vault and an OKF bundle, each with findings.
# Usage: make-fixtures.sh <path to typedgraph checkout> <fixtures dir>
set -euo pipefail
REPO=$(cd "$1" && pwd)
TG="node $REPO/packages/cli/dist/tg.mjs"
rm -rf "$2" && mkdir -p "$2"
# Absolute, because the steps below change directory into each fixture.
F=$(cd "$2" && pwd)

# 1. Docs project: broken links, a missing index entry and typed edges the ontology rejects.
mkdir -p "$F/project" && cd "$F/project" && git init -q && $TG init --agent claude >/dev/null 2>&1
cat > lat.md/decisions.md <<'EOF'
---
type: Decision
---
# Decisions

Choices we made, with their reasons.

## Short-lived tokens

Access tokens expire after 15 minutes; see [[constraints#Session limit]] and [[auth#Refresh]].

- motivatedBy:: [[decisions#Stateless gateway]]
- supersedes:: [[decisions#Stateless gateway]] {reason: "audit", ticket: "PLAT-481"}

## Stateless gateway

The gateway keeps no session state.
EOF
cat > lat.md/concepts.md <<'EOF'
---
type: Concept
---
# Concepts

Terms used across the project.

## Session

A logged-in period of a user.

- supersedes:: [[decisions#Short-lived tokens]]
EOF
printf '# Project\n\nIndex.\n\n- [[code-ontology]] — ontology guide\n- [[decisions]] — decisions\n' > lat.md/lat.md

# 2. Vault for tg validate: one declaration error and three warnings.
mkdir -p "$F/vault/Types" && cd "$F/vault"
printf -- '---\nschema:\n  properties: {email: {required: true}, level: {values: [junior, senior]}}\n  edges: {knows: Person}\n---\n' > Types/Person.md
printf -- '---\nschema:\n  edges: 5\n---\n' > Types/Thing.md
printf -- '---\ntype: Person\nemail: alice@example.org\nlevel: principal\n---\n\nknows:: [[Bob]]\nowns:: [[Car]]\n' > Alice.md
printf -- '---\ntype: Person\n---\n' > Bob.md

# 3. OKF bundle for tg okf check: one conformance error and two warnings.
mkdir -p "$F/okf/tables" && cd "$F/okf"
printf -- '---\nokf_version: "0.2"\n---\n# Bundle\n\n* [Orders](tables/orders.md) - Orders.\n' > index.md
printf -- '---\ntype: BigQuery Table\n---\n# Orders\n\nJoined with [customers](/tables/customers.md).\n' > tables/orders.md
printf '# No frontmatter\n' > tables/notes.md

echo "fixtures in $F"
