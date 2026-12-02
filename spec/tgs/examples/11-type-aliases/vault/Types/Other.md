---
tgs: "0.8"
schemas:
  Constraint:
    description: A rule nobody here chose.
  ADR:
    description: Clashes with the alias of Decision, which sorts first; not used.
  Option:
    aliases: [Choice, Pick]
  Proposal:
    description: A decision not yet taken; `is` names Decision by its alias.
    is: ADR
edgeTypes:
  constrains: {from: Constraint, to: ADR}
---
