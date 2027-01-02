# Feature Specification: Auth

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

- **FR-001**: System MUST hash `passwords`
- **FR-002**: System MUST lock [NEEDS CLARIFICATION: after how many?]

## Success Criteria

- **SC-001**: Sign-in takes under 2 s
