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
  assert.equal(q.run('prune', '--write', '--push').code, 0);
  assert.deepEqual(q.pushed(), ['prs/two.md']);
  assert.match(q.run('status').out, /two: closed/);
});

test('prune commits only with --commit and pushes only with --push', () => {
  const merged = () => setup({ one: entry('a') }, [{ number: 1, state: 'MERGED', headRefName: 'a' }]);
  for (const [flags, status, subject, pushed] of [
    [[], 'D prs/one.md', 'queue', ['prs/one.md']],
    [['--commit'], '', 'Remove merged: one', ['prs/one.md']],
    [['--push'], '', 'Remove merged: one', []],
    [['--commit', '--push'], '', 'Remove merged: one', []],
  ]) {
    const q = merged();
    const r = q.run('prune', '--write', ...flags);
    assert.equal(r.code, 0, r.out);
    assert.ok(!existsSync(q.entry('one')));
    assert.equal(q.git('status', '--porcelain'), status);
    assert.equal(q.git('log', '-1', '--format=%s'), subject);
    assert.deepEqual(q.pushed(), pushed);
  }
  const q = merged();
  for (const flag of ['--commit', '--push']) {
    const r = q.run('prune', flag);
    assert.equal(r.code, 1);
    assert.match(r.out, /can only be used together with --write/);
    assert.match(q.run('create', 'one', '--write', flag).out, /^Usage/);
  }
  assert.ok(existsSync(q.entry('one')));
  assert.equal(q.upstream().length, 1);
});

test('an earlier merged pull request from a reused branch is not the one of the entry', () => {
  const old = { number: 1, state: 'MERGED', headRefName: 'a', headRefOid: 'older' };
  const q = setup({ one: entry('a') }, [old]);
  assert.match(q.run('prune', '--write').out, /No merged/);
  assert.match(q.run('status').out, /one: not submitted/);
  const recorded = setup({ one: entry('a', 'pr: 1\n') }, [old]);
  assert.match(recorded.run('prune', '--write', '--push').out, /Removed one[\s\S]*has moved since/);
  assert.deepEqual(recorded.pushed(), []);
});

test('a pull request of another fork with the same branch name is ignored', () => {
  const q = setup({ one: entry('a') }, [{ number: 1, state: 'OPEN', headRefName: 'a', headRepositoryOwner: { login: 'someone' } }]);
  assert.match(q.run('status').out, /one: not submitted/);
});

test('based_on adds the header while the other pull request is open', () => {
  const files = { one: entry('a'), two: entry('b', 'based_on: a\n') };
  assert.match(setup(files).run('create', 'two').out, /create that one first/);
  assert.match(setup(files, [{ number: 7, state: 'OPEN', headRefName: 'a' }]).run('create', 'two').out, /\n_Based on #7\._\n---\n\nText of b/);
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
  assert.match(r.out, /Updated \S+\/2\n/);
  assert.match(q.upstream()[1].body, /^Text of b\./);
  for (const i of [0, 2, 3]) assert.deepEqual(q.upstream()[i], before[i]);
  assert.match(setup({ 1: entry('a') }).run('update', '--all').out, /^All open pull requests are up to date\.\n$/);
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
  assert.match(q.upstream()[3].body, /^_Based on #102\._\n---\n\nText of b/);
  q.run('create', '--all', '--write');
  assert.equal(q.upstream().length, 4);
});

test('check reports broken entries', () => {
  for (const [text, message] of [
    ['no settings', /no settings/], [entry('a', 'bse: main\n'), /unknown setting/], ['---\ntitle: x\n---\nText\n', /head is missing/],
    [entry('a').replace('Text', '_Based on #1._\n'), /use based_on/], [entry('claude/upstream-prs'), /branch of this queue/],
  ]) assert.match(setup({ one: text }).run('check').out, message);
  assert.match(setup({ one: entry('a'), two: entry('a') }).run('check').out, /same head/);
});
