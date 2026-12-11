import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { run, type Io } from '../src/cli.mjs';
import { globalRegistry } from '../src/cli/registry.mjs';
import '../src/commands/index.mjs';

/** Runs `tg <argv>` in an empty folder; returns the exit code, stdout and stderr. */
async function tg(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  const outs: string[] = [];
  const errs: string[] = [];
  const io: Io = { cwd: mkdtempSync(join(tmpdir(), 'tg-grouped-')), out: (t) => void outs.push(t), err: (t) => void errs.push(t), env: {}, interactive: false };
  const code = await run(argv, io);
  return { code, out: outs.join(''), err: errs.join('') };
}

/** Every former top-level name of a grouped command, with the path it now stands for. */
const FORMER: [string, string[]][] = [
  ['context', ['requirements', 'context']],
  ['drift', ['requirements', 'drift']],
  ['impact', ['requirements', 'impact']],
  ['review', ['requirements', 'review']],
  ['trace', ['requirements', 'trace']],
  ['section', ['sections', 'show']],
  ['record', ['sections', 'add']],
  ['link', ['sections', 'link']],
  ['expand', ['sections', 'expand']],
  ['locate', ['sections', 'locate']],
  ['refs', ['sections', 'refs']],
  ['reindex', ['sections', 'reindex']],
  ['search', ['sections', 'search']],
];

describe('grouped commands', () => {
  // @lat: [[tests/cli-core#Sub-command dispatch#Grouped commands#Former names]]
  // @tg: verifies:: [[openspec:tg-cli#Grouped commands#Former names]] {level: unit}
  it.each(FORMER)('tg %s stands for tg %s', async (former, path) => {
    expect(globalRegistry.find(former)).toBeUndefined();
    expect(globalRegistry.globalAlias(former)).toEqual(path);
    const byAlias = await tg(former, '--help');
    expect(byAlias.code).toBe(0);
    expect(byAlias.out).toBe((await tg(...path, '--help')).out);
    expect(byAlias.out).toContain(`Usage: tg ${path.join(' ')}`);
    expect(byAlias.out).toMatch(new RegExp(`\\nAliases: tg ${former}\\n`));
  });

  // @lat: [[tests/cli-core#Sub-command dispatch#Grouped commands#Parent aliases]]
  // @tg: verifies:: [[openspec:tg-cli#Grouped commands#Parent aliases]] {level: unit}
  it('selects the parents by their aliases', async () => {
    const impact = (await tg('requirements', 'impact', '--help')).out;
    expect((await tg('req', 'impact', '--help')).out).toBe(impact);
    expect((await tg('requirement', 'impact', '--help')).out).toBe(impact);
    expect((await tg('sec', 'show', '--help')).out).toBe((await tg('sections', 'show', '--help')).out);
    const usage = await tg('sections');
    expect(usage.code).toBe(2);
    expect(usage.err).toContain('tg sections show');
  });

  // @lat: [[tests/cli-core#Sub-command dispatch#Grouped commands#Grouped commands in the overview]]
  // @tg: verifies:: [[openspec:tg-cli#Grouped commands#Grouped commands in the overview]] {level: unit}
  it('lists the parents in tg --help, not the commands they hold', async () => {
    const { out } = await tg('--help');
    const listed = out.split('\n').filter((l) => /^ {3}\S/.test(l)).map((l) => l.trim().split(/\s+/)[0]);
    expect(listed).toEqual(expect.arrayContaining(['requirements', 'sections']));
    for (const [former] of FORMER) expect(listed).not.toContain(former);
  });
});
