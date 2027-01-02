// Runs prs.mjs on a copy of this branch, with local git repositories and a fake gh.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';

const GH = `#!/usr/bin/env node
const fs = require('fs');
const [, verb, ...rest] = process.argv.slice(2);
const opt = (n) => rest[rest.indexOf(n) + 1];
const db = process.env.FAKE_GH;
const all = JSON.parse(fs.readFileSync(db, 'utf8'));
const save = () => fs.writeFileSync(db, JSON.stringify(all));
if (verb === 'list') console.log(JSON.stringify(all.filter((p) => p.headRefName === opt('--head'))));
if (verb === 'view') console.log(JSON.stringify(all.find((p) => p.number === Number(rest[0]))));
if (verb === 'create') {
  const number = 100 + all.length, url = 'https://github.com/Volland/typedgraph/pull/' + number;
  all.push({ number, url, state: 'OPEN', title: opt('--title'), body: fs.readFileSync(0, 'utf8'), headRefName: opt('--head').split(':')[1], headRefOid: 'x', headRepositoryOwner: { login: opt('--head').split(':')[0] }, args: rest });
  save();
  console.log(url);
}
if (verb === 'edit') { Object.assign(all.find((p) => p.number === Number(rest[0])), { title: opt('--title'), body: fs.readFileSync(0, 'utf8') }); save(); }
`;
const NO_CONFIG = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
const ID = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };

/** A clone of the queue with these entries, whose fork has each of `branches` at one commit. */
function setup(files, prs = [], branches = ['a', 'b']) {
  const dir = mkdtempSync(join(tmpdir(), 'prs-'));
  const fork = join(dir, 'remote/cr7pt0gr4ph7/typedgraph');
  const work = join(dir, 'work');
  const env = {
    ...process.env, FORCE_COLOR: '0', ...NO_CONFIG, ...ID, PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}`, FAKE_GH: join(dir, 'gh.json'),
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${join(dir, 'remote')}/.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/',
  };
  const git = (...args) => execFileSync('git', args, { cwd: work, env, encoding: 'utf8' }).trim();
  for (const d of [fork, join(work, 'prs'), join(dir, 'bin')]) mkdirSync(d, { recursive: true });
  for (const f of ['prs.mjs', 'config.json', 'footer.md']) cpSync(join(import.meta.dirname, f), join(work, f));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(work, 'prs', `${name}.md`), text);
  writeFileSync(join(dir, 'bin/gh'), GH);
  chmodSync(join(dir, 'bin/gh'), 0o755);
  execFileSync('git', ['init', '--quiet', '--bare', fork], { env });
  git('init', '--quiet', '-b', 'claude/upstream-prs');
  git('remote', 'add', 'origin', fork);
  git('add', '.');
  git('commit', '--quiet', '-m', 'queue');
  for (const b of ['claude/upstream-prs', ...branches]) git('push', '--quiet', 'origin', `HEAD:refs/heads/${b}`);
  const tip = git('rev-parse', 'HEAD');
  const full = prs.map((p) => ({ title: 't', body: '', url: `https://github.com/Volland/typedgraph/pull/${p.number}`, headRepositoryOwner: { login: 'cr7pt0gr4ph7' }, ...p, headRefOid: p.headRefOid ?? tip }));
  writeFileSync(env.FAKE_GH, JSON.stringify(full));
  return {
    env,
    run(...args) {
      const r = spawnSync(process.execPath, ['prs.mjs', ...args], { cwd: work, env, encoding: 'utf8' });
      return { code: r.status, out: r.stdout + r.stderr };
    },
    entry: (name) => join(work, 'prs', `${name}.md`),
    upstream: () => JSON.parse(readFileSync(env.FAKE_GH, 'utf8')),
    pushed: () => execFileSync('git', ['ls-tree', '-r', '--name-only', 'claude/upstream-prs', 'prs'], { cwd: fork, env, encoding: 'utf8' }).split('\n').filter(Boolean),
    git,
  };
}
const entry = (head, extra = '') => `---\ntitle: feat: ${head} "quoted"\nhead: ${head}\n${extra}---\nText of ${head}.\n`;

