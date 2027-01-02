import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';
import { createTgMcpServer } from '../src/commands/mcp-server.mjs';
import { driftSchema, type Drift } from '../src/drift.mjs';
import { impactSchema, type Impact } from '../src/impact.mjs';

// Written from parts so this file's own fixtures are not read as annotations.
const TG = '@' + 'tg:';
const GALLERY = join(__dirname, '../../../ontologies');
const FP = /fp:[0-9a-f]{12}/;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function tg(cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}

const read = (dir: string, p: string) => readFileSync(join(dir, p), 'utf8');

function write(dir: string, files: Record<string, string>): void {
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
}

function edit(dir: string, path: string, from: string, to: string): void {
  const text = read(dir, path);
  if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
  writeFileSync(join(dir, path), text.replace(from, to));
}

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });

function commit(dir: string, date: string): void {
  git(dir, 'add', '-A');
  execFileSync('git', ['commit', '-q', '-m', date], { cwd: dir, stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_DATE: `${date}T12:00:00Z`, GIT_COMMITTER_DATE: `${date}T12:00:00Z` } });
}

const EXPIRY = `### Requirement: Token expiry
A session SHALL end after 30 days.

#### Scenario: Old session
- **WHEN** a session is 31 days old
- **THEN** the reader signs in again
`;
const SPEC = `# auth Specification

## Purpose
Sign-in.

## Requirements

${EXPIRY}
### Requirement: Sign-out
The system SHALL end the session.
`;

const GUIDE = `# Guide

How to use the product.

## Staying signed in

You stay signed in for 30 days.

- describes:: [[openspec:auth#Token expiry]]
`;

const SESSION_TS = `// ${TG} implements:: [[openspec:auth#Token expiry]]
export function expired(days: number): boolean {
  return days > 30;
}

export function other(): void {}
`;

const GUIDE_ID = 'lat.md/guide#Guide#Staying signed in';
const EDGE = '- describes:: [[openspec:auth#Token expiry]]';

/** A committed project with the gallery's ontologies, one documented requirement and the code behind it. */
function project(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-docs-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'user.email', 'test@example.com');
  write(dir, {
    '.tg/config.json': '{"docs": ["help/**/*.md", "lat.md/guide.md"]}\n',
    'Types/core-types.md': read(GALLERY, 'core/Types/core-types.md'),
    'Types/code-types.md': read(GALLERY, 'code/Types/code-types.md'),
    'Types/docs-types.md': read(GALLERY, 'docs/Types/docs-types.md'),
    'openspec/specs/auth/spec.md': SPEC,
    'lat.md/lat.md': '# Docs\n\nIndex.\n\n- [[guide]] — the guide\n',
    'lat.md/guide.md': GUIDE,
    'src/session.ts': SESSION_TS,
    ...files,
  });
  commit(dir, '2026-01-01');
  return dir;
}

async function confirm(dir: string, ...args: string[]): Promise<void> {
  const r = await tg(dir, 'confirm', GUIDE_ID, '--write', ...args);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
}

/** The findings about documentation. */
async function findings(dir: string, ...args: string[]): Promise<Drift['findings']> {
  const r = await tg(dir, 'drift', '--json', '--as-of', '2026-12-08', ...args);
  expect(r.err).toBe('');
  return driftSchema.parse(JSON.parse(r.out)).findings.filter((f) => f.code.startsWith('doc-'));
}
const codes = async (dir: string, ...args: string[]) => (await findings(dir, ...args)).map((f) => f.code);

const SPEC_FILE = 'openspec/specs/auth/spec.md';

describe('Reviewed fingerprints', () => {
  // @lat: [[tests/docs-trace#Bookkeeping does not count]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Reviewed fingerprints#Bookkeeping does not count]] {level: integration}
  it('leaves tg comments and the next requirement out of the fingerprint', async () => {
    const dir = project();
    await confirm(dir);
    edit(dir, SPEC_FILE, '### Requirement: Token expiry\n', `### Requirement: Token expiry\n<!-- ${TG} {docs: required} -->\n`);
    edit(dir, SPEC_FILE, '### Requirement: Sign-out', '### Requirement: Lockout\nThe system SHALL lock out.\n\n### Requirement: Sign-out');
    expect(await codes(dir)).toEqual([]);
  });

  // @lat: [[tests/docs-trace#Moved code does not count]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Reviewed fingerprints#Moved code does not count]] {level: integration}
  it('ignores the place and the indentation of the code', async () => {
    const dir = project();
    await confirm(dir);
    write(dir, { 'src/session.ts': `export function other(): void {}\n\n${SESSION_TS.replace('export function other(): void {}\n', '').replace('  return', '      return')}` });
    expect(await codes(dir)).toEqual([]);
  });
});

