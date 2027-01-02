import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseAsciidoc, parseMarkdown, readSchemaNote, scanAnnotations, readSectionProps, schemaSetFromNotes, tgComments } from '@typedgraph/core';
import { expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';

const TYPES = `---
schemas:
  Section:
    properties:
      audience: {values: [admins, all]}
  Decision:
    properties:
      owner: text
  Requirement:
    properties:
      risk: {values: [low, high]}
  Guide: {}
edgeTypes:
  motivated_by: {}
---
# Types
`;

const BASE: Record<string, string> = {
  'lat.md/lat.md': '# Project\n\nDocs.\n\n- [[decisions]] — decisions\n',
  'lat.md/decisions.md': '---\ntype: Decision\n---\n# Decisions\n\nIndex.\n\n## Staying signed in\n<!-- @tg: {audience: admins, owner: docs-team} -->\nSessions stay open. See [[decisions#Plain]].\n\n## Plain\n\nNothing.\n',
  'Types/types.md': TYPES,
};
/** Files by which tg sees that a project uses Spec Kit, BMAD and OpenFlow. */
const INSTALLED = { '.specify/memory/constitution.md': '', '_bmad/config.yaml': '', 'openflow.json': '{}' };
const NOTES = {
  '.tg/config.json': '{"notes": ["docs"]}',
  'docs/guide.md': '---\ntype: Guide\n---\n# Guide\n\nStart here.\n\n## Admin area\n<!-- @tg: {audience: admins} -->\n\nFor admins.\n\n## Rest\n\nFor all.\n',
  'docs/other.md': '---\ntype: Guide\n---\n# Other\n\nSee [[guide#Admin area]].\n',
};
const SPEC = '# auth Specification\n\n## Purpose\n\nSigns people in and keeps them signed in for a while.\n\n## Requirements\n\n### Requirement: Session limit\n<!-- @tg: {risk: high} -->\nThe system SHALL end sessions.\n\n#### Scenario: Old session\n<!-- @tg: {audience: all} -->\n- **WHEN** a session is old\n- **THEN** it ends\n';

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-section-props-'));
  for (const [rel, text] of Object.entries({ ...BASE, ...files })) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

async function tg(cwd: string, ...args: string[]) {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}

const rows = async (dir: string, query: string) => (JSON.parse((await tg(dir, 'cypher', '--json', query)).out) as { rows: unknown[][] }).rows;
const decisions = (body: string) => ({ 'lat.md/decisions.md': `---\ntype: Decision\n---\n# Decisions\n\nIndex.\n\n${body}` });

// @tg: verifies:: [[openspec:section-properties#Property comment#Paragraph right after the comment]] {level: integration}
// @lat: [[tests/property-comments#Paragraph right after the comment]]
it('reads the paragraph on the line after the comment', async () => {
  const dir = project({});
  expect(await rows(dir, "MATCH (s {title: 'Staying signed in'}) RETURN s.summary, s.audience")).toEqual([['Sessions stay open. See [[decisions#Plain]].', 'admins']]);
  expect((await tg(dir, 'check')).code).toBe(0);
  const broken = await tg(project(decisions('## A\n<!-- @tg: {owner: x} -->\nSee [[decisions#Nope]].\n')), 'check');
  expect(broken.code).toBe(1);
  expect(broken.out + broken.err).toContain('lat.md/decisions.md:10');
});

// @tg: verifies:: [[openspec:section-properties#Property comment#Several lines and comments]]
// @lat: [[tests/property-comments#Several lines and comments]]
it('adds up several comments, over several lines and below a setext heading', () => {
  const text = 'Title\nmore\n===\n\n<!-- @tg: {\n  a: 1,\n\n  b: [x, y]} -->\n<!-- note -->\n<!-- @tg: {a: 2} -->\nText.\n';
  const r = readSectionProps(text);
  expect(r.issues).toEqual([]);
  expect(r.blocks).toEqual([{ line: 5, sections: [3], items: [], values: { a: 1, b: ['x', 'y'] } }, { line: 10, sections: [3], items: [], values: { a: 2 } }]);
  expect(parseMarkdown('lat.md/a.md', text).flat[0]!.props).toMatchObject({ heading: 1, values: { a: 2, b: ['x', 'y'] }, lines: { a: 10, b: 5 } });
  expect(r.text.split('\n')).toHaveLength(text.split('\n').length);
  expect(r.text).toContain('<!-- note -->\n\nText.');
});

// @tg: verifies:: [[openspec:section-properties#Property comment#Other comments]]
// @lat: [[tests/property-comments#Other comments]]
it('leaves other comments alone', () => {
  const text = '# A\n\n```md\n## B\n<!-- @tg: {a: 1} -->\n```\n\n<!-- tg:evidence\nx\n-->\n\n## C\n<!-- @tg: documents:: [[A]] -->\n<!--\n<!-- @tg: {b: 1}\n-->\n';
  const r = readSectionProps(text);
  expect(r.text).toBe(text);
  expect(r.blocks).toEqual([]);
  expect(r.issues).toEqual([]);
  expect(tgComments(text)).toMatchObject([{ line: 13, heading: 12, body: 'documents:: [[A]] ' }]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of docs sections#Query by section property]] {level: integration}
// @lat: [[tests/property-comments#Query by section property]]
it('finds a docs section by its property', async () => {
  expect(await rows(project({}), "MATCH (s:Section {audience: 'admins'}) RETURN s.title")).toEqual([['Staying signed in']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of docs sections#Edge line added below the comment]] {level: integration}
// @lat: [[tests/property-comments#Edge line added below the comment]]
it('links below the comment', async () => {
  const dir = project(decisions('## A\n<!-- @tg: {owner: x} -->\n\n## Plain\n\nNothing.\n'));
  expect((await tg(dir, 'link', 'decisions#A', 'motivated_by', 'decisions#Plain', '--write')).code).toBe(0);
  const text = readFileSync(join(dir, 'lat.md/decisions.md'), 'utf8');
  expect(text).toContain('## A\n<!-- @tg: {owner: x} -->\n\n- motivated_by:: [[decisions#Plain]]\n');
  expect(await rows(dir, "MATCH (s {owner: 'x'})-[:motivated_by]->(t) RETURN t.title")).toEqual([['Plain']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements and scenarios#Requirement with a property]] {level: integration}
// @lat: [[tests/property-comments#Requirement with a property]]
it('gives a requirement properties and keeps them out of its text', async () => {
  const dir = project({ 'openspec/specs/auth/spec.md': SPEC });
  expect(await rows(dir, "MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text")).toEqual([['Session limit', 'The system SHALL end sessions.']]);
  expect((await tg(dir, 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements and scenarios#Scenario and decision record]] {level: integration}
// @lat: [[tests/property-comments#Scenario and decision record]]
it('gives scenarios and decision records properties', async () => {
  const dir = project({ 'openspec/specs/auth/spec.md': SPEC, 'docs/adr/0001-use-x.md': '# 1. Use X\n<!-- @tg: {owner: core} -->\n\n## Status\n\nAccepted\n' });
  expect(await rows(dir, "MATCH (s:Scenario {audience: 'all'}) RETURN s.name")).toEqual([['Old session']]);
  expect(await rows(dir, "MATCH (d:Decision {owner: 'core'}) RETURN d.title")).toEqual([['Use X']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of note sections#Section of a note]] {level: integration}
// @lat: [[tests/property-comments#Section of a note]]
it('makes a note section with properties a node of its note', async () => {
  const dir = project(NOTES);
  expect(await rows(dir, "MATCH (g:Guide)-[:contains]->(s:Section {audience: 'admins'}) RETURN g.path, s.title, s.summary, s.file, s.startLine")).toEqual([['docs/guide.md', 'Admin area', 'For admins.', 'docs/guide.md', 8]]);
  expect((await tg(dir, 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties of note sections#Whole notes unchanged]] {level: integration}
// @lat: [[tests/property-comments#Whole notes unchanged]]
it('keeps queries on whole notes and links to their sections', async () => {
  const plain = project({ ...NOTES, 'docs/guide.md': NOTES['docs/guide.md'].replace('<!-- @tg: {audience: admins} -->\n', '') });
  const dir = project(NOTES);
  for (const q of ['MATCH (g:Guide) RETURN g ORDER BY g.path', "MATCH (g:Guide)-[r]->(x:Guide) RETURN g.path, type(r), x.path"]) expect(await rows(dir, q)).toEqual(await rows(plain, q));
  expect(await rows(dir, "MATCH (:Guide {path: 'docs/other.md'})-->(x) RETURN x.path")).toEqual([['docs/guide.md']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of note sections#Role that selects a note section]] {level: integration}
// @lat: [[tests/property-comments#Role that selects a note section]]
it('shows a role the selected section and not its note', async () => {
  const roles = {
    admin: { purpose: 'p', select: ["MATCH (s:Section {audience: 'admins'}) WHERE s.file STARTS WITH 'docs/' RETURN s"] },
    guide: { purpose: 'p', select: ['MATCH (g:Guide) RETURN g'] },
    rest: { purpose: 'p', select: ['MATCH (g:Guide) RETURN g'], exclude: { types: ['Section'] } },
  };
  const dir = project({ ...NOTES, '.tg/config.json': JSON.stringify({ notes: ['docs'], roles }) });
  const admin = (await tg(dir, 'role', 'show', 'admin', '--content')).out;
  expect(admin).toContain('For admins.');
  expect(admin).not.toMatch(/Start here|For all/);
  const guide = (await tg(dir, 'role', 'show', 'guide', '--content')).out;
  expect(guide.match(/For admins\./g)).toHaveLength(1);
  const rest = (await tg(dir, 'role', 'show', 'rest', '--content')).out;
  expect(rest).toContain('For all.');
  expect(rest).not.toContain('For admins.');
});

// @tg: verifies:: [[openspec:section-properties#Derived properties win#Comment sets a derived property]] {level: integration}
// @lat: [[tests/property-comments#Comment sets a derived property]]
it('keeps derived properties and reports the clash', async () => {
  const dir = project(decisions('## A\n<!-- @tg: {title: Other, owner: docs-team} -->\n\nText.\n'));
  expect(await rows(dir, "MATCH (s {owner: 'docs-team'}) RETURN s.title")).toEqual([['A']]);
  const r = await tg(dir, 'check');
  expect(r.code).toBe(1);
  expect(r.out + r.err).toMatch(/decisions\.md:9: property "title" is set by tg on every section/);
});

// @tg: verifies:: [[openspec:section-properties#Property comment findings#Misplaced or malformed comment]] {level: integration}
// @lat: [[tests/property-comments#Misplaced or malformed comment]]
it('reports comments it cannot read', async () => {
  const r = await tg(project(decisions('## B\n<!-- @tg: {owner: x -->\n\nText.\n\n## C\n<!-- @tg: {owner: x} --> tail\n\nText.\n')), 'check');
  const text = r.out + r.err;
  expect(r.code).toBe(1);
  expect(text).toMatch(/decisions\.md:9: malformed property comment/);
  expect(text).toMatch(/decisions\.md:14: text after -->/);
  expect(readSectionProps('# A\n<!-- @tg: {a: 1}\n').issues).toMatchObject([{ line: 2, message: expect.stringContaining('never closed') }]);
  const above = await tg(project({ 'lat.md/decisions.md': '---\ntype: Decision\n---\n<!-- @tg: {owner: x} -->\n\n# Decisions\n\nIndex.\n' }), 'check');
  expect(above.code).toBe(1);
  expect(above.out + above.err).toMatch(/decisions\.md:4: property comment is above the first heading/);
});

// @tg: verifies:: [[openspec:section-properties#Property comment findings#Heading that is no requirement]] {level: integration}
// @lat: [[tests/property-comments#Heading that is no requirement]]
it('reports a comment below another heading of a spec file', async () => {
  const files = { 'openspec/specs/auth/spec.md': SPEC.replace('## Purpose\n', '## Purpose\n<!-- @tg: {audience: all} -->\n') };
  const r = await tg(project(files), 'check');
  expect(r.code).toBe(1);
  expect(r.out + r.err).toMatch(/auth\/spec\.md:4: property comment belongs to no requirement/);
  const note = project({ ...files, '.tg/config.json': '{"notes": ["openspec/specs"]}' });
  expect((await tg(note, 'check')).out).not.toContain('property comment');
  expect(await rows(note, "MATCH (s:Section {audience: 'all'}) RETURN s.title")).toEqual([['Purpose']]);
});

// @tg: verifies:: [[openspec:section-properties#Ontology check of section properties#Property not declared]] {level: integration}
// @lat: [[tests/property-comments#Property not declared]]
it('reports an undeclared property', async () => {
  expect((await tg(project({}), 'ontology', 'check')).code).toBe(0);
  const r = await tg(project(decisions('## A\n<!-- @tg: {ownr: x} -->\n\nText.\n')), 'ontology', 'check', '--json');
  expect(r.code).toBe(1);
  expect(JSON.parse(r.out).findings).toMatchObject([{ kind: 'undeclared-property', file: 'lat.md/decisions.md', line: 9, message: expect.stringMatching(/'ownr'.*owner, audience/) }]);
});

// @tg: verifies:: [[openspec:section-properties#Ontology check of section properties#Value not allowed]] {level: integration}
// @lat: [[tests/property-comments#Value not allowed]]
it('reports a value and a list that are not allowed', async () => {
  const check = async (props: string) => JSON.parse((await tg(project({ 'openspec/specs/auth/spec.md': SPEC.replace('{risk: high}', props) }), 'ontology', 'check', '--json')).out).findings as unknown[];
  expect(await check('{risk: huge}')).toMatchObject([{ kind: 'value-not-allowed', file: 'openspec/specs/auth/spec.md', line: 10 }]);
  expect(await check('{risk: [low, high]}')).toMatchObject([{ kind: 'unexpected-list' }]);
});

// @tg: verifies:: [[openspec:section-properties#Ontology check of section properties#No declaration]] {level: integration}
// @lat: [[tests/property-comments#No declaration]]
it('reports nothing where the ontology declares nothing', async () => {
  const dir = project({ 'Types/types.md': '---\nschemas:\n  Other: {}\n  Decision: {}\n---\n', 'openspec/specs/auth/spec.md': SPEC });
  const r = await tg(dir, 'ontology', 'check', '--json');
  // `Decision` is declared, so its section is judged; no `Requirement` or `Scenario` is.
  expect((JSON.parse(r.out).findings as { file: string }[]).map((f) => f.file)).toEqual(['lat.md/decisions.md', 'lat.md/decisions.md']);
});

// @tg: verifies:: [[openspec:section-properties#Properties for any section#Section property on a requirement]] {level: integration}
// @lat: [[tests/property-comments#Section property on a requirement]]
it('allows a property of Section on a requirement', async () => {
  const r = await tg(project({ 'openspec/specs/auth/spec.md': SPEC.replace('{risk: high}', '{audience: all}') }), 'ontology', 'check');
  expect(r.code, r.out).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties for any section#Two schema notes declare Section]]
// @lat: [[tests/property-comments#Merged Section type]]
it('merges the properties schema notes declare for Section', () => {
  const note = (path: string, properties: Record<string, unknown>) => readSchemaNote(path, { schemas: { Section: { properties } } })!;
  const set = schemaSetFromNotes([note('Types/B.md', { audience: 'text', owner: 'text' }), note('Types/A.md', { audience: { values: ['admins'] } })]);
  expect(set.schemas.get('Section')!.properties.map((p) => [p.name, p.values?.length ?? 0])).toEqual([['audience', 1], ['owner', 0]]);
  expect(set.diagnostics).toMatchObject([{ code: 'duplicate-declaration', message: expect.stringContaining("'audience'") }]);
});

// @tg: verifies:: [[openspec:section-properties#Property comment#Comment further down]] {level: integration}
// @lat: [[tests/property-comments#Comment further down]]
it('gives a comment anywhere in a section to that section', async () => {
  const dir = project(decisions('## A\n\nText.\n\n<!-- @tg: {owner: x} -->\n\nMore. See [[decisions#Plain]].\n\n### Sub\n\nText.\n\n<!-- @tg: {owner: y} -->\n\n## Plain\n\nNothing.\n'));
  expect(await rows(dir, 'MATCH (s:Section) WHERE s.owner IS NOT NULL RETURN s.title, s.owner ORDER BY s.owner')).toEqual([['A', 'x'], ['Sub', 'y']]);
  expect((await tg(dir, 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements and scenarios#Comment below a subheading]] {level: integration}
// @lat: [[tests/property-comments#Comment below a subheading]]
it('gives a comment below a subheading to the requirement or record', async () => {
  const dir = project({
    'openspec/specs/auth/spec.md': SPEC.replace('sessions.\n', 'sessions.\n\n#### Notes\n\n<!-- @tg: {audience: admins} -->\n'),
    'docs/adr/0001-use-x.md': '# 1. Use X\n\n## Status\n\nAccepted\n\n<!-- @tg: {owner: core} -->\n',
  });
  expect(await rows(dir, "MATCH (r:Requirement {audience: 'admins', risk: 'high'}) RETURN r.name")).toEqual([['Session limit']]);
  expect(await rows(dir, "MATCH (d:Decision {owner: 'core'}) RETURN d.title, d.status")).toEqual([['Use X', 'active']]);
  expect((await tg(dir, 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements in lists#Requirement as a list item]] {level: integration}
// @lat: [[tests/property-comments#Requirement as a list item]]
it('gives an indented comment to the requirement that is a list item', async () => {
  const note = '<!-- @tg: {risk: high} -->';
  const dir = project({
    ...INSTALLED,
    'specs/001-auth/spec.md': `# Auth\n\n### Functional Requirements\n\n- **FR-001**: The system MUST end sessions.\n  ${note}\n- **FR-002**: The system MUST lock accounts.\n`,
    '.planning/REQUIREMENTS.md': `# R\n\n## v1\n\n### Auth\n\n- [ ] **AUTH-01**: Sign in\n      ${note}\n- [ ] **AUTH-02**: Sign out\n`,
    'docs/prd.md': `# PRD\n\n## Requirements\n\n- FR1: Sign in.\n\n  ${note}\n- FR2: Sign out.\n`,
    'docs/current/login/requirements.md': `# Login\n\n- **FR-003**: Sign in.\n  - a detail\n    ${note}\n- **FR-004**: Sign out.\n`,
  });
  expect(await rows(dir, "MATCH (r:Requirement {risk: 'high'}) RETURN r.name, r.text ORDER BY r.name")).toEqual([
    ['AUTH-01', 'Sign in'],
    ['FR-001', 'The system MUST end sessions.'],
    ['FR-003', 'Sign in.'],
    ['FR1', 'Sign in.'],
  ]);
  expect((await tg(dir, 'check')).out).not.toContain('property comment');
  expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements in lists#Criterion as a numbered item]] {level: integration}
// @lat: [[tests/property-comments#Criterion as a numbered item]]
it('tells a criterion from the requirement around it by indentation', async () => {
  const dir = project({ '.kiro/specs/login/requirements.md': '# R\n\n### Requirement 1: Login\n\n#### Acceptance Criteria\n\n1. WHEN a THEN b SHALL c\n   <!-- @tg: {audience: admins} -->\n2. WHEN d THEN e SHALL f\n\n<!-- @tg: {risk: low} -->\n' });
  expect(await rows(dir, "MATCH (s:Scenario {audience: 'admins'}) RETURN s.name")).toEqual([['1.1']]);
  expect(await rows(dir, "MATCH (r:Requirement {risk: 'low'}) RETURN r.name, r.audience")).toEqual([['Requirement 1', null]]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements in lists#Unindented comment below an item]] {level: integration}
// @lat: [[tests/property-comments#Unindented comment below an item]]
it('reports an unindented comment below a list item', async () => {
  const r = await tg(project({ ...INSTALLED, 'specs/001-auth/spec.md': '# Auth\n\n### Functional Requirements\n\n- **FR-001**: The system MUST end sessions.\n<!-- @tg: {risk: high} -->\n' }), 'check');
  expect(r.code).toBe(1);
  expect(r.out + r.err).toMatch(/001-auth\/spec\.md:6: property comment belongs to no requirement.*indented/);
});

// @lat: [[tests/property-comments#Comments in nested lists and code]]
it('knows the list items around a comment', () => {
  const c = '<!-- @tg: {a: b} -->';
  const items = (...lines: string[]) => tgComments(lines.join('\n')).map((x) => x.items);
  expect(items('- one', '  10. two', `      ${c}`, `  ${c}`, c)).toEqual([[2, 1], [1], []]);
  expect(items('- one', '', '  more', '', `  ${c}`, '', 'End.', `  ${c}`)).toEqual([[1], []]);
  expect(items('- one', '', `      ${c}`, '', '  ```', `  ${c}`, '  ```', `  ${c}`)).toEqual([[1]]);
  expect(items('1. one', '   - two', '', '     ```', `     ${c}`, '     ```', `     ${c}`)).toEqual([[2, 1]]);
  expect(items('- one', '***', `  ${c}`, '## H', `  ${c}`)).toEqual([[], []]);
  expect(items('- one', '', '  ````', '  ```', `  ${c}`, '  ```', '  ````')).toEqual([]);
  expect(items('Text', '', '    - code', `      ${c}`)).toEqual([]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of requirements in lists#List item in a note]] {level: integration}
// @lat: [[tests/property-comments#List item in a note]]
it('keeps the properties of list items off the section of the note', async () => {
  const dir = project({
    ...INSTALLED,
    '.tg/config.json': '{"notes": ["specs"]}',
    'specs/001-auth/spec.md': '# Auth\n\n## Functional Requirements\n<!-- @tg: {audience: all} -->\n\n- **FR-001**: The system MUST end sessions.\n  <!-- @tg: {risk: high} -->\n',
  });
  expect(await rows(dir, "MATCH (s:Section {audience: 'all'}) RETURN s.title, s.risk")).toEqual([['Functional Requirements', null]]);
  expect(await rows(dir, "MATCH (r {risk: 'high'}) RETURN r.name")).toEqual([['FR-001']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties in table cells#Requirement as a table row]] {level: integration}
// @lat: [[tests/property-comments#Requirement as a table row]]
it('gives a comment in a cell to the requirement of the row', async () => {
  const dir = project({
    ...INSTALLED,
    'docs/current/login/requirements.md': '# Login\n\n| ID | Requirement | Priority |\n| --- | --- | --- |\n| R1 | Sign in <!-- @tg: {risk: high} --> | P0 |\n| R2 | Sign out | P1 |\n| R3 <!-- @tg: {risk: low} --> | Sign up | P2 <!-- @tg: {risk: high} --> |\n',
  });
  expect(await rows(dir, 'MATCH (r:Requirement) RETURN r.name, r.text, r.priority, r.risk ORDER BY r.name')).toEqual([['R1', 'Sign in', 'P0', 'high'], ['R2', 'Sign out', 'P1', null], ['R3', 'Sign up', 'P2', 'high']]);
  expect((await tg(dir, 'check')).out).not.toContain('property comment');
  expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties in table cells#Table in a section]] {level: integration}
// @lat: [[tests/property-comments#Table in a section]]
it('gives a comment in a table to the section around it', async () => {
  const dir = project(decisions('## A\n\n| Option | Why |\n| --- | --- |\n| one | fast <!-- @tg: {owner: core} --> |\n'));
  expect(await rows(dir, "MATCH (s {owner: 'core'}) RETURN s.title, s.summary")).toEqual([['A', expect.not.stringContaining('owner')]]);
  expect((await tg(dir, 'check')).code).toBe(0);
});

// @tg: verifies:: [[openspec:section-properties#Properties in table cells#Unreadable comment in a cell]] {level: integration}
// @lat: [[tests/property-comments#Unreadable comment in a cell]]
it('reports comments in cells that it cannot read', async () => {
  const table = (cell: string) => `| ID | Requirement |\n| --- | --- |\n| ${cell} | x |\n`;
  const bad = await tg(project(decisions(`## A\n\nText.\n\n${table('a <!-- @tg: {owner: -->')}${table('a <!-- @tg: {owner: x}')}`)), 'check');
  expect(bad.code).toBe(1);
  expect(bad.out + bad.err).toMatch(/decisions\.md:14: malformed property comment/);
  expect(bad.out + bad.err).toMatch(/decisions\.md:17: property comment is never closed/);
  const nowhere = await tg(project({ ...INSTALLED, 'docs/current/login/requirements.md': `# Login\n\n${table('Note <!-- @tg: {risk: low} -->')}` }), 'check');
  expect(nowhere.code).toBe(1);
  expect(nowhere.out + nowhere.err).toMatch(/requirements\.md:5: property comment belongs to no requirement/);
});

// @tg: verifies:: [[openspec:section-properties#Properties in table cells#Comment shown in a table]]
// @lat: [[tests/property-comments#Comment shown in a table]]
it('leaves comments alone that a table only shows', () => {
  const text = '| a | b |\n| - | - |\n| `<!-- @tg: {a: b} -->` | x |\n\n````\n```\n| a | b |\n| - | - |\n| <!-- @tg: {a: b} --> | x |\n```\n````\n\nEither | or <!-- @tg: {a: b} -->\n';
  expect(readSectionProps(text)).toEqual({ text, blocks: [], issues: [] });
});

const OPTIONS = '## A\n\nText.\n\n<option id="redis" outcome="rejected">\n<!-- @tg: {owner: x, outcome: chosen, tag: y} -->\nFast.\n</option>\n\n<risk>\n<!-- @tg: {level: high} -->\nSlow.\n</risk>\n\n<details>\n<!-- @tg: {owner: z} -->\nMore.\n</details>\n';
const RISK = { 'Types/types.md': TYPES.replace('      owner: text\n', '      owner: text\n    elements:\n      risk: {node: true}\n') };

// @tg: verifies:: [[openspec:section-properties#Properties of elements#Element with an id]] {level: integration}
// @lat: [[tests/property-comments#Element with an id]]
it('gives a comment inside an element with an id to the element', async () => {
  const dir = project(decisions(OPTIONS));
  expect(await rows(dir, "MATCH (s:Section)-[:contains]->(e:Element {owner: 'lat.md/decisions#Decisions#A'}) RETURN e.outcome, e.text")).toEqual([['rejected', 'Fast.']]);
  const spec = project({ 'openspec/specs/auth/spec.md': SPEC.replace('sessions.\n', 'sessions.\n\n<rule id="r1">\n<!-- @tg: {risk: low} -->\nR.\n</rule>\n') });
  expect(await rows(spec, 'MATCH (x) WHERE x.risk IS NOT NULL RETURN x.title, x.risk ORDER BY x.risk')).toEqual([['Session limit', 'high'], ['r1', 'low']]);
  const r = await tg(dir, 'check');
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/decisions\.md:13: property "owner" is set by tg on every element/);
  expect(r.out).toMatch(/decisions\.md:13: property "outcome" is also set as an attribute of <option>/);
});

// @tg: verifies:: [[openspec:section-properties#Properties of elements#Element the ontology makes a node]] {level: integration}
// @lat: [[tests/property-comments#Element the ontology makes a node]]
it('gives a comment inside an element without an id to the element only when it is a node', async () => {
  const query = 'MATCH (x) WHERE x.level IS NOT NULL RETURN labels(x)[0], x.level';
  expect(await rows(project({ ...decisions(OPTIONS), ...RISK }), query)).toEqual([['Element', 'high']]);
  expect(await rows(project(decisions(OPTIONS)), query)).toEqual([['Section', 'high']]);
});

// @tg: verifies:: [[openspec:section-properties#Properties of whole notes#Comment at the top of a note]] {level: integration}
// @lat: [[tests/property-comments#Comment at the top of a note]]
it('gives a comment above the first heading of a note to the note', async () => {
  const top = '---\ntype: Guide\nlang: en\n---\n<!-- @tg: {audience: all, lang: de, type: Other} -->\n';
  const dir = project({ ...NOTES, 'docs/guide.md': NOTES['docs/guide.md'].replace('---\ntype: Guide\n---\n', top) });
  expect(await rows(dir, "MATCH (g:Guide {audience: 'all'}) RETURN g.path, g.lang, g.type")).toEqual([['docs/guide.md', 'en', 'Guide']]);
  const r = await tg(dir, 'check');
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/guide\.md:5: property "type" is set by tg on every note/);
  expect(r.out).toMatch(/guide\.md:5: property "lang" is also set in the properties at the top/);
  expect((await tg(dir, 'ontology', 'check')).out).toMatch(/guide\.md:5: property 'audience' is not declared for Guide/);
});

// @tg: verifies:: [[openspec:section-properties#Ontology check of section properties#Element and code]] {level: integration}
// @lat: [[tests/property-comments#Element and code]]
it('checks properties of elements and code against their own types only', async () => {
  const types = TYPES.replace('  Guide: {}\n', '  Guide: {}\n  Element:\n    properties: {owner: text}\n  CodeSymbol:\n    properties: {owner: text}\n');
  const dir = project({ 'Types/types.md': types, ...decisions('## A\n\nText.\n\n<option id="redis">\n<!-- @tg: {ownr: x} -->\nFast.\n</option>\n'), 'src/a.ts': '// @tg: {ownr: x, owner: y}\nexport function f() {}\n\n// @tg: {anything: x}\n' });
  const r = JSON.parse((await tg(dir, 'ontology', 'check', '--json')).out) as { findings: unknown[] };
  expect(r.findings).toMatchObject([
    { kind: 'undeclared-property', file: 'lat.md/decisions.md', line: 13, message: expect.stringContaining('not declared for Element') },
    { kind: 'undeclared-property', file: 'src/a.ts', line: 1, message: expect.stringContaining('not declared for CodeSymbol') },
  ]);
});

const CODE = [
  '// @tg: {owner: files}',
  '',
  "import x from 'x';",
  '',
  '',
  '',
  '',
  'export class Auth {',
  '  // @tg: {owner: auth-team, risk: low}',
  '  // @' + 'tg: implements:: [[decisions#Plain]]',
  '  // @tg: {risk: high}',
  '  login() {}',
  '}',
  '',
  '# @tg: not this one',
  '',
].join('\n');

// @tg: verifies:: [[openspec:tg-annotations#Properties of code#Declaration]] {level: integration}
// @lat: [[tests/property-comments#Declaration]]
it('sets properties on the declaration after a code comment', async () => {
  const dir = project({ 'src/auth.ts': CODE, 'src/b.py': '# @tg: {owner: py}\ndef go():\n    pass\n' });
  const q = 'MATCH (c:CodeSymbol) WHERE c.owner IS NOT NULL RETURN c.symbol, c.owner, c.risk ORDER BY c.symbol';
  const { rows: found } = JSON.parse((await tg(dir, 'cypher', '--json', '--code', 'annotated', q)).out) as { rows: unknown[][] };
  expect(found).toEqual([['Auth#login', 'auth-team', 'high'], ['go', 'py', null]]);
});

// @tg: verifies:: [[openspec:tg-annotations#Properties of code#File]]
// @lat: [[tests/property-comments#File]]
it('sets properties on the file when no declaration follows', () => {
  const scan = (text: string) => scanAnnotations('src/a.ts', text);
  const file = scan(CODE);
  expect(file.annotations[0]).toMatchObject({ line: 1, edges: [], source: { kind: 'file' }, props: { values: { owner: 'files' } } });
  expect(file.diagnostics[0]).toMatchObject({ line: 1, code: 'annotation', message: expect.stringContaining('attached to the file') });
  // Above a test the file is the source, as for an edge, and no edge records which test was meant.
  expect(scan("// @tg: {owner: x}\nit('works', () => {});\n")).toMatchObject({ annotations: [{ source: { kind: 'file' } }], diagnostics: [{ code: 'annotation' }] });
});

// @tg: verifies:: [[openspec:tg-annotations#Properties of code#Comment that cannot be read]] {level: integration}
// @lat: [[tests/property-comments#Comment that cannot be read]]
it('reports code comments it cannot read, but not strings that quote one', async () => {
  const text = "// @tg: {owner: x\nexport function a() {}\n\n/* @tg: {name: y, owner: z} */\nexport function b() {}\n\nconst s = '<!-- @tg: {owner: x} -->\\n';\n";
  const dir = project({ 'src/a.ts': text });
  const r = await tg(dir, 'check');
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/src\/a\.ts:1: malformed property comment/);
  expect(r.out).toMatch(/src\/a\.ts:4: property "name" is set by tg on every declaration/);
  expect(r.out).not.toMatch(/a\.ts:7/);
});

const ADOC = [
  '////',
  'type: Guide',
  'lang: en',
  '////',
  '= Book',
  '// @tg: {audience: all, lang: de}',
  '',
  'Preamble.',
  '',
  '// @tg: {audience: admins}',
  '[#setup]',
  '== Setup',
  '',
  'Text.',
  '',
  '////',
  '@tg',
  '{owner: docs,',
  ' tags: [a, b]}',
  'motivated_by:: [[decisions#Plain]]',
  '////',
  '',
  'More text.',
  '',
  '== Rest',
  '',
  '// @tg: {owner: x',
  '----',
  '// @tg: {owner: listing}',
  '----',
  '',
].join('\n');

// @tg: verifies:: [[openspec:asciidoc-notes#Properties in comments#Sections and the note]] {level: integration}
// @lat: [[tests/property-comments#AsciiDoc sections and the note]]
it('reads properties of AsciiDoc sections and notes from comments', async () => {
  const dir = project({ '.tg/config.json': '{"notes": ["docs"]}', 'docs/book.adoc': ADOC });
  expect(await rows(dir, "MATCH (g:Guide {audience: 'all'})-[:contains]->(s:Section {audience: 'admins'}) RETURN g.lang, s.title, s.owner, s.tags, s.startLine")).toEqual([['en', 'Setup', 'docs', ['a', 'b'], 12]]);
  expect(await rows(dir, 'MATCH (:Guide)-[r:motivated_by]->(d) RETURN d.title')).toEqual([['Plain']]);
  expect((await tg(dir, 'ontology', 'check')).out).toMatch(/book\.adoc:6: property 'audience' is not declared for Guide/);
});

// @tg: verifies:: [[openspec:asciidoc-notes#Properties in comments#Comment that cannot be read]] {level: integration}
// @lat: [[tests/property-comments#AsciiDoc comment that cannot be read]]
it('reports AsciiDoc property comments it cannot read', async () => {
  const dir = project({ '.tg/config.json': '{"notes": ["docs"]}', 'docs/book.adoc': ADOC });
  const r = await tg(dir, 'check');
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/book\.adoc:6: property "lang" is also set/);
  expect(r.out).toMatch(/book\.adoc:27: malformed property comment/);
  expect(parseAsciidoc(ADOC, 'docs/book.adoc').sections.map((s) => s.props?.values)).toEqual([{ audience: 'admins', owner: 'docs', tags: ['a', 'b'] }, undefined]);
});

/** A comment in the MDX form, put together here so that tg reads none in this file. */
const mdx = (body: string) => `{${['/', '* @tg:'].join('')} ${body} */}`;
const MDX_NOTE = ['---', 'type: Guide', '---', mdx('{owner: docs-team}'), '', '# Login', '', 'Intro.', '', '## Sign in', '', mdx('{audience: admins}'), '', 'Text.', ''];
const MDX_CONFIG = { '.tg/config.json': '{"notes": ["docs/*.mdx"]}' };

// @tg: verifies:: [[openspec:section-properties#Properties in MDX notes#Comments of an MDX note]] {level: integration}
// @lat: [[tests/property-comments#Comments of an MDX note]]
it('reads property comments of an MDX note', async () => {
  const dir = project({ ...MDX_CONFIG, 'docs/login.mdx': MDX_NOTE.join('\n') });
  expect(await rows(dir, "MATCH (g:Guide)-[:contains]->(s:Section {audience: 'admins'}) RETURN g.owner, s.title, s.startLine")).toEqual([['docs-team', 'Sign in', 10]]);
  expect((await tg(dir, 'check')).code).toBe(0);
  const broken = await tg(project({ ...MDX_CONFIG, 'docs/login.mdx': [...MDX_NOTE, mdx('{audience: '), ''].join('\n') }), 'check');
  expect(broken.code).toBe(1);
  expect(broken.out).toMatch(/login\.mdx:16: malformed property comment/);
});

// @tg: verifies:: [[openspec:section-properties#Properties in MDX notes#Section with properties and an annotation]] {level: integration}
// @lat: [[tests/property-comments#Annotated section of an MDX note]]
it('joins the properties and the annotation of an MDX section in one node', async () => {
  const dir = project({ ...MDX_CONFIG, 'docs/login.mdx': [...MDX_NOTE, mdx('implements:: [[decisions#Plain]]'), ''].join('\n') });
  const query = async (q: string) => (JSON.parse((await tg(dir, 'cypher', '--json', '--code', 'annotated', q)).out) as { rows: unknown[][] }).rows;
  expect(await query("MATCH (s:Section {audience: 'admins'})-[:implements]->(d) RETURN labels(s), s.kind, s.file, d.title")).toEqual([[['CodeSymbol', 'Section'], 'section', 'docs/login.mdx', 'Plain']]);
  expect(await query("MATCH (s {title: 'Sign in'}) RETURN count(s)")).toEqual([[1]]);
  expect(await query("MATCH (p)-[:contains]->(s {title: 'Sign in'}) RETURN p.title")).toEqual([['Login']]);
});
