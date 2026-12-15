import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { run } from '../src/cli.mjs';
import { createFormatter, EMPTY_STYLE_OPTIONS, resolveStyleOption, type StyleKey, type StyleOptions } from '../src/colors.mjs';
import '../src/commands/index.mjs';
import { st, styledMessage } from '@typedgraph/core';
import { useTestTheme } from './support/test-theme.js';
import { driftText } from '../src/commands/drift.mjs';
import type { Drift, DriftFinding } from '../src/drift.mjs';
import { reviewText } from '../src/review-format.mjs';
import type { Review } from '../src/review.mjs';

const SGR = /\x1b\[[0-9;]*m/;

/**
 * An artificial palette: every key these tests look at has a style no other one has, so an assertion fails when
 * output uses the wrong key, and a change to a shipped theme does not break the tests. Keys they do not look at
 * stay plain, from EMPTY_STYLE_OPTIONS.
 */
const TESTED = {
  location: ['blue'],
  diagnosticLocation: ['bgBlue'],
  wikiLink: ['cyan'],
  link: ['bgCyan'],
  commitHash: ['bgGreen'],
  commitRef: ['bgYellow'],
  ticket: ['bgMagenta'],
  date: ['bgRed'],
  suggestion: ['bgWhite'],
  muted: ['dim'],
  sectionName: ['bgGreenBright'],
  cliCommand: ['bgBlueBright'],
  cliFlag: ['bgCyanBright'],
  error: ['red'],
  warning: ['yellow'],
  diagnosticCode: ['magenta'],
  instructions: ['white'],
  edgeTypeRef: ['magentaBright'],
  nodeTypeRef: ['cyanBright'],
  propertyName: ['blueBright'],
  propertyValue: ['greenBright'],
  nodeTypeHeading: ['underline'],
  edgeTypeHeading: ['overlined'],
  propertyHeading: ['italic'],
  attributeHeading: ['strikethrough'],
  elementHeading: ['inverse'],
  edgeHeading: ['doubleunderline'],
  sectionHeading: ['framed'],
} satisfies Partial<Record<StyleKey, string[]>>;
const PALETTE: StyleOptions = { ...EMPTY_STYLE_OPTIONS, ...TESTED };
const F = createFormatter(PALETTE, true);

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-findings-color-'));
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), t);
  }
  return dir;
}

/** Runs tg with output that is not a terminal and FORCE_COLOR set, so color is on unless `--no-color` is passed. */
async function tg(cwd: string, ...args: string[]) {
  let out = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (out += t), env: { FORCE_COLOR: '1' }, interactive: false });
  return { code, out };
}

/** The colored and the plain output of the same command, checking that stripping the colors gives the plain text. */
async function both(cwd: string, ...args: string[]) {
  const colored = await tg(cwd, ...args);
  const plain = await tg(cwd, ...args, '--no-color');
  expect(plain.out).not.toMatch(SGR);
  expect(colored.out).toMatch(SGR);
  expect(stripVTControlCharacters(colored.out)).toBe(plain.out);
  expect(colored.code).toBe(plain.code);
  return colored;
}

// Commands take their styles from the default theme: the palette stands in for it during each test.
useTestTheme(PALETTE);
beforeEach(() => {
  // node:util styleText checks vitest's own stdout, which is not a terminal, so it needs FORCE_COLOR in the process too.
  vi.stubEnv('FORCE_COLOR', '1');
  vi.stubEnv('NO_COLOR', undefined);
});
afterEach(() => void vi.unstubAllEnvs());

it('uses a palette in which every tested key looks different', () => {
  const styles = Object.keys(TESTED).map((k) => resolveStyleOption(PALETTE, k as StyleKey).join(' '));
  expect(new Set(styles).size).toBe(styles.length);
  expect(styles.every(Boolean)).toBe(true);
});

