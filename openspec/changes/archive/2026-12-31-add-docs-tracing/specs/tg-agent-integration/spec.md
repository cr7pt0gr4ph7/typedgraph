## MODIFIED Requirements

### Requirement: MCP server
The system SHALL serve the tools `tg_locate`, `tg_section`, `tg_refs`, `tg_search`, `tg_expand`, `tg_check`, `tg_cypher` and `tg_edges` over stdio MCP with `tg mcp`. Each SHALL share its implementation with the CLI command of the same name and be marked read-only unless it writes files. The server SHALL report the server name `tg` and the installed CLI version. Tools added by other capabilities, such as `tg_trace`, SHALL follow the same `tg_` naming. Tools that read the session cache (`tg_sessions_search`, `tg_sessions_show` and `tg_harvest`) SHALL be listed only when sessions are enabled.

#### Scenario: Cypher over docs and code
- **WHEN** an agent calls `tg_cypher` with a query over `Section` and `CodeSymbol` nodes
- **THEN** it receives the same `_type`-tagged result contract as the sidecar

#### Scenario: Tool names
- **WHEN** an MCP client lists the tools of `tg mcp`
- **THEN** every tool name starts with `tg_` and the list includes `tg_locate`, `tg_section`, `tg_refs`, `tg_search`, `tg_expand`, `tg_check`, `tg_cypher` and `tg_edges`

#### Scenario: Write tools marked
- **WHEN** an MCP client lists the tools of `tg mcp`
- **THEN** `tg_record`, `tg_link` and `tg_confirm` are marked not read-only and not destructive, and every other tool is marked read-only

#### Scenario: Session tools gated
- **WHEN** an MCP client lists the tools of `tg mcp` in a project without sessions enabled
- **THEN** none of `tg_sessions_search`, `tg_sessions_show` and `tg_harvest` is listed

## ADDED Requirements

### Requirement: Docs tracing for agents
`tg mcp` SHALL serve `tg_confirm`, whose description asks to confirm only after reading the section against the requirement and its code, and `tg_trace` SHALL take `undocumented`. The bundled `tg-trace` skill SHALL say how to link documentation to a requirement and how to bring outdated documentation up to date.

#### Scenario: Confirm through MCP
- **WHEN** an agent calls `tg_confirm` with `apply: true` for a section `tg_drift` reported
- **THEN** the edge is updated and `tg_drift` reports nothing for the section

#### Scenario: Skill covers documentation
- **WHEN** `tg init` installs the skills
- **THEN** `tg-trace` names the `describes` edge, `tg trace --undocumented`, `tg impact --docs` and `tg confirm`