describe('Documentation in the trace', () => {
  const HELP = `# Help\n\ndescribes:: [[openspec:auth#Token expiry]] {confidence: partial}\n`;

  // @lat: [[tests/docs-trace#Section and note listed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation in the trace#Section and note listed]] {level: integration}
  it('lists sections of lat.md and of notes under the requirement in text, JSON and HTML', async () => {
    const dir = project({ 'help/signing-in.md': HELP });
    const text = (await tg(dir, 'trace')).out;
    expect(text).toContain(`describes    ${GUIDE_ID}  lat.md/guide.md:9`);
    expect(text).toContain('describes    help/signing-in#Help  help/signing-in.md:3 (partial)');
    expect(text).toContain('2 requirements: 1 implemented, 0 verified, 1 documented');
    const json = JSON.parse((await tg(dir, 'trace', '--json')).out) as { requirement: { id: string }; documented: boolean; documentedBy: { id: string; confidence: string | null }[] }[];
    const row = json.find((r) => r.requirement.id === 'openspec:auth#Token expiry')!;
    expect(row.documented).toBe(true);
    expect(row.documentedBy.map((d) => [d.id, d.confidence])).toEqual([['help/signing-in#Help', 'partial'], [GUIDE_ID, null]]);
    expect((await tg(dir, 'trace', '--html', 'site')).code).toBe(0);
    const html = execFileSync('grep', ['-rl', 'help/signing-in.md', join(dir, 'site')], { encoding: 'utf8' });
    expect(html).not.toBe('');
  });

  // @lat: [[tests/docs-trace#Undocumented requirements]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation in the trace#Undocumented requirements]] {level: integration}
  it('lists only undocumented requirements, and fails on them with --strict', async () => {
    const dir = project();
    const r = await tg(dir, 'trace', '--undocumented', '--strict');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Sign-out');
    expect(r.out).not.toContain('Token expiry');
    edit(dir, 'lat.md/guide.md', EDGE, `${EDGE}\n- describes:: [[openspec:auth#Sign-out]]`);
    // Sign-out still has no code, which --undocumented does not ask about.
    expect((await tg(dir, 'trace', '--undocumented', '--strict')).code).toBe(0);
    expect((await tg(dir, 'trace', '--strict')).code).toBe(1);
  });
});

describe('Required and omitted documentation', () => {
  const mark = (dir: string, name: string, docs: string) => edit(dir, SPEC_FILE, `### Requirement: ${name}\n`, `### Requirement: ${name}\n<!-- ${TG} {docs: ${docs}} -->\n`);

  // @lat: [[tests/docs-trace#Required documentation missing]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Required and omitted documentation#Required documentation missing]] {level: integration}
  it('fails trace and drift until a section documents a required one', async () => {
    const dir = project({
      'lat.md/guide.md': GUIDE.replace('# Guide', '---\nopenspec: [auth]\n---\n# Guide'),
      'src/session.ts': `// ${TG} implements:: [[openspec:auth#Token expiry]], implements:: [[openspec:auth#Sign-out]]\nexport const a = 1;\n`,
      'src/session.test.ts': `// ${TG} verifies:: [[openspec:auth#Token expiry#Old session]], verifies:: [[openspec:auth#Sign-out]]\nexport const t = 1;\n`,
    });
    expect((await tg(dir, 'trace', '--strict')).code).toBe(0);
    mark(dir, 'Sign-out', 'required');
    const strict = await tg(dir, 'trace', '--strict', '--gaps');
    expect(strict.code).toBe(1);
    expect(strict.out).toContain('✗ Sign-out  — undocumented');
    expect(strict.out).not.toContain('Token expiry');
    commit(dir, '2026-01-02');
    const missing = await findings(dir, '--since', 'HEAD');
    expect(missing.map((f) => [f.code, f.severity, f.file, f.line, f.target])).toEqual([['doc-missing', 'error', SPEC_FILE, read(dir, SPEC_FILE).split('\n').indexOf('### Requirement: Sign-out') + 1, 'openspec:auth#Sign-out']]);
    expect((await tg(dir, 'drift')).code).toBe(1);
    expect((await tg(dir, 'trace', '--html', 'site')).code).toBe(0);
    expect(read(dir, 'site/gaps.html')).toContain('without required documentation');
    edit(dir, 'lat.md/guide.md', EDGE, `${EDGE}\n- describes:: [[openspec:auth#Sign-out]]`);
    expect(await codes(dir)).toEqual([]);
    expect((await tg(dir, 'trace', '--strict')).code).toBe(0);
  });

  // @lat: [[tests/docs-trace#Documentation omitted]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Required and omitted documentation#Documentation omitted]] {level: integration}
  it('does not ask for documentation of an omitted one', async () => {
    const dir = project();
    mark(dir, 'Sign-out', 'omit');
    const r = await tg(dir, 'trace', '--undocumented', '--strict');
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('Sign-out');
    expect((await tg(dir, 'trace')).out).toContain('✗ Sign-out  — unimplemented, unverified\n');
    expect(await codes(dir)).toEqual([]);
  });

  // @lat: [[tests/docs-trace#Required for a section]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Required and omitted documentation#Required for a section]] {level: integration}
  it('reports a required lat.md section', async () => {
    const dir = project({ 'lat.md/rules.md': `---\ntype: Requirement\n---\n# Rules\n\nWhat holds.\n\n## Lockout\n<!-- ${TG} {docs: required} -->\n\nFive tries.\n` });
    expect((await findings(dir)).map((f) => [f.code, f.file, f.line, f.source])).toEqual([['doc-missing', 'lat.md/rules.md', 8, 'lat.md/rules#Rules#Lockout']]);
    edit(dir, 'lat.md/guide.md', EDGE, `${EDGE}\n- describes:: [[rules#Lockout]]`);
    expect(await codes(dir)).toEqual([]);
  });

  // @lat: [[tests/docs-trace#Mark inside an element]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Required and omitted documentation#Mark inside an element]] {level: integration}
  it('leaves a mark inside an element node to the element', async () => {
    const risk = `<risk>\n\n<!-- ${TG} {docs: required} -->\n\nA guess.\n\n</risk>\n`;
    const dir = project({ 'lat.md/rules.md': `---\ntype: Requirement\n---\n# Rules\n\nWhat holds.\n\n## Lockout\n\nFive tries.\n\n${risk}` });
    edit(dir, SPEC_FILE, '### Requirement: Sign-out\n', `### Requirement: Sign-out\n${risk}\n`);
    const marks = async () => (JSON.parse((await tg(dir, 'trace', '--json')).out) as { docs: unknown }[]).map((x) => x.docs);
    expect((await findings(dir)).map((f) => [f.code, f.source])).toEqual([['doc-missing', 'lat.md/rules#Rules#Lockout'], ['doc-missing', 'openspec:auth#Sign-out']]);
    expect(await marks()).toEqual([null, 'required']);
    edit(dir, 'Types/code-types.md', '      non-goal:', '      risk: {node: true}\n      non-goal:');
    expect(await codes(dir)).toEqual([]);
    expect(await marks()).toEqual([null, null]);
  });

  // @lat: [[tests/docs-trace#Requirement of an unarchived change]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Required and omitted documentation#Requirement of an unarchived change]] {level: integration}
  it('waits for the archive of a change in drift, not in the trace', async () => {
    const dir = project({ 'openspec/changes/lock/specs/auth/spec.md': `## ADDED Requirements\n\n### Requirement: Lockout\n<!-- ${TG} {docs: required} -->\nThe system SHALL lock out.\n` });
    expect(await codes(dir)).toEqual([]);
    expect((await tg(dir, 'trace', '--gaps')).out).toContain('Lockout (pending in lock)  — unimplemented, unverified, undocumented');
  });
});