// @lat: [[tests/cli-core#Colored findings#Colored ontology check]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored ontology check]] {level: unit}
it('colors locations, edge, type and property names, values and the count of ontology check', async () => {
  const dir = folder({ 'lat.md/lat.md': '# Project\n\nIndex.\n\n- [[dec]] — decisions\n- [[rules]] — constraints\n' });
  expect(await run(['init', '--agent', 'claude'], { cwd: dir, out: () => {}, err: () => {}, env: {}, interactive: false })).toBe(0);
  writeFileSync(join(dir, 'lat.md/dec.md'), '---\ntype: Decision\n---\n# Dec\n\nIntro.\n\n## A\n\nA.\n\n- motivatedBy:: [[dec#B]]\n- supersedes:: [[dec#B]] {ticket: "X-1"}\n\n## B\n\nB.\n');
  writeFileSync(join(dir, 'lat.md/rules.md'), '---\ntype: Concept\n---\n# Rules\n\nIntro.\n\n## Limit\n\nL.\n\n- constrains:: [[dec#A]] {strength: medium}\n');
  const r = await both(dir, 'ontology', 'check');
  expect(r.code).toBe(1);
  expect(r.out).toContain(`- ${F.diagnosticLocation('lat.md/dec.md:12')}: edge type '${F.edgeTypeRef('motivatedBy')}' is not in the ontology; did you mean '${F.edgeTypeRef('motivated_by')}'?`);
  expect(r.out).toContain(`'${F.edgeTypeRef('supersedes')}' declares no property '${F.propertyName('ticket')}' (declared: ${F.propertyName('since')}, ${F.propertyName('reason')})`);
  expect(r.out).toContain(`'${F.edgeTypeRef('constrains')}' starts at ${F.nodeTypeRef('Constraint')}, not ${F.nodeTypeRef('Concept')}`);
  expect(r.out).toContain(`'${F.edgeTypeRef('constrains')}' property '${F.propertyName('strength')}' is ${F.propertyValue('medium')}; allowed: ${F.propertyValue('must')}, ${F.propertyValue('should')}`);
  expect(r.out).toContain(`${F.error('4 findings.')} ${F.instructions('Run tg ontology to see the declared types and edges.')}`);
  // JSON keeps its shape: plain messages, no styled parts.
  const json = JSON.parse((await tg(dir, 'ontology', 'check', '--json')).out) as { findings: Record<string, unknown>[] };
  expect(json.findings.every((f) => !('messageParts' in f) && typeof f.message === 'string')).toBe(true);
});

// @lat: [[tests/cli-core#Colored findings#Colored OKF check]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored OKF check]] {level: unit}
it('colors locations, paths, property names and the error and warning counts of okf check', async () => {
  const dir = folder({ 'a.md': '# No frontmatter\n', 'b.md': '---\ntype: T\n---\n# B\n\nSee [x](missing.md).\n' });
  const r = await both(dir, 'okf', 'check');
  expect(r.code).toBe(1);
  expect(r.out).toContain(`- ${F.diagnosticLocation('a.md:1')}: concept has no YAML frontmatter block`);
  expect(r.out).toContain(`${F.warning('2 warnings')} (consumers must tolerate these):`);
  expect(r.out).toContain(`  ${F.diagnosticLocation('b.md:6')}: link to ${F.location('missing.md')} does not resolve in the bundle`);
  expect(r.out).toContain(`no ${F.propertyName('description')}; index files and search snippets use it`);
  expect(r.out).toContain(F.error('1 conformance error'));
});

// @lat: [[tests/cli-core#Colored findings#Colored validate]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored validate]] {level: unit}
it('colors severities, codes, the names in messages and the summary of validate', async () => {
  const dir = folder({
    'Types/Person.md': '---\nschema:\n  properties: {email: {required: true}, level: {values: [junior, senior]}}\n  edges: {knows: {target: Person}}\n---\n',
    'Types/Thing.md': '---\nschema:\n  edges: 5\n---\n',
    'Types/Robot.md': '---\nschema:\n  is: Machine\n---\n',
    'Bob.md': '---\ntype: Person\nlevel: lead\n---\n- knows:: [[Thing]]\n- likes:: [[Thing]]\n',
    'Thing.md': '---\ntype: Thing\n---\n',
  });
  const r = await both(dir, 'validate');
  expect(r.code).toBe(1);
  expect(r.out).toContain(`${F.diagnosticLocation('Types/Thing.md')}: ${F.error('error')} ${F.diagnosticCode('invalid-declaration')}: \`${F.propertyName('edges')}\` must be a list or a mapping of edge types`);
  expect(r.out).toContain(`${F.diagnosticLocation('Bob.md')}: ${F.warning('warning')} ${F.diagnosticCode('missing-property')}: Missing required property '${F.propertyName('email')}' for type ${F.nodeTypeRef('Person')}`);
  expect(r.out).toContain(`Property '${F.propertyName('level')}' value '${F.propertyValue('lead')}' is not one of: ${F.propertyValue('junior')}, ${F.propertyValue('senior')}`);
  expect(r.out).toContain(`Edge '${F.edgeTypeRef('knows')}' expects target type ${F.nodeTypeRef('Person')}, found ${F.nodeTypeRef('Thing')}`);
  expect(r.out).toContain(`Edge type '${F.edgeTypeRef('likes')}' is not allowed for ${F.nodeTypeRef('Person')} (allowed: ${F.edgeTypeRef('knows')})`);
  expect(r.out).toContain(`Type '${F.nodeTypeRef('Robot')}': \`${F.propertyName('is')}\` names '${F.nodeTypeRef('Machine')}', which is not a declared type; ignored`);
  expect(r.out).toContain(F.error('2 errors and 4 warnings in 5 notes.'));
  // JSON keeps its shape: plain messages, no styled parts.
  const json = JSON.parse((await tg(dir, 'validate', '--json')).out) as { findings: Record<string, unknown>[] };
  expect(json.findings.every((f) => !('messageParts' in f) && typeof f.message === 'string')).toBe(true);
});