test('create shows the pull request, and with --write opens and records it', () => {
  const q = setup({ one: entry('a') });
  assert.match(q.run('create', 'one').out, /feat: a "quoted"[\s\S]*Text of a\.[\s\S]*By submitting/);
  assert.equal(q.upstream().length, 0);
  const r = q.run('create', 'one', '--write');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\nCommitted "Record upstream pull request 100 of one"\nPushed to claude\/upstream-prs\n$/);
  const [p] = q.upstream();
  assert.equal(p.title, 'feat: a "quoted"');
  assert.ok(p.args.includes('cr7pt0gr4ph7:a'));
  assert.match(p.body, /^Text of a\.\n\n---\n\n_By submitting/);
  assert.match(readFileSync(q.entry('one'), 'utf8'), /\npr: 100\n---\nText/);
  assert.equal(q.git('status', '--porcelain'), '');
  assert.match(q.run('status').out, /one: open {2}\S+\/100\n$/);
  assert.equal(q.run('create', 'one', '--write').code, 1);
  assert.equal(q.upstream().length, 1);
});

test('create leaves out quotes around a setting, but not those inside', () => {
  const titled = (title) => `---\ntitle: ${title}\nhead: "a"\n---\nText.\n`;
  const cases = [
    ['"fix(site): say \\"hi\\""', 'fix(site): say "hi"'],
    ["'fix: it''s done'", "fix: it's done"],
    ['"one" and "two"', '"one" and "two"'],
  ];
  for (const [written, title] of cases) {
    const q = setup({ one: titled(written) });
    const r = q.run('create', 'one', '--write');
    assert.equal(r.code, 0, r.out);
    assert.equal(q.upstream()[0].title, title);
  }
  assert.match(setup({ one: titled('"a \\q"') }).run('check').out, /prs\/one\.md: cannot read the quoted value/);
});

test('create opens nothing when the worktree is not clean or the branch is missing', () => {
  const q = setup({ one: entry('a'), gone: entry('nowhere') });
  assert.match(q.run('create', 'gone', '--write').out, /nowhere is not in/);
  writeFileSync(q.entry('one'), entry('a', 'draft: true\n'));
  assert.match(q.run('create', 'one', '--write').out, /uncommitted/);
  assert.equal(q.upstream().length, 0);
});

test('prune removes merged entries only', () => {
  const q = setup({ one: entry('a'), two: entry('b') }, [{ number: 1, state: 'MERGED', headRefName: 'a' }, { number: 2, state: 'CLOSED', headRefName: 'b' }]);
  assert.match(q.run('prune').out, /Would remove one/);
  assert.ok(existsSync(q.entry('one')));
  const r = q.run('prune', '--write');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\nCommitted "Remove merged: one"\nPushed to claude\/upstream-prs\n$/);
  assert.doesNotMatch(q.run('prune', '--write').out, /Committed|Pushed/);
  assert.deepEqual(q.pushed(), ['prs/two.md']);
  assert.match(q.run('status').out, /two: closed/);
});

test('an earlier merged pull request from a reused branch is not the one of the entry', () => {
  const old = { number: 1, state: 'MERGED', headRefName: 'a', headRefOid: 'older' };
  const q = setup({ one: entry('a') }, [old]);
  assert.match(q.run('prune', '--write').out, /No merged/);
  assert.match(q.run('status').out, /one: not submitted/);
  const recorded = setup({ one: entry('a', 'pr: 1\n') }, [old]);
  assert.match(recorded.run('prune', '--write').out, /Removed one[\s\S]*has moved since/);
  assert.deepEqual(recorded.pushed(), []);
});

test('a pull request of another fork with the same branch name is ignored', () => {
  const q = setup({ one: entry('a') }, [{ number: 1, state: 'OPEN', headRefName: 'a', headRepositoryOwner: { login: 'someone' } }]);
  assert.match(q.run('status').out, /one: not submitted/);
});