describe('Documentation outside the docs folder', () => {
  // @lat: [[tests/docs-trace#Section of a guide]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation outside the docs folder#Section of a guide]] {level: integration}
  it('starts a describes edge at its section, and other edges at the note', async () => {
    const dir = project({ 'help/guide.md': `# Guide\n\nIntro.\n\n## Sign in\n\nText.\n\n<!-- ${TG} describes:: [[openspec:auth#Token expiry]] -->\n\n- references:: [[openspec:auth#Sign-out]]\n\n## Other\n\nText.\n` });
    await confirm(dir);
    await tg(dir, 'confirm', 'help/guide#Guide#Sign in', '--write');
    commit(dir, '2026-01-02');
    edit(dir, SPEC_FILE, '30 days', '14 days');
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toContain('help/guide#Guide#Sign in\n');
    expect((await findings(dir)).map((f) => [f.code, f.file, f.line, f.source])).toContainEqual(['doc-requirement-changed', 'help/guide.md', 9, 'help/guide#Guide#Sign in']);
    const rows = await tg(dir, 'cypher', '--json', "MATCH (g)-[:contains]->(s:Section)-[d:describes]->(r) WHERE g.path = 'help/guide.md' MATCH (g)-[:references]->(o) RETURN s.title, r.name, o.name");
    expect(rows.out).toMatch(/Sign in[\s\S]*Token expiry[\s\S]*Sign-out/);
    expect((await tg(dir, 'cypher', '--json', "MATCH (g)-[d:describes]->(r) WHERE g.path = 'help/guide.md' RETURN r.name")).out).not.toContain('Token');
  });

  // @lat: [[tests/docs-trace#Above the first heading]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation outside the docs folder#Above the first heading]] {level: integration}
  it('starts at the note above its first heading', async () => {
    const dir = project({ 'help/faq.md': 'describes:: [[openspec:auth#Sign-out]]\n\n# FAQ\n' });
    expect((await tg(dir, 'trace')).out).toContain('describes    help/faq.md  help/faq.md:1');
  });
});