const driftFinding = (f: Partial<DriftFinding>): DriftFinding => ({
  code: 'stale-doc', severity: 'warning', message: 'm', file: null, line: null, source: 's', target: 't', sourceCommit: null,
  targetCommit: null, fingerprint: null, suggestion: null, ticket: null, until: null, supersededBy: [], ...f,
});
const driftRun = (findings: DriftFinding[]): Drift => ({
  version: 1, asOf: '2026-12-14', base: null, history: 'full', skipped: 0,
  checked: { implements: 2, docLinks: 1, contradictions: 1 },
  counts: { error: findings.filter((f) => f.severity === 'error').length, warning: findings.filter((f) => f.severity === 'warning').length },
  findings,
});

// @lat: [[tests/cli-core#Colored findings#Colored drift]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored drift]] {level: unit}
it('lays out and colors drift findings and its count line as validate does', () => {
  const plainFmt = createFormatter(PALETTE, false);
  const r = driftRun([
    driftFinding({ code: 'contradiction-expired', severity: 'error', message: 'past [[dec#A]] deadline', file: 'lat.md/dec.md', line: 4 }),
    driftFinding({ message: 'docs older', file: 'src/a.ts', line: null }),
  ]);
  const out = driftText(F, r);
  expect(out).toContain(`${F.diagnosticLocation('lat.md/dec.md:4')}: ${F.error('error')} ${F.diagnosticCode('contradiction-expired')}: past ${F.wikiLink('[[dec#A]]')} deadline`);
  expect(out).toContain(`${F.diagnosticLocation('src/a.ts')}: ${F.warning('warning')} ${F.diagnosticCode('stale-doc')}: docs older`);
  expect(driftText(F, driftRun([driftFinding({ message: 'no file' })]))).toContain(`${F.warning('warning')} ${F.diagnosticCode('stale-doc')}: no file`);
  expect(out).toContain(F.error('1 error, 1 warning: 2 implements edges, 1 doc link and 1 deadline checked.'));
  expect(stripVTControlCharacters(out)).toBe(driftText(plainFmt, r));
  expect(driftText(F, driftRun([driftFinding({})]))).toContain(F.warning('0 errors, 1 warning: 2 implements edges, 1 doc link and 1 deadline checked.'));
});

// @lat: [[tests/cli-core#Colored findings#Colored drift messages]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored drift messages]] {level: unit}
it('styles the sections, commits, tickets, dates and suggested marker of drift findings with their own keys', () => {
  const stale = driftFinding({
    code: 'stale-intent', file: 'src/a.ts', line: 1, suggestion: '@tg: implements:: [[dec#A]] {reviewed: "fp:0123456789ab"}',
    ...styledMessage(st`${st.link('src/a.ts#f')} changed in ${st.commit('abc1234')} after ${st.link('dec#A')} (${st.branch('working tree')})`),
  });
  const expired = driftFinding({
    code: 'contradiction-expired', severity: 'error', file: 'lat.md/dec.md', line: 4,
    ...styledMessage(st`the contradiction with ${st.link('dec#B')} (${st.ticket('PLAT-481')}) was due to be gone by ${st.date('2025-Q4')}, which ended ${st.date('2025-12-31')}`),
  });
  const r = driftRun([expired, stale]);
  const out = driftText(F, r);
  expect(out).toContain(`${F.diagnosticCode('stale-intent')}: ${F.link('src/a.ts#f')} changed in ${F.commitHash('abc1234')} after ${F.link('dec#A')} (${F.commitRef('working tree')})`);
  expect(out).toContain(`  ${F.muted('once re-read:')} ${F.suggestion(stale.suggestion!)}`);
  expect(out).toContain(`the contradiction with ${F.link('dec#B')} (${F.ticket('PLAT-481')}) was due to be gone by ${F.date('2025-Q4')}, which ended ${F.date('2025-12-31')}`);
  expect(stripVTControlCharacters(out)).toBe(driftText(createFormatter(PALETTE, false), r));
});

