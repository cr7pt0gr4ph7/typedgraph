#!/usr/bin/env node
// Submits the pull requests queued in prs/. See README.md.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = import.meta.dirname;
const DIR = join(ROOT, 'prs');
const { upstream, fork, branch } = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
const KEYS = ['title', 'head', 'base', 'based_on', 'draft', 'pr'];
const FIELDS = 'number,state,title,body,url,headRefName,headRefOid,headRepositoryOwner';
const USAGE = `Usage: node prs.mjs <command>

  check                    check the entries, without network
  status                   show where each entry stands upstream
  create <name> [--write]  open the pull request
  create --all [--write]   open the pull requests of all entries that are not submitted
  update <name> [--write]  set title and description of the open pull request
  update --all [--write]   set title and description of all open pull requests that differ from their entry
  prune [--write]          remove the entries of merged pull requests
    --commit               with --write: also commit the removal
    --push                 with --write: also commit the removal and push it

Without --write a command only shows what it would do.`;

class Failure extends Error {}
const fail = (message) => { throw new Failure(message); };

function exec(cmd, args, input, { cwd = ROOT, ok = [0] } = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', input, maxBuffer: 1 << 26 });
  if (r.error) fail(`cannot run ${cmd}: ${r.error.message}`);
  if (!ok.includes(r.status)) fail(`${cmd} ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

// ---- entries ------------------------------------------------------------------------

function parse(name) {
  const text = readFileSync(join(DIR, `${name}.md`), 'utf8').replaceAll('\r\n', '\n');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? fail(`prs/${name}.md: no settings between --- lines`);
  const entry = { name, base: 'main', description: m[2].trim() };
  for (const line of m[1].split('\n').filter((l) => l.trim())) {
    const at = line.indexOf(':');
    const key = line.slice(0, at).trim();
    if (at < 0 || !KEYS.includes(key)) fail(`prs/${name}.md: unknown setting in "${line}"`);
    entry[key] = line.slice(at + 1).trim();
  }
  for (const key of ['title', 'head', 'description']) if (!entry[key]) fail(`prs/${name}.md: ${key} is missing`);
  if (entry.pr && !/^\d+$/.test(entry.pr)) fail(`prs/${name}.md: pr is not a number`);
  if (entry.draft && !['true', 'false'].includes(entry.draft)) fail(`prs/${name}.md: draft is neither true nor false`);
  if (entry.head === branch) fail(`prs/${name}.md: head is the branch of this queue`);
  if (/^_Based on #/.test(entry.description)) fail(`prs/${name}.md: use based_on instead of writing the header`);
  if (entry.description.includes('By submitting this pull request')) fail(`prs/${name}.md: leave out the footer, it is added`);
  return entry;
}

function entries() {
  const all = readdirSync(DIR).filter((f) => f.endsWith('.md')).sort().map((f) => parse(f.slice(0, -3)));
  const heads = new Map();
  for (const e of all) {
    if (heads.has(e.head)) fail(`prs/${e.name}.md and prs/${heads.get(e.head)}.md have the same head`);
    heads.set(e.head, e.name);
  }
  return all;
}

// ---- upstream -----------------------------------------------------------------------

const view = (number) => JSON.parse(exec('gh', ['pr', 'view', String(number), '--repo', upstream, '--json', FIELDS]));

/** Upstream pull requests from this branch of the fork, newest first. */
function fromBranch(head) {
  const found = JSON.parse(exec('gh', ['pr', 'list', '--repo', upstream, '--head', head, '--state', 'all', '--limit', '100', '--json', FIELDS]));
  return found.filter((p) => p.headRepositoryOwner?.login === fork.split('/')[0]).sort((a, b) => b.number - a.number);
}

function tip(head) {
  const line = exec('git', ['ls-remote', `https://github.com/${fork}`, `refs/heads/${head}`]);
  return line ? line.split(/\s/)[0] : null;
}

/**
 * The pull request of an entry. Without a recorded number, a finished one counts only if it ended at the commit
 * the branch is at now: an earlier pull request from a reused branch is not this entry's.
 */
function find(entry) {
  if (entry.pr) return view(entry.pr);
  const all = fromBranch(entry.head);
  const open = all.find((p) => p.state === 'OPEN');
  if (open || !all.length) return open;
  const now = tip(entry.head);
  return all.find((p) => p.headRefOid === now);
}

function description(entry) {
  const parts = [entry.description, readFileSync(join(ROOT, 'footer.md'), 'utf8').trim()];
  if (entry.based_on) {
    const on = /^\d+$/.test(entry.based_on) ? view(entry.based_on) : basis(entry.based_on);
    if (!on) fail(`${entry.name} is based on ${entry.based_on}, which has no pull request upstream: create that one first`);
    if (on.state === 'CLOSED') fail(`${entry.name} is based on #${on.number}, which was closed without merging`);
    if (on.state === 'OPEN') parts.unshift(`_Based on #${on.number}._\n---`);
  }
  return `${parts.join('\n\n')}\n`;
}

function basis(head) {
  const queued = entries().find((e) => e.head === head);
  if (queued) return find(queued);
  const all = fromBranch(head);
  return all.find((p) => p.state === 'OPEN') ?? all.find((p) => p.state === 'MERGED') ?? all[0];
}

const normal = (text) => text.replaceAll('\r\n', '\n').trim();
const same = (a, b) => normal(a) === normal(b);

/** Whether to color stdout: in a terminal, unless NO_COLOR is set. FORCE_COLOR decides alone. */
function colored() {
  const force = process.env.FORCE_COLOR;
  if (force !== undefined) return !['0', 'false'].includes(force);
  return Boolean(process.stdout.isTTY && process.stdout.hasColors());
}

/** What changes upstream, as a unified diff by git. */
function diff(before, after) {
  const cwd = mkdtempSync(join(tmpdir(), 'prs-diff-'));
  try {
    writeFileSync(join(cwd, 'upstream'), `${normal(before)}\n`);
    writeFileSync(join(cwd, 'entry'), `${normal(after)}\n`);
    const args = ['diff', '--no-index', '--no-ext-diff', '--no-prefix', `--color=${colored() ? 'always' : 'never'}`, 'upstream', 'entry'];
    // git exits with 1 when the files differ. The first two lines, "diff --git" and "index", say nothing here.
    return exec('git', args, undefined, { cwd, ok: [0, 1] }).split('\n').slice(2).join('\n');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

// ---- this branch --------------------------------------------------------------------

/** Called before anything changes upstream, so that recording the result cannot fail on local state. */
function prepare() {
  if (exec('git', ['symbolic-ref', '--short', 'HEAD']) !== branch) fail(`check out ${branch} first`);
  if (exec('git', ['status', '--porcelain'])) fail('the worktree has uncommitted changes: commit them first');
  exec('git', ['pull', '--quiet', '--rebase', 'origin', branch]);
}

function commit(message) {
  exec('git', ['add', '--all', 'prs']);
  exec('git', ['commit', '--quiet', '-m', message]);
}

function push() {
  exec('git', ['push', '--quiet', 'origin', `HEAD:${branch}`]);
}

// ---- create --all ----------------------------------------------------------------

/** Entries with the ones they are based on first. */
function inOrder(all) {
  const done = new Set();
  const visit = (e, path = []) => {
    if (path.includes(e)) fail(`prs/${e.name}.md is based on itself`);
    const on = all.find((o) => o.head === e.based_on);
    if (on) visit(on, [...path, e]);
    done.add(e);
  };
  all.forEach((e) => visit(e));
  return [...done];
}

function createAll(write) {
  if (write) prepare();
  const missing = [];
  for (const e of inOrder(entries())) {
    const p = find(e);
    if (!p) missing.push(e);
    else if (p.state === 'CLOSED') console.log(`Skipped ${e.name}, closed without merging: ${p.url}`);
  }
  if (!missing.length) return console.log('No entries to submit.');
  for (const e of missing) {
    if (!write) {
      console.log(`${tip(e.head) ? 'Would open' : 'Cannot open'} ${e.name}: ${e.title}${tip(e.head) ? '' : `  (${e.head} is not in ${fork})`}${e.based_on ? `  (based on ${e.based_on})` : ''}`);
      continue;
    }
    // One that fails does not keep the others from being opened; those based on it fail by themselves.
    try {
      commands.create(e, true);
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
      console.error(`Not opened: ${error.message}`);
      process.exitCode = 1;
    }
  }
  if (!write) console.log('\nRead a description with "create <name>". Run again with --write to open them.');
}

// ---- update ------------------------------------------------------------------------

/** Shows or, with `write`, makes the change to the open pull request `p`. False when there is nothing to change. */
function updateOne(entry, p, write) {
  const body = description(entry);
  if (p.title === entry.title && same(p.body, body)) return false;
  if (write) {
    exec('gh', ['pr', 'edit', String(p.number), '--repo', upstream, '--title', entry.title, '--body-file', '-'], body);
    console.log(`Updated ${p.url}`);
  } else console.log(`${p.url}\n\n${diff(`${p.title}\n\n${p.body}`, `${entry.title}\n\n${body}`)}\n`);
  return true;
}

function updateAll(write) {
  let changed = 0;
  let failed = 0;
  for (const e of entries()) {
    // One that fails does not keep the others from being updated.
    try {
      const p = find(e);
      if (p?.state === 'OPEN' && updateOne(e, p, write)) changed++;
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
      console.error(`${write ? 'Not updated' : 'Cannot update'}: ${e.name}: ${error.message}`);
      process.exitCode = 1;
      failed++;
    }
  }
  if (!changed && !failed) console.log('All open pull requests are up to date.');
  if (changed && !write) console.log('Run again with --write to replace what is upstream.');
}

// ---- commands -----------------------------------------------------------------------

const commands = {
  check() {
    console.log(`${entries().length} entries, no problems`);
  },

  status() {
    const all = entries();
    if (!all.length) console.log('The queue is empty.');
    for (const e of all) {
      const p = find(e);
      let text = 'not submitted';
      if (p) text = `${p.state.toLowerCase()}  ${p.url}`;
      else if (!tip(e.head)) text = `not submitted, and ${e.head} is not in the fork`;
      try {
        const body = p?.state === 'MERGED' ? '' : description(e);
        if (p?.state === 'OPEN' && !(p.title === e.title && same(p.body, body))) text += '  (differs from the entry)';
      } catch (error) {
        if (!(error instanceof Failure)) throw error;
        text += `  (${error.message})`;
      }
      console.log(`${e.name}: ${text}`);
    }
  },

  create(entry, write) {
    if (!entry) return createAll(write);
    if (write) { prepare(); entry = parse(entry.name); }
    const old = find(entry);
    if (old) fail(`${entry.name} is ${old.state.toLowerCase()} already: ${old.url}`);
    if (!tip(entry.head)) fail(`${entry.head} is not in ${fork}`);
    const body = description(entry);
    const args = ['pr', 'create', '--repo', upstream, '--head', `${fork.split('/')[0]}:${entry.head}`, '--base', entry.base, '--title', entry.title, '--body-file', '-'];
    if (entry.draft === 'true') args.push('--draft');
    if (!write) {
      console.log(`Would open in ${upstream}, from ${entry.head} into ${entry.base}${entry.draft === 'true' ? ', as a draft' : ''}:\n\n${entry.title}\n\n${body}\nRun again with --write to open it.`);
      return;
    }
    const url = exec('gh', args, body).split('\n').at(-1);
    console.log(`Opened ${url}`);
    const number = /\/pull\/(\d+)$/.exec(url)?.[1] ?? fail(`no number in the answer of gh: add "pr:" to prs/${entry.name}.md by hand`);
    const file = join(DIR, `${entry.name}.md`);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n---\r?\n/, (end) => `\npr: ${number}${end}`));
    commit(`Record upstream pull request ${number} of ${entry.name}`);
    push();
  },

  update(entry, write) {
    if (!entry) return updateAll(write);
    const p = find(entry);
    if (p?.state !== 'OPEN') fail(`${entry.name} has no open pull request`);
    if (!updateOne(entry, p, write)) console.log(`${p.url} is up to date`);
    else if (!write) console.log('Run again with --write to replace what is upstream.');
  },

  prune(_, write, flags) {
    if (write) prepare();
    const merged = entries().map((e) => ({ e, p: find(e) })).filter(({ p }) => p?.state === 'MERGED');
    if (!merged.length) return console.log('No merged pull requests to remove.');
    for (const { e, p } of merged) {
      console.log(`${write ? 'Removed' : 'Would remove'} ${e.name}, merged as ${p.url}`);
      const now = tip(e.head);
      if (now && now !== p.headRefOid) console.log(`  ${e.head} has moved since: check it for commits that are not upstream`);
      if (write) rmSync(join(DIR, `${e.name}.md`));
    }
    if (!flags.length) return;
    commit(`Remove merged: ${merged.map(({ e }) => e.name).join(', ')}`);
    console.log('Committed the removal');
    if (!flags.includes('--push')) return;
    push();
    console.log(`Pushed to ${branch}`);
  },
};

const args = process.argv.slice(2);
const write = args.includes('--write');
const all = ['create', 'update'].includes(args[0]) && args.includes('--all');
const flags = args[0] === 'prune' ? args.filter((a) => ['--commit', '--push'].includes(a)) : [];
const [command, name, ...rest] = args.filter((a) => a !== '--write' && !(all && a === '--all') && !flags.includes(a));
const named = ['create', 'update'].includes(command) && !all;
try {
  if (!Object.hasOwn(commands, command ?? '') || rest.length || named !== Boolean(name) || name?.startsWith('-')) fail(USAGE);
  if (flags.length && !write) fail(`${flags.join(' and ')} can only be used together with --write`);
  const entry = named ? entries().find((e) => e.name === name) ?? fail(`no entry prs/${name}.md`) : undefined;
  commands[command](entry, write, flags);
} catch (e) {
  if (!(e instanceof Failure)) throw e;
  console.error(e.message);
  process.exitCode = 1;
}
