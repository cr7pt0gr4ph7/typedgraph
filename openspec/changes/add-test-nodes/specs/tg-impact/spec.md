## MODIFIED Requirements

### Requirement: Changed symbols from a diff
With `--since <ref>` the system SHALL diff the merge base of `<ref>` and `HEAD` against the working tree, and with `--staged` the index against `HEAD`, reading declarations, annotations and docs as they are in the index. It SHALL map each changed hunk to the innermost declaration containing a changed line, follow a renamed file to its new path and report a declaration the change removed as removed. A changed suite SHALL count with the annotations of the tests in it. When the project is a subfolder of the git repository, paths SHALL be read relative to the project and changes outside it SHALL be left out.

#### Scenario: Hunk inside a method
- **WHEN** the diff changes a line inside `Session#refresh`
- **THEN** `Session#refresh` is reported as changed, not the whole file

#### Scenario: Hunk at file level
- **WHEN** the diff changes only an import line
- **THEN** the file is reported as changed and its file-level annotations are used

#### Scenario: Removed declaration
- **WHEN** the diff deletes the function `legacyRefresh`
- **THEN** `legacyRefresh` is reported as removed with the annotations it carried at the merge base

#### Scenario: Branch diff
- **WHEN** a branch was cut from `main`, `main` has since gained a commit changing `src/billing.ts`, and the branch changed only `src/auth/token.ts`
- **THEN** `tg impact --since main` reports `src/auth/token.ts` and not `src/billing.ts`

#### Scenario: Unstaged edits beside staged ones
- **WHEN** a change of `refresh` is staged and its `implements` line is then deleted without staging
- **THEN** `tg impact --staged` reports `refresh` with its requirement and no lost coverage

#### Scenario: Project in a subfolder
- **WHEN** the project is the folder `pkg` of a git repository and the working tree changes a line of `pkg/src/auth/token.ts` and of `other/a.ts`
- **THEN** `tg impact --since main` reports the changed declaration of `src/auth/token.ts`, no lost coverage and nothing about `other/a.ts`

#### Scenario: Hunk in a test file
- **WHEN** the diff changes a line inside one test of a suite with two, and in another file the `beforeEach` of a suite
- **THEN** the first test alone is reported with what it verifies, and the other suite with what all its tests verify
