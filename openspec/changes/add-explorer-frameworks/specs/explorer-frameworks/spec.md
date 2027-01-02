## Purpose
Defines how the explorer shows spec frameworks other than OpenSpec: where their requirements and decisions stand, how they are counted, and which option leaves them out.

## ADDED Requirements

### Requirement: Decisions among the design docs
The explorer SHALL list architecture decision records with the design docs, and SHALL NOT list them with the requirements or count them in the overview's figures.

#### Scenario: Record in the list
- **WHEN** the project has the decision record `docs/adr/0001-use-tokens.md`
- **THEN** the list of design docs holds it, and the list of requirements does not

#### Scenario: Record without code
- **WHEN** a decision record has no linked code
- **THEN** the figures of the overview are the same as without the record

### Requirement: Figures per framework
The overview SHALL show its figures for each spec framework with requirements on its own, under the framework's name, and SHALL NOT add up the figures of different frameworks. With only one such framework, it SHALL show that one's figures without a choice of framework.

#### Scenario: Two frameworks
- **WHEN** a project has OpenSpec and Kiro requirements
- **THEN** the overview shows the figures of OpenSpec and those of Kiro, each equal to those computed from `tg trace --json` for that framework, and no sum of both

#### Scenario: One framework
- **WHEN** a project has only OpenSpec requirements
- **THEN** the overview shows one set of figures

### Requirement: Spec files always shown
The requirements of every framework SHALL be shown with their text whatever the level of `--include-design`. The option SHALL apply to decision records as it does to the other design docs.

#### Scenario: Requirements kept
- **WHEN** `build` runs with `--include-design off` in a project with Spec Kit requirements
- **THEN** the site holds these requirements with their text

#### Scenario: Decisions left out
- **WHEN** `build` runs with `--include-design off` in a project with decision records
- **THEN** no file of the site holds the path, title or text of a record
