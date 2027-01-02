import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Kept out of the source text, or `tg` would read the annotations of these files as this repository's own. */
export const TG = '@' + 'tg:';

const AUTH_SPEC = `# auth Specification

## Purpose
Sign-in.

## Requirements

### Requirement: Check token
The system SHALL refuse a token that has expired, as [[auth#Sessions]] explains, and note it in the audit log.

#### Scenario: Valid token
- **WHEN** the token is valid
- **THEN** the caller is let in

#### Scenario: Expired token
- **WHEN** the token has expired
- **THEN** the caller is refused

### Requirement: Log out
The system SHALL end the session.

#### Scenario: Session ended
- **WHEN** the user logs out
- **THEN** the token stops working
`;

const CHANGE_SPEC = `## ADDED Requirements

### Requirement: Remember me
The system SHALL keep a session for 30 days when asked to.

#### Scenario: Box ticked
- **WHEN** the box is ticked
- **THEN** the session lasts 30 days

## MODIFIED Requirements

### Requirement: Check token
The system SHALL refuse a token that has expired or was revoked.

#### Scenario: Valid token
- **WHEN** the token is valid
- **THEN** the caller is let in

#### Scenario: Revoked token
- **WHEN** the token was revoked
- **THEN** the caller is refused
`;

/** A small project with one requirement linked in every way, one without links, and a pending change. */
export const PROJECT: Record<string, string> = {
  'lat.md/lat.md': '# Docs\n\nThe docs of this project.\n\n- [[auth]] — signing in\n',
  'lat.md/auth.md': `---
type: Decision
openspec: [auth]
---
# Auth

How signing in works, with [[auth#Sessions]] in the middle.

## Sessions

A session is a token with an end, kept in [[src/auth.ts#verifyToken]].

- motivated_by:: [[auth#Audit]] {weight: primary}

## Audit

Every refused token goes to the audit log. See [[auth#Sessions]].
`,
  'openspec/specs/auth/spec.md': AUTH_SPEC,
  'openspec/specs/audit/spec.md': '# audit Specification\n\n## Purpose\nLog.\n\n## Requirements\n\n### Requirement: Refusals logged\nThe system SHALL log every refused token.\n\n#### Scenario: Logged\n- **WHEN** a token is refused\n- **THEN** the log has a line\n',
  'openspec/changes/add-x/proposal.md': '# Proposal\n',
  'openspec/changes/add-x/specs/auth/spec.md': CHANGE_SPEC,
  'docs/adr/0001-use-tokens.md': '# 1. Use tokens\n\n## Status\n\nAccepted\n\n## Context\n\nCookies.\n\n## Decision\n\nWe use tokens.\n',
  'src/auth.ts': `const LIMIT = 15;

// ${TG} implements:: [[openspec:auth#Check token]]
// ${TG} implements:: [[openspec:audit#Refusals logged]]
// ${TG} implements:: [[auth#Sessions]]
export function verifyToken(age: number): boolean {
  return age < LIMIT; // <b>minutes</b>
}

export function logOut(): void {}
`,
  'test/auth.test.ts': `// ${TG} verifies:: [[openspec:auth#Check token#Valid token]]
it('lets a valid token in', () => {});
`,
  '.gitignore': '.env\n',
  '.env': 'SECRET=hunter2\n',
};

/** What every other framework that `tg` reads adds to the small project, with links to some of it. */
export const FRAMEWORK_FILES: Record<string, string> = {
  '.specify/.gitkeep': ``,
  'specs/001-auth/spec.md': `# Feature Specification: Auth

## User Scenarios & Testing

### User Story 1 - Sign in (Priority: P1)

A user signs in with a password.

**Why this priority**: Nothing works without it.

**Independent Test**: Sign in.

**Acceptance Scenarios**:

1. **Given** an account, **When** the password is right, **Then** the user is in
2. **Given** an account, **When** the password is wrong, **Then** the user is refused

## Requirements

### Functional Requirements

- **FR-001**: System MUST hash \`passwords\`
- **FR-002**: System MUST lock [NEEDS CLARIFICATION: after how many?]

## Success Criteria

- **SC-001**: Sign-in takes under 2 s
`,
  '.kiro/specs/auth/requirements.md': `# Requirements

## Introduction

Auth.

### Requirement 1: Sign in

**User Story:** As a user, I want to sign in, so that I see my data.

#### Acceptance Criteria

1. WHEN the password is right THEN the system SHALL let the user in
2. IF the password is wrong THEN the system SHALL refuse
`,
  '_bmad/.gitkeep': ``,
  'docs/prd.md': `# PRD

## Requirements

### Functional

- FR1: Users sign in.
- NFR1: Under 2 s.
`,
  'docs/stories/1.2.sign-in.md': `# Story 1.2: Sign in

## Status

Draft

## Story

**As a** user, I want to sign in.

## Acceptance Criteria

1. The right password works.
2. A wrong one does not.
`,
  '.planning/REQUIREMENTS.md': `# Requirements

## v1 Requirements

### Authentication

- [ ] **AUTH-01**: User signs in
- [x] **AUTH-02**: User signs out

## Out of Scope

- [ ] **SSO-01**: Single sign-on
`,
  '.openflow/.gitkeep': ``,
  'docs/current/billing/requirements.md': `# Requirements

| ID | Requirement | Priority |
|---|---|---|
| R1 | Send invoices | P1 |
`,
  'docs/current/billing/spec.md': `---
{"scenarios":[{"id":"SC-001","name":"Pay","given":"a cart","when":"the user pays","then":"an invoice is sent","criticality":"high"}]}
---
# Billing
`,
  'docs/changes/refunds/requirements.md': `# Requirements

| ID | Requirement | Priority |
|---|---|---|
| R1 | Refund a payment | P1 |
`,
  'src/login.ts': `// ${TG} implements:: [[speckit:001-auth#FR-001]]
// ${TG} implements:: [[kiro:auth#Requirement 1]]
// ${TG} implements:: [[adr:0001]]
export function logIn(): void {}
`,
  'test/login.test.ts': `// ${TG} verifies:: [[speckit:001-auth#FR-001]]
// ${TG} verifies:: [[kiro:auth#Requirement 1#1.1]]
it('logs in', () => {});
`,
};

const made: string[] = [];

/** Write a project into a new folder. Files given as null are left out. */
export function makeProject(changes: Record<string, string | null> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'tg-explorer-'));
  made.push(root);
  for (const [path, text] of Object.entries({ ...PROJECT, ...changes })) if (text !== null) write(root, path, text);
  return root;
}

export function write(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

export const removeProjects = (): void => made.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }));

export const portOf = (server: Server): number => (server.address() as AddressInfo).port;

/** Ask a server on this machine, with any headers and method. */
export function ask(port: number, path: string, options: { method?: string; host?: string } = {}): Promise<{ status: number; text: string; headers: Record<string, unknown> }> {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method: options.method ?? 'GET', headers: options.host ? { host: options.host } : {}, agent: false }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (d: string) => (text += d)).on('end', () => done({ status: res.statusCode!, text, headers: res.headers }));
    });
    req.on('error', fail).end();
  });
}
