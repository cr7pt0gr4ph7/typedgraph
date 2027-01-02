#!/usr/bin/env node
// Submits the pull requests queued in prs/. See README.md.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { styleText } from 'node:util';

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
  sync <name> [--write]    create the pull request, update it when it is open, or remove the entry when it is merged
  sync --all [--write]     prune, then create --all, then update --all
    --no-prune             keep the entries of merged pull requests
    --no-create            open no pull requests
    --no-update            leave open pull requests as they are
  prune [--write]          remove the entries of merged pull requests

Without --write a command only shows what it would do.`;

class Failure extends Error {}
const fail = (message) => { throw new Failure(message); };

// ---- colors -------------------------------------------------------------------------

/** Whether to color a stream: in a terminal, unless NO_COLOR is set. FORCE_COLOR decides alone. */
function colored(stream = process.stdout) {
  const force = process.env.FORCE_COLOR;
  if (force !== undefined) return !['0', 'false'].includes(force);
  return Boolean(stream.isTTY && stream.hasColors());
}

// `colored` decides, because early versions of Node 20 do not check the stream themselves.
const paint = (format, text, stream) => (colored(stream) ? styleText(format, text, { validateStream: false }) : text);

const DONE = 'green'; // changed upstream
const PLAN = 'cyan'; // would change with --write
const NOTICE = 'yellow'; // removed, skipped or to be looked at
const ERROR = 'red';
const MINOR = 'dim'; // git steps, hints and nothing to do
const STATES = { OPEN: 'green', MERGED: 'magenta', CLOSED: 'red' }; // as on GitHub

const say = (format, line) => console.log(paint(format, line));
/** What was done to the pull request at `url`, and which entry it belongs to. */
const done = (verb, url, entry) => console.log(`${paint(DONE, `${verb} ${url}`)} ${paint(MINOR, `(${entry.name}: ${entry.title})`)}`);
const complain = (line) => console.error(paint(ERROR, line, process.stderr));

function exec(cmd, args, input, { cwd = ROOT, ok = [0] } = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', input, maxBuffer: 1 << 26 });
  if (r.error) fail(`cannot run ${cmd}: ${r.error.message}`);
  if (!ok.includes(r.status)) fail(`${cmd} ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

// ---- entries ------------------------------------------------------------------------

/** The value of a setting, without the quotes YAML allows around it. Quotes inside a value are part of it. */
function unquote(value, name) {
  if (/^'([^']|'')*'$/.test(value)) return value.slice(1, -1).replaceAll("''", "'");
  if (!/^"([^"\\]|\\.)*"$/.test(value)) return value;
  try {
    return JSON.parse(value);
  } catch {
    return fail(`prs/${name}.md: cannot read the quoted value ${value}`);
  }
}