describe('Outdated documentation', () => {
  // @lat: [[tests/docs-trace#Requirement changed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Requirement changed]] {level: integration}
  it('reports a changed text or scenario until it is confirmed or undone', async () => {
    const dir = project();
    await confirm(dir);
    commit(dir, '2026-01-02');
    expect(await codes(dir)).toEqual([]);
    for (const [from, to] of [['30 days', '14 days'], ['31 days', '15 days']] as const) {
      edit(dir, SPEC_FILE, from, to);
      const [f, ...rest] = await findings(dir);
      expect(rest).toEqual([]);
      expect(f).toMatchObject({ code: 'doc-requirement-changed', severity: 'warning', file: 'lat.md/guide.md', line: 9, source: GUIDE_ID, target: 'openspec:auth#Token expiry', suggestion: `tg confirm '${GUIDE_ID}' 'openspec:auth#Token expiry' --write` });
      // Editing the text says nothing about whether it was compared with the requirement.
      edit(dir, 'lat.md/guide.md', 'You ', 'You all ');
      expect(await codes(dir)).toEqual(['doc-requirement-changed']);
      expect((await tg(dir, 'drift', '--strict')).code).toBe(1);
      edit(dir, SPEC_FILE, to, from);
      expect(await codes(dir)).toEqual([]);
    }
  });

  // @lat: [[tests/docs-trace#Code changed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Code changed]] {level: integration}
  it('reports a change of the implementing code and names it', async () => {
    const dir = project();
    await confirm(dir);
    commit(dir, '2026-01-02');
    edit(dir, 'src/session.ts', 'other(): void {}', 'other(): void { return; }');
    expect(await codes(dir)).toEqual([]);
    edit(dir, 'src/session.ts', 'days > 30', 'days > 14');
    const [f, ...rest] = await findings(dir);
    expect(rest).toEqual([]);
    expect(f).toMatchObject({ code: 'doc-code-changed', severity: 'warning', declarations: ['src/session.ts#expired'] });
    expect(f!.message).toContain('src/session.ts#expired');
    commit(dir, '2026-01-03');
    expect(await codes(dir, '--since', 'HEAD~1')).toEqual(['doc-code-changed']);
    expect(await codes(dir, '--since', 'HEAD')).toEqual([]);
  });

  // @lat: [[tests/docs-trace#Implementers added and removed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Implementers added and removed]] {level: integration}
  it('reports a new implementer, and a requirement without any', async () => {
    const dir = project();
    await confirm(dir);
    commit(dir, '2026-01-02');
    write(dir, { 'src/refresh.ts': `// ${TG} implements:: [[openspec:auth#Token expiry#Old session]]\nexport function refresh(): void {}\n` });
    expect(await codes(dir)).toEqual(['doc-code-changed']);
    rmSync(join(dir, 'src'), { recursive: true });
    const [f] = await findings(dir);
    expect(f).toMatchObject({ code: 'doc-code-changed', declarations: [] });
    expect(f!.message).toContain('no code implements openspec:auth#Token expiry any more');
  });

  // The change that takes the last implementer away is the one that must report it.
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Implementers added and removed]] {level: integration}
  it('reports a removed implementer under --since', async () => {
    const dir = project();
    await confirm(dir);
    commit(dir, '2026-01-02');
    rmSync(join(dir, 'src'), { recursive: true });
    expect(await codes(dir, '--since', 'HEAD')).toEqual(['doc-code-changed']);
  });

  // @lat: [[tests/docs-trace#Requirement only]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Requirement only]] {level: integration}
  it('does not follow the code of an edge confirmed for the requirement alone', async () => {
    const dir = project();
    await confirm(dir, '--requirement-only');
    expect(read(dir, 'lat.md/guide.md')).not.toContain('reviewed_code');
    edit(dir, 'src/session.ts', 'days > 30', 'days > 14');
    expect(await codes(dir)).toEqual([]);
    edit(dir, SPEC_FILE, '30 days', '14 days');
    expect(await codes(dir)).toEqual(['doc-requirement-changed']);
  });

  // @lat: [[tests/docs-trace#Requirement renamed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Requirement renamed]] {level: integration}
  it('is an error for a missing requirement, naming the one with the same text', async () => {
    const dir = project({ 'help/signing-in.md': '# Help\n\ndescribes:: [[openspec:auth#Token expiry]]\n' });
    await confirm(dir);
    await tg(dir, 'confirm', 'help/signing-in.md', '--write');
    commit(dir, '2026-01-02');
    edit(dir, SPEC_FILE, 'Requirement: Token expiry', 'Requirement: Session length');
    commit(dir, '2026-01-03');
    const renamed = await findings(dir, '--since', 'HEAD');
    expect(renamed.map((f) => [f.code, f.severity, f.file, f.suggestion])).toEqual([
      ['doc-requirement-missing', 'error', 'help/signing-in.md', '[[openspec:auth#Session length]]'],
      ['doc-requirement-missing', 'error', 'lat.md/guide.md', '[[openspec:auth#Session length]]'],
    ]);
    expect((await tg(dir, 'drift')).code).toBe(1);
    write(dir, { [SPEC_FILE]: SPEC.replace(EXPIRY, '') });
    expect((await findings(dir)).map((f) => [f.code, f.suggestion])).toEqual([['doc-requirement-missing', null], ['doc-requirement-missing', null]]);
  });

  // @lat: [[tests/docs-trace#Confirmed for a pending change]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Confirmed for a pending change]] {level: integration}
  it('accepts the text of an unarchived change, before and after the archive', async () => {
    const next = EXPIRY.replace('30 days', '14 days').replace('31 days', '15 days');
    const dir = project({ 'openspec/changes/shorter/specs/auth/spec.md': `## MODIFIED Requirements\n\n${next}` });
    const wrong = await tg(dir, 'confirm', GUIDE_ID, '--change', 'longer');
    expect(wrong.code).toBe(2);
    expect(wrong.err).toContain('these do: shorter');
    await confirm(dir, '--change', 'shorter');
    expect(await codes(dir)).toEqual([]);
    write(dir, { [SPEC_FILE]: SPEC.replace(EXPIRY, next) });
    mkdirSync(join(dir, 'openspec/changes/archive'), { recursive: true });
    renameSync(join(dir, 'openspec/changes/shorter'), join(dir, 'openspec/changes/archive/2026-01-02-shorter'));
    expect(await codes(dir)).toEqual([]);
  });

  // @lat: [[tests/docs-trace#Never confirmed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Outdated documentation#Never confirmed]] {level: integration}
  it('judges an edge without fingerprints by history', async () => {
    const dir = project();
    expect(await codes(dir)).toEqual([]);
    edit(dir, SPEC_FILE, '30 days', '14 days');
    commit(dir, '2026-01-02');
    const [f, ...rest] = await findings(dir);
    expect(rest).toEqual([]);
    expect(f!.code).toBe('doc-requirement-changed');
    expect(f!.sourceCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(f!.targetCommit).toMatch(/^[0-9a-f]{40}$/);
    edit(dir, 'lat.md/guide.md', '30 days', '14 days');
    commit(dir, '2026-01-03');
    expect(await codes(dir)).toEqual([]);
  });
});

