import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';

function write(dir: string, files: Record<string, string>): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), t);
  }
}

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-validate-sel-'));
  write(dir, files);
  return dir;
}

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'protocol.file.allow=always', ...args], { cwd, stdio: 'pipe' });

async function tg(cwd: string, ...args: string[]) {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}

/** A note with exactly one finding, so the paths of the findings are the notes that were read. */
const BAD = '---\ntype: [unclosed\n---\n';

/** The notes `tg validate` reads with these options, given that each is `BAD`. */
async function read(cwd: string, ...args: string[]): Promise<string[]> {
  const r = await tg(cwd, 'validate', '--json', '--ignore', 'missing-ontology', ...args);
  expect(r.code, r.err).toBe(0);
  const result = JSON.parse(r.out) as { notes: number; findings: { path: string }[] };
  expect(result.notes).toBe(result.findings.length);
  return result.findings.map((f) => f.path).sort();
}

const bad = (...paths: string[]) => folder(Object.fromEntries(paths.map((p) => [p, BAD])));

describe('tg validate: choosing the notes to read', () => {
  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Default selection]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Default selection]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Default reads everything]]
  it('reads Git-ignored notes and node_modules unless told otherwise', async () => {
    const v = bad('a.md', 'node_modules/x/README.md', '.github/b.md');
    write(v, { '.gitignore': 'node_modules\n' });
    git(v, 'init', '-q');
    expect(await read(v)).toEqual(['a.md', 'node_modules/x/README.md']);
    expect(await read(v, '--no-exclude-gitignore')).toEqual(['a.md', 'node_modules/x/README.md']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Exclude wins]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Exclude wins]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Exclude wins over include]]
  it('lets an exclude win over an include in either order', async () => {
    const v = bad('a.md', 'docs/b.md', 'docs/drafts/c.md');
    expect(await read(v, '--include', 'docs/', '--exclude', 'drafts')).toEqual(['docs/b.md']);
    expect(await read(v, '--exclude', 'drafts', '--include', 'docs/')).toEqual(['docs/b.md']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Include only narrows]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Include only narrows]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Include only narrows]]
  it('brings back neither dot folders nor Git-ignored notes with an include', async () => {
    const v = bad('a.md', 'build/b.md', '.github/c.md');
    write(v, { '.gitignore': 'build\n' });
    git(v, 'init', '-q');
    expect(await read(v, '--include', 'a.md,build,.github', '--exclude-gitignore')).toEqual(['a.md']);
    const r = await tg(v, 'validate', '--include', '.github/**');
    expect(r.code).toBe(2);
    expect(r.err).toContain('dot folders are never read');
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Glob syntax]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Glob syntax]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Globs relative to the vault]]
  it('reads globs as in .gitignore, relative to the vault', async () => {
    const v = bad('a.md', 'README.md', 'docs/README.md', 'pkg/docs/d.md');
    write(v, { 'docs/b.adoc': '////\nCopyright 2024 Someone\n////\n= T\n' });
    const from = (...args: string[]) => read(dirname(v), '--vault', v, ...args);
    expect(await from('--include', 'README.md')).toEqual(['README.md', 'docs/README.md']);
    expect(await from('--include', '/README.md')).toEqual(['README.md']);
    expect(await from('--include', './README.md')).toEqual(['README.md']);
    expect(await from('--include', 'docs')).toEqual(['docs/README.md', 'docs/b.adoc', 'pkg/docs/d.md']);
    expect(await from('--include', 'docs/**')).toEqual(['docs/README.md', 'docs/b.adoc']);
    expect(await from('--exclude', '*.adoc, pkg/')).toEqual(['README.md', 'a.md', 'docs/README.md']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Glob files]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Glob files]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Glob files]]
  it('reads glob files with comments, blank lines and !, found from the working directory', async () => {
    const v = bad('a.md', 'docs/b.md', 'docs/drafts/c.md', 'docs/drafts/keep.md');
    const cwd = folder({
      'in.txt': '# what we publish\r\n\r\ndocs/\r\n!docs/drafts/\r\ndocs/drafts/keep.md\r\n',
      'out.txt': '# not these\n\n*.md\n!docs/\n',
    });
    expect(await read(cwd, '--vault', v, '--include-file', 'in.txt')).toEqual(['docs/b.md', 'docs/drafts/keep.md']);
    expect(await read(cwd, '--vault', v, '--exclude-file', 'out.txt')).toEqual(['docs/b.md', 'docs/drafts/c.md', 'docs/drafts/keep.md']);
    // Both includes count, and a `!` in one list takes nothing back from the other.
    expect(await read(cwd, '--vault', v, '--include-file', 'in.txt', '--include', 'a.md,!docs/b.md')).toEqual(['a.md', 'docs/b.md', 'docs/drafts/keep.md']);
    expect(await read(cwd, '--vault', v, '--exclude-file', 'out.txt', '--exclude', 'drafts')).toEqual(['docs/b.md']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Unusable selection]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Unusable selection]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Include that matches nothing]]
  it('exits 2 when the includes match nothing or a glob file cannot be read', async () => {
    const v = bad('a.md', 'sub/b.md');
    write(v, { 'empty.txt': '# nothing\n' });
    const none = await tg(v, 'validate', '--include', 'dcos/**');
    expect([none.code, none.out]).toEqual([2, '']);
    expect(none.err).toContain('matches --include dcos/**; globs are relative to the vault');
    expect((await tg(v, 'validate', '--include-file', 'empty.txt')).code).toBe(2);
    for (const option of ['--include-file', '--exclude-file']) {
      const missing = await tg(v, 'validate', option, 'nope.txt');
      expect([missing.code, missing.out, missing.err]).toEqual([2, '', `cannot read nope.txt for ${option}: no such file\n`]);
      expect((await tg(v, 'validate', option, 'sub')).err).toBe(`cannot read sub for ${option}: it is a directory\n`);
    }
    // One include that matches is enough, and an exclude may match nothing.
    expect(await read(v, '--include', 'dcos/**,a.md', '--exclude', 'nope')).toEqual(['a.md']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Git rules]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Git rules]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Git-ignored notes left out]]
  it('leaves out what Git ignores in a vault below the repository root', async () => {
    const repo = bad('vault/a.md', 'vault/root.md', 'vault/info.md', 'vault/tracked.md', 'vault/sub/nested.md', 'vault/sub/b.md', 'vault/out/keep.md', 'vault/:(top)x.md', 'vault/mod/ignored.md', 'vault/mod/c.md');
    const mod = join(repo, 'vault/mod');
    write(repo, { '.gitignore': 'root.md\ntracked.md\n/vault/out/\n', 'vault/out/.gitignore': '!keep.md\n', 'vault/sub/.gitignore': 'nested.md\n', 'vault/mod/.gitignore': 'ignored.md\n' });
    git(repo, 'init', '-q');
    write(repo, { '.git/info/exclude': 'info.md\n' });
    git(mod, 'init', '-q');
    git(mod, 'add', '.');
    git(mod, 'commit', '-qm', 'x');
    git(repo, 'add', 'vault/mod');
    git(repo, 'add', '-f', 'vault/tracked.md');
    const kept = [':(top)x.md', 'a.md', 'mod/c.md', 'sub/b.md', 'tracked.md'];
    expect(await read(join(repo, 'vault'), '--exclude-gitignore')).toEqual(kept);
    expect((await tg(join(repo, 'vault'), 'validate', '--exclude-gitignore')).err).not.toContain('cannot ask Git');
    expect(await read(repo, '--vault', 'vault', '--exclude-gitignore')).toEqual(kept);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Outside a Git repository]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Outside a Git repository]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Outside a Git repository]]
  it('warns outside a repository and applies the .gitignore files inside the vault', async () => {
    const v = bad('a.md', 'out/keep.md', 'sub/nested.md', 'sub/b.md', 'sub/deep/nested.md', 'node_modules/x/README.md');
    write(v, { '.gitignore': 'out/\nnode_modules\n', 'out/.gitignore': '!keep.md\n', 'sub/.gitignore': 'nested.md\n', 'sub/deep/.gitignore': '!nested.md\n' });
    expect(await read(v, '--exclude-gitignore')).toEqual(['a.md', 'sub/b.md', 'sub/deep/nested.md']);
    const r = await tg(v, 'validate', '--exclude-gitignore');
    expect(r.err).toMatch(/warning --exclude-gitignore cannot ask Git about .+; only the \.gitignore files inside it apply/);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Link to a left-out note]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Link to a left-out note]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Link to a left-out note]]
  it('reports no finding for a link to a note that was left out', async () => {
    const v = folder({
      'Types/Person.md': '---\nschema:\n  edges: {knows: {target: Person, required: true}}\n---\n',
      'Alice.md': '---\ntype: Person\n---\n\nknows:: [[Bob]]\nknows:: [[old/Carol]]\n',
      'Bob.md': '---\ntype: Person\n---\n',
      'old/Carol.md': '---\ntype: Person\n---\n\nknows:: [[Bob]]\n',
    });
    expect((await tg(v, 'validate', '--strict')).out).toContain('Bob.md: warning missing-edge');
    const r = await tg(v, 'validate', '--strict', '--exclude', 'Bob.md,old');
    expect([r.code, r.out]).toEqual([0, 'No findings in 2 notes.\n']);
  });

  // @tg: verifies:: [[tests/tg-validate#Choosing notes#Schema notes left out]] {level: integration}
  // @lat: [[tests/tg-validate#Choosing notes#Schema notes left out]]
  // @tg: verifies:: [[openspec:tg-validate#Selecting notes#Schema notes left out]]
  it('reports a missing ontology and says why when the schema notes were left out', async () => {
    const v = folder({ 'Types/Person.md': '---\nschema:\n  edges: {}\n---\n', 'docs/a.md': 'A note.\n' });
    const r = await tg(v, 'validate', '--include', 'docs/');
    expect(r.code).toBe(1);
    expect(r.out).toContain('missing-ontology');
    expect(r.err).toContain('left out 1 note in the schema folder Types/');
    const both = await tg(v, 'validate', '--include', 'docs/,/Types/');
    expect([both.code, both.out, both.err]).toEqual([0, 'No findings in 2 notes.\n', '']);
    const ignored = await tg(v, 'validate', '--include', 'docs/', '--ignore', 'missing-ontology');
    expect([ignored.code, ignored.err]).toEqual([0, '']);
  });
});
