import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readSchemaNote, readSectionProps, schemaSetFromNotes, tgComments } from '@typedgraph/core';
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
  expect([...r.byHeading]).toEqual([[3, { heading: 3, values: { a: 2, b: ['x', 'y'] }, lines: { a: 10, b: 5 } }]]);
  expect(r.text.split('\n')).toHaveLength(text.split('\n').length);
  expect(r.text).toContain('<!-- note -->\n\nText.');
});

// @tg: verifies:: [[openspec:section-properties#Property comment#Other comments]]
// @lat: [[tests/property-comments#Other comments]]
it('leaves other comments alone', () => {
  const text = '# A\n\n```md\n## B\n<!-- @tg: {a: 1} -->\n```\n\n<!-- tg:evidence\nx\n-->\n\n## C\n<!-- @tg: documents:: [[A]] -->\n<!--\n<!-- @tg: {b: 1}\n-->\n';
  const r = readSectionProps(text);
  expect(r.text).toBe(text);
  expect(r.byHeading.size).toBe(0);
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
  const r = await tg(project(decisions('## A\n\nText.\n\n<!-- @tg: {owner: x} -->\n\n## B\n<!-- @tg: {owner: x -->\n\nText.\n\n## C\n<!-- @tg: {owner: x} --> tail\n\nText.\n')), 'check');
  const text = r.out + r.err;
  expect(r.code).toBe(1);
  expect(text).toMatch(/decisions\.md:12: property comment is not directly below a heading/);
  expect(text).toMatch(/decisions\.md:15: malformed property comment/);
  expect(text).toMatch(/decisions\.md:20: text after -->/);
  expect(readSectionProps('# A\n<!-- @tg: {a: 1}\n').issues).toMatchObject([{ line: 2, message: expect.stringContaining('never closed') }]);
});

// @tg: verifies:: [[openspec:section-properties#Property comment findings#Heading that is no requirement]] {level: integration}
// @lat: [[tests/property-comments#Heading that is no requirement]]
it('reports a comment below another heading of a spec file', async () => {
  const files = { 'openspec/specs/auth/spec.md': SPEC.replace('## Purpose\n', '## Purpose\n<!-- @tg: {audience: all} -->\n') };
  const r = await tg(project(files), 'check');
  expect(r.code).toBe(1);
  expect(r.out + r.err).toMatch(/auth\/spec\.md:4: property comment is below a heading that is no requirement/);
  const note = project({ ...files, '.tg/config.json': '{"notes": ["openspec/specs"]}' });
  expect((await tg(note, 'check')).out).not.toContain('no requirement');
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