describe('Documentation a change affects', () => {
  const impact = async (dir: string): Promise<Impact> => impactSchema.parse(JSON.parse((await tg(dir, 'impact', '--since', 'HEAD', '--json')).out));

  // @lat: [[tests/docs-trace#Sections to read again]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation a change affects#Sections to read again]] {level: integration}
  it('prints the sections behind changed code and changed requirements once each', async () => {
    const dir = project({ 'help/signing-out.md': '# Out\n\ndescribes:: [[openspec:auth#Sign-out]]\n', 'help/index.md': '# Index\n\ndescribes:: [[openspec:auth#Sign-out]]\ndescribes:: [[openspec:auth#Token expiry]]\n' });
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toBe('');
    edit(dir, 'src/session.ts', 'days > 30', 'days > 14');
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toBe(`help/index#Index\n${GUIDE_ID}\n`);
    edit(dir, SPEC_FILE, 'end the session', 'end every session');
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toBe(`help/index#Index\nhelp/signing-out#Out\n${GUIDE_ID}\n`);
    expect((await impact(dir)).documentation.map((d) => [d.id, d.requirement, d.via])).toContainEqual([GUIDE_ID, 'openspec:auth#Token expiry', 'code']);
    // Code that is gone was code of the requirement too.
    rmSync(join(dir, 'src'), { recursive: true });
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toContain(GUIDE_ID);
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs', '--tests')).code).toBe(2);
  });

  // @lat: [[tests/docs-trace#Documentation removed]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation a change affects#Documentation removed]] {level: integration}
  it('lists documentation the change removed, not a section that moved', async () => {
    const dir = project({ 'help/signing-in.md': '# Help\n\ndescribes:: [[openspec:auth#Token expiry]]\n' });
    edit(dir, 'lat.md/guide.md', '## Staying signed in', '## Sessions');
    expect((await impact(dir)).lost).toEqual([]);
    write(dir, { 'lat.md/guide.md': '# Guide\n\nHow to use the product.\n' });
    expect((await impact(dir)).lost).toMatchObject([{ type: 'describes', file: 'lat.md/guide.md', target: 'openspec:auth#Token expiry', nowUncovered: false }]);
    rmSync(join(dir, 'help/signing-in.md'));
    expect((await impact(dir)).lost.map((l) => [l.file, l.nowUncovered])).toEqual([['help/signing-in.md', true], ['lat.md/guide.md', true]]);
    expect((await tg(dir, 'impact', '--since', 'HEAD')).out).toContain('now undocumented');
  });
});