// @lat: [[tests/cli-core#Colored findings#Colored review]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored review]] {level: unit}
it('lays out and colors review findings as validate does and its verdict by the worst severity', () => {
  const base = {
    version: 1, base: 'abcdef0123', head: null, asOf: '2026-12-14', approvers: null, touched: [], constraints: [], lost: [], tests: [],
    docEdges: { added: [], removed: [] }, proposed: [], traceGaps: [], projectGaps: 0, skipped: 0,
  } as unknown as Review;
  const warn = { ...base, blocking: false, counts: { error: 0, warning: 1 }, findings: [{ code: 'decided-by-no-handle', severity: 'warning', message: 'no login', file: 'lat.md/d.md', line: 3, source: 's', target: 't' }] } as Review;
  const out = reviewText(F, warn);
  expect(out).toContain(`${F.diagnosticLocation('lat.md/d.md:3')}: ${F.warning('warning')} ${F.diagnosticCode('decided-by-no-handle')}: no login`);
  expect(out).toContain(`${F.warning('Nothing blocks')}, 1 warning since`);
  expect(stripVTControlCharacters(out)).toBe(reviewText(createFormatter(PALETTE, false), warn));
});

// @lat: [[tests/cli-core#Colored findings#Colored write findings]]
// @tg: verifies:: [[openspec:tg-cli#Colored findings#Colored write findings]] {level: unit}
it('colors the names in the findings of tg record and tg link, its own and those of the checks it runs', async () => {
  const dir = folder({ 'lat.md/lat.md': '# Project\n\nIndex.\n\n- [[decisions]] — decisions\n' });
  expect(await run(['init', '--agent', 'claude'], { cwd: dir, out: () => {}, err: () => {}, env: {}, interactive: false })).toBe(0);
  writeFileSync(join(dir, 'lat.md/decisions.md'), '---\ntype: Decision\n---\n# Decisions\n\nChoices.\n\n## Tokens\n\nShort.\n\n## Gateway\n\nStateless.\n');
  const unknown = await both(dir, 'record', 'Widget', '--title', 'W', '--summary', 'S.', '--file', 'lat.md/widgets.md');
  expect(unknown.out).toContain(`type '${F.nodeTypeRef('Widget')}' is not in the ontology; run ${F.cliCommand('tg ontology')} to see the declared types`);
  const twice = await both(dir, 'record', 'Decision', '--title', 'Tokens', '--summary', 'Again.');
  expect(twice.out).toContain(`${F.location('lat.md/decisions.md')} already has a section titled '${F.sectionName('Tokens')}'`);
  const edge = await both(dir, 'link', 'decisions#Gateway', 'motivatedBy', 'decisions#Tokens');
  expect(edge.out).toContain(`edge type '${F.edgeTypeRef('motivatedBy')}' is not in the ontology; did you mean '${F.edgeTypeRef('motivated_by')}'?`);
});

// @lat: [[tests/cli-core#Colored ontology listing#Heading keys]]
// @tg: verifies:: [[openspec:tg-cli#Colored ontology listing#Heading keys]] {level: unit}
it('styles each heading and label of the tg ontology listing with its own style key', async () => {
  const dir = folder({
    'lat.md/lat.md': '# Project\n\nIndex.\n',
    'Types/record-types.md': [
      '---', 'tgs: "0.4"', 'schemas:', '  Record:', '    description: A record.', '    properties: {title: text}', '    edges: {cites_record: Record}',
      '    sections:', '      Summary: What it says.', '    elements:', '      note:', '        description: A note.', '        attributes: {id: text}',
      'edgeTypes:', '  cites_record:', '    description: Cites another record.', '    from: [Record]', '    to: [Record]',
      '    properties: {page: {type: text, description: Where in it.}}', '---', '',
    ].join('\n'),
  });
  const r = await both(dir, 'ontology');
  expect(r.code).toBe(0);
  expect(r.out).toContain(`\n${F.nodeTypeHeading('Types')}\n`);
  expect(r.out).toContain(`\n${F.edgeTypeHeading('Edge types')}\n`);
  expect(r.out).toContain(`    ${F.propertyHeading('properties:')} `);
  expect(r.out).toContain(`    ${F.propertyHeading('properties:')}\n`);
  expect(r.out).toContain(`    ${F.edgeHeading('edges:')} `);
  expect(r.out).toContain(`    ${F.sectionHeading('sections:')}\n`);
  expect(r.out).toContain(`    ${F.elementHeading('elements:')}\n`);
  expect(r.out).toContain(`${F.attributeHeading('attributes:')}`);
});