test('based_on adds the header while the other pull request is open', () => {
  const files = { one: entry('a'), two: entry('b', 'based_on: a\n') };
  assert.match(setup(files).run('create', 'two').out, /create that one first/);
  assert.match(setup(files, [{ number: 7, state: 'OPEN', headRefName: 'a' }]).run('create', 'two').out, /\n_Based on #7\._\n\n---\n\nText of b/);
  assert.doesNotMatch(setup(files, [{ number: 7, state: 'MERGED', headRefName: 'a' }]).run('create', 'two').out, /Based on/);
  assert.match(setup(files, [{ number: 7, state: 'CLOSED', headRefName: 'a' }]).run('status').out, /two: not submitted {2}\(.*closed without merging/);
});

test('update replaces the description only with --write', () => {
  const q = setup({ one: entry('a') }, [{ number: 3, state: 'OPEN', headRefName: 'a', body: 'Edited upstream.' }]);
  assert.match(q.run('status').out, /differs from the entry/);
  assert.match(q.run('update', 'one').out, /\n-Edited upstream\.\n\+Text of a\.\n/);
  assert.equal(q.upstream()[0].body, 'Edited upstream.');
  assert.equal(q.run('update', 'one', '--write').code, 0);
  assert.match(q.upstream()[0].body, /^Text of a\./);
  assert.match(q.run('update', 'one').out, /up to date/);
});

test('update shows only what differs, colored when asked for', () => {
  const q = setup({ one: entry('a') }, [{ number: 3, state: 'OPEN', headRefName: 'a', title: 'feat: a "quoted"', body: 'Old text.' }]);
  q.run('update', 'one', '--write');
  const prs = q.upstream();
  prs[0].body = prs[0].body.replace('Text of a.', 'Old text.').replaceAll('\n', '\r\n');
  writeFileSync(q.env.FAKE_GH, JSON.stringify(prs));
  const plain = q.run('update', 'one').out;
  assert.match(plain, /\/3\n\n--- upstream\n\+\+\+ entry\n@@ .*\n feat: a "quoted"\n \n-Old text\.\n\+Text of a\.\n \n/);
  assert.equal(plain.match(/^[-+](?![-+])/gm).length, 2);
  q.env.FORCE_COLOR = '1';
  const colored = q.run('update', 'one').out;
  assert.match(colored, /\x1b\[31m-Old text\.\x1b\[m\n\x1b\[32m\+/);
  assert.equal(colored.replace(/\x1b\[\d*m/g, '').replace(/\n \n\n/, '\n\n'), plain); // the plain diff ends without the blank line
});

test('update --all updates the open pull requests that differ, and goes on after a failure', () => {
  const files = { 1: entry('a', 'based_on: nowhere\n'), 2: entry('b'), 3: entry('c'), 4: entry('d'), 5: entry('e') };
  const open = (number, headRefName) => ({ number, state: 'OPEN', headRefName, body: 'Old text.' });
  const q = setup(files, [open(1, 'a'), open(2, 'b'), open(3, 'c'), { ...open(4, 'd'), state: 'CLOSED' }]);
  q.run('update', '3', '--write');
  const before = q.upstream();
  const dry = q.run('update', '--all');
  assert.equal(dry.code, 1);
  assert.match(dry.out, /Cannot update: 1: .*create that one first/);
  assert.deepEqual(dry.out.match(/\/pull\/\d+/g), ['/pull/2']);
  assert.match(dry.out, /\n-Old text\.\n\+Text of b\.\n/);
  assert.equal(dry.out.match(/Run again with --write/g).length, 1);
  assert.deepEqual(q.upstream(), before);
  const r = q.run('update', '--all', '--write');
  assert.equal(r.code, 1);
  assert.match(r.out, /Not updated: 1: /);
  assert.match(r.out, /Updated \S+\/2 \(2: feat: b "quoted"\)\n/);
  assert.match(q.upstream()[1].body, /^Text of b\./);
  for (const i of [0, 2, 3]) assert.deepEqual(q.upstream()[i], before[i]);
  assert.match(setup({ 1: entry('a') }).run('update', '--all').out, /^No open pull requests\.\n$/);
  assert.match(q.run('update', '2', '--all').out, /^Usage/);
});

test('create --all opens what is missing, bases first, and goes on after a failure', () => {
  const files = { 1: entry('b', 'based_on: a\n'), 2: entry('a'), 3: entry('nowhere'), 4: entry('c'), 5: entry('d') };
  const q = setup(files, [{ number: 1, state: 'OPEN', headRefName: 'c' }, { number: 2, state: 'CLOSED', headRefName: 'd' }], ['a', 'b', 'c', 'd']);
  const dry = q.run('create', '--all');
  assert.match(dry.out, /Would open 2[\s\S]*Would open 1[\s\S]*Cannot open 3/);
  assert.match(dry.out, /Skipped 5/);
  assert.equal(q.upstream().length, 2);
  const r = q.run('create', '--all', '--write');
  assert.equal(r.code, 1);
  assert.match(r.out, /Not opened: nowhere is not in/);
  assert.deepEqual(q.upstream().slice(2).map((p) => p.headRefName), ['a', 'b']);
  assert.match(q.upstream()[3].body, /^_Based on #102\._\n\n---\n\nText of b/);
  q.run('create', '--all', '--write');
  assert.equal(q.upstream().length, 4);
});

test('sync creates a missing pull request and updates an open one', () => {
  const q = setup({ one: entry('a'), two: entry('b'), done: entry('c') }, [{ number: 1, state: 'OPEN', headRefName: 'b', body: 'Old text.' }, { number: 2, state: 'CLOSED', headRefName: 'c' }], ['a', 'b', 'c']);
  const before = q.upstream();
  assert.match(q.run('sync', 'one').out, /^Would open in/);
  assert.match(q.run('sync', 'two').out, /\n-Old text\.\n\+Text of b\.\n/);
  assert.deepEqual(q.upstream(), before);
  assert.match(q.run('sync', 'one', '--write').out, /^Opened \S+\/102 \(one: feat: a "quoted"\)\n/);
  assert.match(q.run('sync', 'two', '--write').out, /^Updated \S+\/1 \(two: feat: b "quoted"\)\n/);
  assert.match(q.run('sync', 'one', '--write').out, /up to date/);
  const closed = q.run('sync', 'done', '--write');
  assert.equal(closed.code, 1);
  assert.match(closed.out, /done is closed already/);
  assert.equal(q.upstream().length, 3);
  assert.match(q.run('sync').out, /^Usage/);
});

test('sync --all creates what is missing, then updates what differs', () => {
  const files = { 1: entry('a', 'based_on: b\n'), 2: entry('b'), 3: entry('c'), 4: entry('nowhere') };
  const q = setup(files, [{ number: 1, state: 'OPEN', headRefName: 'a', body: 'Old text.' }, { number: 2, state: 'OPEN', headRefName: 'c', body: 'Old text.' }]);
  const before = q.upstream();
  const dry = q.run('sync', '--all');
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /Would open 2[\s\S]*Would update \S+\/1 once b, [\s\S]*-Old text\.\n\+Text of c\./);
  assert.deepEqual(q.upstream(), before);
  const r = q.run('sync', '--all', '--write');
  assert.equal(r.code, 1);
  assert.match(r.out, /Opened \S+\/102 \(2: .*\)\n[\s\S]*Updated \S+\/1 \(1: .*\)\nUpdated \S+\/2 \(3: .*\)\n/);
  assert.match(r.out, /Not opened: nowhere is not in/);
  assert.match(q.upstream()[0].body, /^_Based on #102\._\n\n---\n\nText of a/);
  assert.equal(q.upstream().length, 3);
  const q2 = setup({ 1: entry('a') }, []);
  q2.run('sync', '--all', '--write');
  assert.match(q2.run('sync', '--all', '--write').out, /^No entries to submit\.\n\n1 open pull request is up to date\.\n$/);
  assert.match(q2.run('create', '--all').out, /^No entries to submit\.\n$/);
  writeFileSync(q2.entry('1'), readFileSync(q2.entry('1'), 'utf8').replace('Text of a', 'New text of a'));
  q2.git('commit', '--quiet', '-am', 'edit');
  assert.match(q2.run('sync', '--all').out, /^No new entries to submit\.\n\nWould update \S+\/100\n/);
  assert.match(q2.run('sync', '--all', '--write').out, /^No new entries to submit\.\n\nUpdated \S+\/100 \(1: .*\)\n\nUpdated 1 pull request\.\n$/);
});

test('sync prunes first, and --no-prune, --no-create and --no-update leave out a step', () => {
  const files = { new: entry('a'), open: entry('b'), merged: entry('c') };
  const make = () => setup(files, [{ number: 1, state: 'OPEN', headRefName: 'b', body: 'Old text.' }, { number: 2, state: 'MERGED', headRefName: 'c' }], ['a', 'b', 'c']);
  const did = (q, out) => [!existsSync(q.entry('merged')) && /^Removed merged, /m.test(out), q.upstream().length === 3, q.upstream()[0].body !== 'Old text.'];
  for (const [flags, expected] of [
    [[], [true, true, true]],
    [['--no-prune'], [false, true, true]],
    [['--no-create'], [true, false, true]],
    [['--no-update'], [true, true, false]],
    [['--no-create', '--no-update'], [true, false, false]],
  ]) {
    const q = make();
    const dry = q.run('sync', '--all', ...flags);
    assert.equal(dry.code, 0, dry.out);
    assert.deepEqual([/^Would remove merged/m, /^Would open new/m, /^Would update /m].map((r) => r.test(dry.out)), expected);
    assert.deepEqual(did(q, dry.out), [false, false, false]);
    const r = q.run('sync', '--all', '--write', ...flags);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(did(q, r.out), expected);
    assert.equal(q.pushed().includes('prs/merged.md'), !expected[0]);
    assert.equal(q.git('status', '--porcelain'), '');
  }
  const q = make();
  assert.match(q.run('sync', '--all', '--no-prune', '--no-create', '--no-update').out, /nothing to do/);
  assert.match(q.run('update', '--all', '--no-prune').out, /^Usage/);
  assert.match(q.run('sync', 'new', '--write', '--no-create').out, /^new has no pull request\n$/);
  assert.match(q.run('sync', 'open', '--write', '--no-update').out, /^open is open: \S+\/1\n$/);
  assert.match(q.run('sync', 'merged', '--write', '--no-prune').out, /merged is merged already/);
  assert.deepEqual(did(q, ''), [false, false, false]);
  assert.match(q.run('sync', 'merged', '--write').out, /^Removed merged, /);
  assert.deepEqual(q.pushed(), ['prs/new.md', 'prs/open.md']);
});

test('--all ends with a summary of what was done', () => {
  const open = (number, headRefName) => ({ number, state: 'OPEN', headRefName, body: 'Old text.' });
  const end = (q, ...args) => /(?:^|\n)(\n(?:Created \d|Updated \d|\d+ pull).*)\n/.exec(q.run(...args).out)?.[1];
  const files = { 1: entry('a'), 2: entry('b') };
  assert.equal(end(setup(files, []), 'create', '--all', '--write'), '\nCreated 2 pull requests.');
  assert.equal(end(setup(files, []), 'sync', '--all', '--write'), '\nCreated 2 pull requests.');
  assert.equal(end(setup(files, [open(1, 'a')]), 'sync', '--all', '--write'), '\nCreated 1 and updated 1 pull request.');
  assert.equal(end(setup(files, [open(1, 'a'), open(2, 'b')]), 'update', '--all', '--write'), '\nUpdated 2 pull requests.');
  assert.equal(end(setup({ ...files, 3: entry('nowhere') }, [open(1, 'a')]), 'sync', '--all', '--write'), '\nCreated 1 and updated 1 pull request, 1 failed.');
  assert.equal(end(setup({ 3: entry('nowhere') }, []), 'create', '--all', '--write'), '\n1 pull request failed.');
  for (const args of [['create', '--all', '--write'], ['sync', '--all', '--write'], ['sync', '--all']]) assert.doesNotMatch(setup(files, [open(1, 'a')]).run(...args).out, /\n\n\n(?:Created|Updated|\d|All)|^\n/);
  assert.doesNotMatch(setup(files, [open(1, 'a')]).run('sync', '--all').out, /^(?:Created|Updated) /m);
});

test('each kind of line has its color when asked for', () => {
  const q = setup({ one: entry('a'), two: entry('b'), three: entry('c'), four: entry('nowhere') }, [{ number: 1, state: 'OPEN', headRefName: 'b' }, { number: 2, state: 'MERGED', headRefName: 'c' }], ['a', 'b', 'c']);
  const sgr = (code, text) => new RegExp(`\\x1b\\[${code}m${text}\\x1b\\[\\d+m`);
  const plain = q.run('status').out;
  q.env.FORCE_COLOR = '1';
  const expect = (args, ...parts) => {
    const { out } = q.run(...args);
    for (const [code, text] of parts) assert.match(out, sgr(code, text));
    return out;
  };
  const status = expect(['status'], [32, 'open'], [35, 'merged'], [2, 'not submitted'], [31, 'not submitted, and nowhere .*'], [33, '\\(differs from the entry\\)']);
  assert.equal(status.replace(/\x1b\[\d+m/g, ''), plain);
  expect(['sync', '--all'], [36, 'Would open one'], [31, 'Cannot open four'], [36, 'Would update \\S+'], [2, 'Run again .*']);
  expect(['prune'], [36, 'Would remove three, .*']);
  const git = [[2, 'Committed ".*"'], [2, 'Pushed to \\S+']];
  expect(['sync', '--all', '--write', '--no-prune'], [32, 'Opened \\S+'], [2, '\\(one: feat: a "quoted"\\)'], [32, 'Updated \\S+'], [2, '\\(two: feat: b "quoted"\\)'], [31, 'Not opened: .*'], ...git);
  expect(['prune', '--write'], [33, 'Removed three, merged as \\S+'], ...git);
  expect(['prune'], [2, 'No merged .*']);
  assert.match(q.run('update', '--all').out, /^All 2 open pull requests are up to date\.\n$/);
  expect(['update', 'nope'], [31, 'no entry .*']);
  assert.match(q.run().out, /^Usage/);
});

test('check reports broken entries', () => {
  for (const [text, message] of [
    ['no settings', /no settings/], [entry('a', 'bse: main\n'), /unknown setting/], ['---\ntitle: x\n---\nText\n', /head is missing/],
    [entry('a').replace('Text', '_Based on #1._\n'), /use based_on/], [entry('claude/upstream-prs'), /branch of this queue/],
  ]) assert.match(setup({ one: text }).run('check').out, message);
  assert.match(setup({ one: entry('a'), two: entry('a') }).run('check').out, /same head/);
});