describe('Confirm command', () => {
  // @lat: [[tests/docs-trace#Confirmed after reading]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Confirmed after reading]] {level: integration}
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Already confirmed]] {level: integration}
  it('writes the current fingerprints beside the other properties and clears the finding', async () => {
    const dir = project({ 'lat.md/guide.md': GUIDE.replace(EDGE, `${EDGE} {confidence: partial, note: "see [[guide]]"}`) });
    await confirm(dir);
    const first = read(dir, 'lat.md/guide.md');
    expect(first).toMatch(/\{confidence: partial, note: "see \[\[guide\]\]", reviewed: "fp:[0-9a-f]{12}", reviewed_code: "fp:[0-9a-f]{12}"\}/);
    const again = await tg(dir, 'confirm', GUIDE_ID, '--write');
    expect([again.code, again.out]).toEqual([0, `${GUIDE_ID} is already confirmed against openspec:auth#Token expiry; nothing to write.\n`]);
    edit(dir, SPEC_FILE, '30 days', '14 days');
    edit(dir, 'src/session.ts', 'days > 30', 'days > 14');
    expect((await codes(dir)).sort()).toEqual(['doc-code-changed', 'doc-requirement-changed']);
    await confirm(dir);
    expect(await codes(dir)).toEqual([]);
    expect(read(dir, 'lat.md/guide.md').replace(new RegExp(FP, 'g'), '')).toBe(first.replace(new RegExp(FP, 'g'), ''));
    expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
  });

  // @lat: [[tests/docs-trace#Dry run]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Dry run]] {level: integration}
  it('prints a diff and a base without --write, and refuses a stale base', async () => {
    const dir = project({ 'help/signing-in.md': '# Help\n\ndescribes:: [[openspec:auth#Token expiry]]\n' });
    const r = await tg(dir, 'confirm', 'help/signing-in.md');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/\+describes:: \[\[openspec:auth#Token expiry\]\] \{reviewed: "fp:/);
    expect(r.out).toContain('Dry run: nothing written.');
    expect(read(dir, 'help/signing-in.md')).not.toContain('reviewed');
    expect((await tg(dir, 'confirm', 'help/signing-in.md', '--write', '--base', 'x')).code).toBe(1);
    const base = /^base \S+ (\w+)/m.exec(r.out)![1]!;
    expect((await tg(dir, 'confirm', 'help/signing-in.md', '--write', '--base', base)).code).toBe(0);
    expect(read(dir, 'help/signing-in.md')).toContain('reviewed_code');
  });

  // @lat: [[tests/docs-trace#One of several requirements]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#One of several requirements]] {level: integration}
  it('confirms the named requirement alone', async () => {
    const dir = project({ 'lat.md/guide.md': GUIDE.replace(EDGE, `${EDGE}\n- describes:: [[openspec:auth#Sign-out]]`) });
    await confirm(dir, 'openspec:auth#sign-out');
    expect(read(dir, 'lat.md/guide.md')).toContain(`${EDGE}\n`);
    expect(read(dir, 'lat.md/guide.md')).toContain('- describes:: [[openspec:auth#Sign-out]] {reviewed');
  });

  // @lat: [[tests/docs-trace#Edge in a comment]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Edge in a comment]] {level: integration}
  it('writes the fingerprints inside a comment, and takes the path of a note', async () => {
    const dir = project({ 'help/guide.md': `# Guide\n\n## Sign in\n\n<!-- ${TG} describes:: [[openspec:auth#Token expiry]] {confidence: partial} -->\n` });
    expect((await tg(dir, 'confirm', 'help/guide.md', '--write')).code).toBe(0);
    expect(read(dir, 'help/guide.md')).toMatch(/^<!-- @tg: describes:: \[\[openspec:auth#Token expiry\]\] \{confidence: partial, reviewed: "fp:\w+", reviewed_code: "fp:\w+"\} -->$/m);
    write(dir, { 'help/guide.md': `# Guide\n\n## Sign in\n\n<!-- ${TG}\ndescribes:: [[openspec:auth#Token expiry]]\ndescribes:: [[openspec:auth#Sign-out]] -->\n` });
    expect((await tg(dir, 'confirm', 'help/guide.md', '--write')).code).toBe(0);
    expect(read(dir, 'help/guide.md')).toMatch(/Sign-out\]\] \{reviewed: "fp:\w+", reviewed_code: "fp:\w+"\} -->\n$/);
  });

  // @lat: [[tests/docs-trace#Edge in an MDX page]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Edge in an MDX page]] {level: integration}
  it('writes what MDX can build in an MDX page', async () => {
    const line = '- describes:: [[openspec:auth#Token expiry]]';
    const config = { '.tg/config.json': '{"docs": ["help/*.mdx"]}\n' };
    const dir = project({ ...config, 'help/a.mdx': `# A\n\n## Line\n\n${line} \\{confidence: partial\\}\n\n## Comment\n\nText.\n\n{/* ${TG} describes:: [[openspec:auth#Token expiry]] */}\n\n## Long\n\nText.\n\n{/* ${TG}\ndescribes:: [[openspec:auth#Token expiry]] {confidence: partial}\n*/}\n` });
    for (const s of ['Line', 'Comment', 'Long']) expect((await tg(dir, 'confirm', `help/a.mdx#A#${s}`, '--write')).err).toBe('');
    const text = read(dir, 'help/a.mdx');
    const fps = 'reviewed: "fp:\\w+", reviewed_code: "fp:\\w+"';
    expect(text).toMatch(new RegExp(`^- describes:: \\[\\[.*\\]\\] \\\\\\{confidence: partial, ${fps}\\\\\\}$`, 'm'));
    expect(text).toMatch(new RegExp(`^\\{/\\* @tg: describes:: \\[\\[.*\\]\\] \\{${fps}\\} \\*/\\}$`, 'm'));
    expect(text).toMatch(new RegExp(`^describes:: \\[\\[.*\\]\\] \\{confidence: partial, ${fps}\\}$`, 'm'));
    expect((await tg(dir, 'check')).code).toBe(0);
    expect((await tg(dir, 'drift')).out).not.toContain('help/a.mdx');
    expect((await tg(dir, 'confirm', 'help/a.mdx#A#Line')).out).toContain('already confirmed');
    write(dir, { 'help/a.mdx': `# A\n\n${line} {confidence: partial}\n` });
    const bad = await tg(dir, 'confirm', 'help/a.mdx');
    expect([bad.code, bad.err]).toEqual([2, expect.stringContaining('its braces as')]);
  });

  // @lat: [[tests/docs-trace#Nothing to confirm]]
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Several links on one line]] {level: integration}
  // @tg: verifies:: [[openspec:tg-write#Confirm command#Nothing to confirm]] {level: integration}
  it('exits 2 for a line with several links, a source without an edge and a missing requirement', async () => {
    const both = GUIDE.replace(EDGE, `${EDGE}, [[openspec:auth#Sign-out]]`);
    const dir = project({ 'lat.md/guide.md': both });
    const fails = async (says: string, ...args: string[]) => {
      const r = await tg(dir, 'confirm', '--write', ...args);
      expect([r.code, r.out]).toEqual([2, '']);
      expect(r.err).toContain(says);
    };
    await fails('write each edge on its own line', GUIDE_ID);
    expect(read(dir, 'lat.md/guide.md')).toBe(both);
    await fails('has no describes edge', 'lat.md/lat#Docs');
    await fails('has no describes edge to openspec:auth#Nope', GUIDE_ID, 'openspec:auth#Nope');
    write(dir, { 'lat.md/guide.md': GUIDE.replace('Token expiry', 'Gone') });
    await fails('openspec:auth#Gone does not exist', GUIDE_ID);
    write(dir, { 'help/two.md': `# Two\n\n## A\n\n${EDGE}\n\n## B\n\n${EDGE}\n` });
    await fails('has several sections with a describes edge; confirm each of them: help/two#Two#A, help/two#Two#B', 'help/two.md');
  });
});

