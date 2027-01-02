# auth Specification

## Purpose
Sign-in.

## Requirements

### Requirement: Check token
The system SHALL refuse an expired token.

#### Scenario: Valid token
- **WHEN** the token is valid
- **THEN** the caller is let in
