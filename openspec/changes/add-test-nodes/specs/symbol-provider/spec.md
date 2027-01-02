## MODIFIED Requirements

### Requirement: Symbol discovery
The system SHALL return, for a source file, its declared symbols with kind, name path and line range for TypeScript, JavaScript, Python, Go, Rust and C. Classes in a Python class and items in a Rust module SHALL be found at any depth, each named by its full path.

#### Scenario: Class method
- **WHEN** a TypeScript file declares `class App { listen() {} }`
- **THEN** symbols `App` and `App#listen` are returned with their line ranges

#### Scenario: Nested template string
- **WHEN** a TypeScript line holds a template string whose interpolation contains a quote regex and another template string with an escaped backslash, and `function g()` is declared below it
- **THEN** symbol `g` is returned

#### Scenario: Python function
- **WHEN** a Python file defines `def parse_args():` at top level
- **THEN** symbol `parse_args` of kind function is returned

#### Scenario: Node ES-module sources
- **WHEN** a file has the extension `.mts`
- **THEN** it is treated as TypeScript

#### Scenario: Nested declarations
- **WHEN** a Rust file has `mod a { mod b { fn c() {} } }` and a Python file `class A` with `class B` with `def m(self)`
- **THEN** symbols `a#b#c` and `A#B#m` are returned