describe('Docs tracing for agents', () => {
  // @lat: [[tests/docs-trace#Confirm through MCP]]
  // @tg: verifies:: [[openspec:tg-agent-integration#Docs tracing for agents#Confirm through MCP]] {level: integration}
  it('finds and confirms outdated documentation over MCP', async () => {
    const dir = project();
    await confirm(dir);
    edit(dir, SPEC_FILE, '30 days', '14 days');
    const [client, server] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: 't', version: '0' });
    await createTgMcpServer(dir, { cwd: dir, env: {}, out: () => {}, err: () => {}, interactive: false }).connect(server);
    await c.connect(client);
    const drift = async () => driftSchema.parse((await c.callTool({ name: 'tg_drift', arguments: {} })).structuredContent).findings.filter((f) => f.code.startsWith('doc-'));
    const [f] = await drift();
    const r = await c.callTool({ name: 'tg_confirm', arguments: { section: f!.source, requirement: f!.target, apply: true } });
    expect(r.structuredContent).toMatchObject({ command: 'confirm', applied: true, files: [{ path: 'lat.md/guide.md' }] });
    expect(await drift()).toEqual([]);
    const open = JSON.stringify((await c.callTool({ name: 'tg_trace', arguments: { undocumented: true } })).content);
    expect(open).toContain('Sign-out');
    expect(open).not.toContain('Token expiry');
    await c.close();
  });

  // @lat: [[tests/docs-trace#Skill covers documentation]]
  // @tg: verifies:: [[openspec:tg-agent-integration#Docs tracing for agents#Skill covers documentation]] {level: unit}
  it('tells agents about it in the tg-trace skill', () => {
    const skill = readFileSync(join(__dirname, '../templates/skills/tg-trace/SKILL.md'), 'utf8');
    for (const s of ['describes::', '--undocumented', 'tg impact --since main --docs', 'tg confirm']) expect(skill).toContain(s);
  });
});