function parse(name) {
  const text = readFileSync(join(DIR, `${name}.md`), 'utf8').replaceAll('\r\n', '\n');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? fail(`prs/${name}.md: no settings between --- lines`);
  const entry = { name, base: 'main', description: m[2].trim() };
  for (const line of m[1].split('\n').filter((l) => l.trim())) {
    const at = line.indexOf(':');
    const key = line.slice(0, at).trim();
    if (at < 0 || !KEYS.includes(key)) fail(`prs/${name}.md: unknown setting in "${line}"`);
    entry[key] = unquote(line.slice(at + 1).trim(), name).trim();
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
    if (on.state === 'OPEN') parts.unshift(`_Based on #${on.number}._\n\n---`);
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

function publish(message) {
  exec('git', ['add', '--all', 'prs']);
  exec('git', ['commit', '--quiet', '-m', message]);
  say(MINOR, `Committed "${message}"`);
  exec('git', ['push', '--quiet', 'origin', `HEAD:${branch}`]);
  say(MINOR, `Pushed to ${branch}`);
}

// ---- summary ---------------------------------------------------------------------

const count = (n) => `${n} pull request${n === 1 ? '' : 's'}`;

/** The last line of a command with --all and --write, after a blank one: how many pull requests were created, updated and not. */
function summarize({ created = 0, updated = 0, failed = 0 }) {
  if (!created && !updated && !failed) return;
  let text = created && updated ? `Created ${created} and updated ${count(updated)}` : created ? `Created ${count(created)}` : updated ? `Updated ${count(updated)}` : '';
  if (failed) text = text ? `${text}, ${failed} failed` : `${count(failed)} failed`;
  console.log();
  console.log(`${text}.`);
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

/** Returns the entries that were missing upstream, and how many of them were created and how many failed. */
function createAll(write) {
  if (write) prepare();
  const missing = [];
  let created = 0;
  let failed = 0;
  for (const e of inOrder(entries())) {
    const p = find(e);
    if (!p) missing.push(e);
    else if (p.state === 'CLOSED') say(NOTICE, `Skipped ${e.name}, closed without merging: ${p.url}`);
  }
  for (const e of missing) {
    if (!write) {
      console.log(`${tip(e.head) ? paint(PLAN, `Would open ${e.name}`) : paint(ERROR, `Cannot open ${e.name}`)}: ${e.title}${tip(e.head) ? '' : `  (${e.head} is not in ${fork})`}${e.based_on ? `  (based on ${e.based_on})` : ''}`);
      continue;
    }
    // One that fails does not keep the others from being opened; those based on it fail by themselves.
    try {
      commands.create(e, true);
      created++;
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
      complain(`Not opened: ${error.message}`);
      process.exitCode = 1;
      failed++;
    }
  }
  if (missing.length && !write) say(MINOR, '\nRead a description with "create <name>". Run again with --write to open them.');
  return { missing, created, failed };
}

// ---- update ------------------------------------------------------------------------

/** Shows or, with `write`, makes the change to the open pull request `p`. False when there is nothing to change. `separate` runs before the output. */
function updateOne(entry, p, write, separate = () => {}) {
  const body = description(entry);
  if (p.title === entry.title && same(p.body, body)) return false;
  separate();
  if (write) {
    exec('gh', ['pr', 'edit', String(p.number), '--repo', upstream, '--title', entry.title, '--body-file', '-'], body);
    done('Updated', p.url, entry);
  } else console.log(`${paint(PLAN, `Would update ${p.url}`)}\n\n${diff(`${p.title}\n\n${p.body}`, `${entry.title}\n\n${body}`)}\n`);
  return true;
}

/** `before`: what `createAll` did, when it ran first. Its missing entries get a pull request only with `write`. */
function updateAll(write, before) {
  const opening = before ? before.missing.filter((e) => tip(e.head)) : [];
  let open = 0;
  let changed = 0;
  let failed = 0;
  // Ends the output of createAll with a blank line, once there is something to say here. When nothing was missing,
  // it says so first: only now it is known whether there is something to update.
  let gap = Boolean(before);
  const separate = (none = 'No new entries to submit.') => {
    if (!gap) return;
    gap = false;
    if (!before.missing.length) say(MINOR, none);
    console.log();
  };
  for (const e of entries()) {
    // One that fails does not keep the others from being updated.
    try {
      const p = find(e);
      if (p?.state !== 'OPEN') continue;
      open++;
      if (!write && opening.some((o) => o.head === e.based_on)) {
        separate();
        console.log(`${paint(PLAN, `Would update ${p.url}`)} once ${e.based_on}, which it is based on, has a pull request\n`);
        changed++;
      } else if (updateOne(e, p, write, separate)) changed++;
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
      separate();
      complain(`${write ? 'Not updated' : 'Cannot update'}: ${e.name}: ${error.message}`);
      process.exitCode = 1;
      failed++;
    }
  }
  const total = { created: before?.created, updated: changed, failed: failed + (before?.failed ?? 0) };
  if (write && (total.created || total.updated || total.failed)) return summarize(total);
  if (!changed && !failed) {
    separate('No entries to submit.');
    if (!open) say(MINOR, 'No open pull requests.');
    else console.log(open === 1 ? '1 open pull request is up to date.' : `All ${open} open pull requests are up to date.`);
  }
  if (changed && !write) say(MINOR, 'Run again with --write to replace what is upstream.');
}

// ---- prune -------------------------------------------------------------------------

/** Removes those of these entries whose pull request is merged, or shows them. False when there are none. */
function removeMerged(list, write) {
  const merged = list.map((e) => ({ e, p: find(e) })).filter(({ p }) => p?.state === 'MERGED');
  if (!merged.length) return false;
  for (const { e, p } of merged) {
    if (write) say(NOTICE, `Removed ${e.name}, merged as ${p.url}`);
    else say(PLAN, `Would remove ${e.name}, merged as ${p.url}`);
    const now = tip(e.head);
    if (now && now !== p.headRefOid) say(NOTICE, `  ${e.head} has moved since: check it for commits that are not upstream`);
    if (write) rmSync(join(DIR, `${e.name}.md`));
  }
  if (write) publish(`Remove merged: ${merged.map(({ e }) => e.name).join(', ')}`);
  return true;
}

// ---- commands -----------------------------------------------------------------------

const commands = {
  check() {
    console.log(`${entries().length} entries, no problems`);
  },

  status() {
    const all = entries();
    if (!all.length) say(MINOR, 'The queue is empty.');
    for (const e of all) {
      const p = find(e);
      let text = paint(MINOR, 'not submitted');
      if (p) text = `${paint(STATES[p.state], p.state.toLowerCase())}  ${p.url}`;
      else if (!tip(e.head)) text = paint(ERROR, `not submitted, and ${e.head} is not in the fork`);
      try {
        const body = p?.state === 'MERGED' ? '' : description(e);
        if (p?.state === 'OPEN' && !(p.title === e.title && same(p.body, body))) text += `  ${paint(NOTICE, '(differs from the entry)')}`;
      } catch (error) {
        if (!(error instanceof Failure)) throw error;
        text += `  ${paint(ERROR, `(${error.message})`)}`;
      }
      console.log(`${e.name}: ${text}`);
    }
  },

  create(entry, write) {
    if (!entry) {
      const result = createAll(write);
      if (!result.missing.length) say(MINOR, 'No entries to submit.');
      return summarize(result);
    }
    if (write) { prepare(); entry = parse(entry.name); }
    const old = find(entry);
    if (old) fail(`${entry.name} is ${old.state.toLowerCase()} already: ${old.url}`);
    if (!tip(entry.head)) fail(`${entry.head} is not in ${fork}`);
    const body = description(entry);
    const args = ['pr', 'create', '--repo', upstream, '--head', `${fork.split('/')[0]}:${entry.head}`, '--base', entry.base, '--title', entry.title, '--body-file', '-'];
    if (entry.draft === 'true') args.push('--draft');
    if (!write) {
      say(PLAN, `Would open in ${upstream}, from ${entry.head} into ${entry.base}${entry.draft === 'true' ? ', as a draft' : ''}:`);
      console.log(`\n${entry.title}\n\n${body}`);
      say(MINOR, 'Run again with --write to open it.');
      return;
    }
    const url = exec('gh', args, body).split('\n').at(-1);
    done('Opened', url, entry);
    const number = /\/pull\/(\d+)$/.exec(url)?.[1] ?? fail(`no number in the answer of gh: add "pr:" to prs/${entry.name}.md by hand`);
    const file = join(DIR, `${entry.name}.md`);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n---\r?\n/, (end) => `\npr: ${number}${end}`));
    publish(`Record upstream pull request ${number} of ${entry.name}`);
  },

  update(entry, write) {
    if (!entry) return updateAll(write);
    const p = find(entry);
    if (p?.state !== 'OPEN') fail(`${entry.name} has no open pull request`);
    if (!updateOne(entry, p, write)) say(MINOR, `${p.url} is up to date`);
    else if (!write) say(MINOR, 'Run again with --write to replace what is upstream.');
  },

  sync(entry, write, skip) {
    if (write) prepare();
    if (!entry) {
      const removed = !skip.prune && removeMerged(entries(), write);
      if (skip.create && skip.update) return removed || say(MINOR, 'No merged pull requests to remove.');
      if (removed) console.log();
      if (skip.update) return commands.create(undefined, write);
      return updateAll(write, skip.create ? undefined : createAll(write));
    }
    entry = parse(entry.name);
    const p = find(entry);
    if (p?.state === 'MERGED' && !skip.prune) return removeMerged([entry], write);
    if (!p && skip.create) return say(MINOR, `${entry.name} has no pull request`);
    if (p?.state === 'OPEN' && skip.update) return say(MINOR, `${entry.name} is open: ${p.url}`);
    // create refuses a closed or merged one.
    commands[p?.state === 'OPEN' ? 'update' : 'create'](entry, write);
  },

  prune(_, write) {
    if (write) prepare();
    if (!removeMerged(entries(), write)) say(MINOR, 'No merged pull requests to remove.');
  },
};

const args = process.argv.slice(2);
const write = args.includes('--write');
const NAMED = ['create', 'update', 'sync'];
const all = NAMED.includes(args[0]) && args.includes('--all');
const SKIP = ['--no-prune', '--no-create', '--no-update'];
const skipped = args[0] === 'sync' ? args.filter((a) => SKIP.includes(a)) : [];
const skip = { prune: skipped.includes('--no-prune'), create: skipped.includes('--no-create'), update: skipped.includes('--no-update') };
const [command, name, ...rest] = args.filter((a) => a !== '--write' && !(all && a === '--all') && !skipped.includes(a));
const named = NAMED.includes(command) && !all;
try {
  if (!Object.hasOwn(commands, command ?? '') || rest.length || named !== Boolean(name) || name?.startsWith('-')) fail(USAGE);
  if (skip.prune && skip.create && skip.update) fail(`${SKIP.join(', ')} together leave nothing to do`);
  const entry = named ? entries().find((e) => e.name === name) ?? fail(`no entry prs/${name}.md`) : undefined;
  commands[command](entry, write, skip);
} catch (e) {
  if (!(e instanceof Failure)) throw e;
  if (e.message === USAGE) console.error(USAGE);
  else complain(e.message);
  process.exitCode = 1;
}