describe('User documentation files', () => {
  const page = (id: string) => `# ${id}\n\n${EDGE}\n`;
  const described = async (dir: string) => (JSON.parse((await tg(dir, 'trace', '--json')).out) as { documentedBy: { file: string }[] }[]).flatMap((r) => r.documentedBy.map((d) => d.file));

  // @lat: [[tests/docs-trace#Globs with exclusions]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation files#Globs with exclusions]] {level: integration}
  it('are named by docs globs, where the last match wins', async () => {
    const dir = project({
      '.tg/config.json': '{"docs": ["help", "!help/drafts/**", "help/drafts/ready.md", "lat.md/guide.md"]}\n',
      'help/a.md': page('A'),
      'help/drafts/b.md': page('B'),
      'help/drafts/ready.md': page('Ready'),
    });
    expect(await described(dir)).toEqual(['help/a.md', 'help/drafts/ready.md', 'lat.md/guide.md']);
    // The files outside the docs folder are notes without being listed again.
    expect((await tg(dir, 'locate', 'help/a')).out).toContain('help/a.md');
    write(dir, { '.tg/config.json': '{"docs": ["halp"]}\n' });
    expect((await tg(dir, 'check')).out).toContain('"docs" matches no Markdown or AsciiDoc file: halp');
    write(dir, { '.tg/config.json': '{"docs": ["help"], "notes": ["nowhere"]}\n' });
    expect((await tg(dir, 'check')).out).toContain('"notes" matches no Markdown or AsciiDoc file: nowhere');
    write(dir, { '.tg/config.json': '{"docs": "help"}\n' });
    const bad = await tg(dir, 'check');
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('"docs" must be a list of glob strings');
  });

  // @lat: [[tests/docs-trace#MDX pages]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation files#MDX pages]] {level: integration}
  it('may be MDX pages that an entry names by their extension', async () => {
    const dir = project({
      '.tg/config.json': '{"docs": ["help/**/*.{md,mdx}"]}\n',
      'lat.md/guide.md': '# Guide\n\nText.\n',
      'help/a.mdx': `import { Note } from '../ui';\n\n# A\n\n<Note>\nHi.\n</Note>\n\n## Line\n\n${EDGE}\n\n## Comment\n\n{/* ${TG} {audience: admins} */}\n\nText.\n\n{/* ${TG} describes:: [[openspec:auth#Token expiry]] */}\n\n## Last\n\nText.\n`,
    });
    const r = JSON.parse((await tg(dir, 'trace', '--json')).out) as { documentedBy: { id: string; line: number }[] }[];
    expect(r.flatMap((x) => x.documentedBy.map((d) => `${d.id}:${d.line}`))).toEqual(['help/a.mdx#A#Line:11', 'help/a.mdx#A#Comment:19']);
    const check = await tg(dir, 'check');
    expect([check.code, check.out]).toEqual([0, expect.not.stringContaining('describes')]);
    edit(dir, 'src/session.ts', 'days > 30', 'days > 20');
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out).toMatch(/A#Line[\s\S]*A#Comment/);
    edit(dir, 'openspec/specs/auth/spec.md', 'after 30 days', 'after 20 days');
    commit(dir, '2026-05-01');
    const drift = driftSchema.parse(JSON.parse((await tg(dir, 'drift', '--json')).out)).findings;
    expect(drift.filter((f) => f.code === 'doc-requirement-changed').map((f) => f.source)).toEqual(['help/a.mdx#A#Line', 'help/a.mdx#A#Comment']);
    write(dir, { '.tg/config.json': '{"docs": ["help"]}\n' });
    expect(await described(dir)).toEqual([]);
    expect((await tg(dir, 'check')).out).toContain('"docs" matches no Markdown or AsciiDoc file: help (an MDX file needs an entry that ends in .mdx)');
  });

  // @lat: [[tests/docs-trace#Described elsewhere]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation files#Described elsewhere]] {level: integration}
  it('are the only place a describes edge counts, and tg check says so', async () => {
    const dir = project({ '.tg/config.json': '{"docs": ["help"]}\n', 'help/a.md': '# A\n\nText.\n' });
    expect(await described(dir)).toEqual([]);
    const r = await tg(dir, 'check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/lat\.md\/guide\.md:9.*describes:: \[\[openspec:auth#Token expiry\]\] is not followed, because "docs" in \.tg\/config\.json does not name this file/);
    expect((await tg(dir, 'confirm', GUIDE_ID)).code).toBe(2);
    write(dir, { '.tg/config.json': '{"docs": ["lat.md/guide.md"]}\n' });
    expect((await tg(dir, 'check')).out).not.toContain('is not followed');
  });

  // @lat: [[tests/docs-trace#No documentation named]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Documentation files#No documentation named]] {level: integration}
  it('must be named for --undocumented', async () => {
    const dir = project({ '.tg/config.json': '{}\n' });
    const r = await tg(dir, 'trace', '--undocumented');
    expect(r.code).toBe(2);
    expect(r.err).toContain('"docs" in .tg/config.json');
    expect((await tg(dir, 'trace')).code).toBe(0);
  });
});

describe('Intent and user documentation', () => {
  // @lat: [[tests/docs-trace#Intent taken from documentation]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Intent flows to the documentation#Intent taken from documentation]] {level: integration}
  it('is an error when code or lat.md takes its intent from a page', async () => {
    const dir = project({
      'help/rules.md': '# Rules\n\n- constrains:: [[lat.md/choices#Choices#Cookies]]\n',
      'lat.md/lat.md': '# Docs\n\nIndex.\n\n- [[guide]] — the guide\n- [[choices]] — the choices\n',
      'lat.md/choices.md': '---\ntype: Decision\n---\n# Choices\n\nWhy.\n\n## Cookies\n\nWe use cookies.\n\n- motivated_by:: [[guide#Staying signed in]]\n',
      'src/page.ts': `// ${TG} implements:: [[guide#Staying signed in]]\nexport const page = 1;\n`,
    });
    const r = await tg(dir, 'check', '--json');
    expect(r.code).toBe(1);
    const found = (JSON.parse(r.out) as { findings: { file: string; line: number; message: string }[] }).findings;
    expect(found.filter((f) => f.message.includes('takes intent from user documentation')).map((f) => `${f.file}:${f.line}`).sort()).toEqual(['help/rules.md:3', 'lat.md/choices.md:12', 'src/page.ts:1']);
    expect(found).toHaveLength(3);
  });

  // @lat: [[tests/docs-trace#Documentation that follows]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Intent flows to the documentation#Documentation that follows]] {level: integration}
  it('allows a page to follow intent, plain links and ownership', async () => {
    const dir = project({
      'help/rules.md': `# Rules\n\n${EDGE}\n- motivated_by:: [[choices#Cookies]]\n- owned_by:: [[choices#Cookies]]\n`,
      'lat.md/lat.md': '# Docs\n\nIndex.\n\n- [[guide]] — the guide\n- [[choices]] — the choices\n',
      'lat.md/choices.md': '# Choices\n\nWhy.\n\n## Cookies\n\nWe use cookies, see [[guide#Staying signed in]].\n\n- owns:: [[guide#Staying signed in]]\n',
    });
    const r = await tg(dir, 'check');
    expect([r.code, r.out]).toEqual([0, expect.not.stringContaining('user documentation')]);
  });

  // @lat: [[tests/docs-trace#Documentation edited]]
  // @tg: verifies:: [[openspec:tg-docs-trace#Intent flows to the documentation#Documentation edited]] {level: integration}
  it('is not changed by an edit of a page', async () => {
    const dir = project();
    edit(dir, 'lat.md/guide.md', '30 days.', '30 days on each device.');
    const impact = impactSchema.parse(JSON.parse((await tg(dir, 'impact', '--since', 'HEAD', '--json')).out));
    expect(impact.changedIntent).toEqual([]);
    expect((await tg(dir, 'impact', '--since', 'HEAD', '--docs')).out.trim()).toBe('');
    const found = driftSchema.parse(JSON.parse((await tg(dir, 'drift', '--json')).out)).findings;
    expect(found.filter((f) => f.code.startsWith('stale'))).toEqual([]);
  });
});

describe('Docs ontology', () => {
  // @lat: [[tests/docs-trace#Docs ontology in a project]]
  // @tg: verifies:: [[openspec:ontology-gallery#Docs ontology#Docs ontology in a project]] {level: integration}
  it('accepts describes edges from sections and elements, and reports an unknown confidence or docs value', async () => {
    const dir = project();
    expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
    edit(dir, 'lat.md/guide.md', EDGE, `${EDGE} {confidence: most}`);
    const r = await tg(dir, 'ontology', 'check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('confidence');
    edit(dir, 'lat.md/guide.md', ' {confidence: most}', '');
    edit(dir, SPEC_FILE, '### Requirement: Sign-out\n', `### Requirement: Sign-out\n<!-- ${TG} {docs: [user-guide]} -->\n`);
    const mark = await tg(dir, 'ontology', 'check');
    expect(mark.code).toBe(1);
    expect(mark.out).toContain('docs');
    edit(dir, SPEC_FILE, '[user-guide]', 'required');
    expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
  });
});
