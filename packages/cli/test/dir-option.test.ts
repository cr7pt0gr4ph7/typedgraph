import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '../src/commands/index.mjs';
import { folder, read } from './support/folder.js';
import { tg, tgJson } from './support/tg.js';

/** A folder `work/` to run in, next to the folders of `files`. */
function beside(files: Record<string, string>): { top: string; work: string } {
  const top = folder(files);
  mkdirSync(join(top, 'work'), { recursive: true });
  return { top, work: join(top, 'work') };
}

const SCHEMA = '---\nedgeTypes:\n  worksAt: {inverseEdge: hasEmployee}\n---\n';

describe('--dir in commands that need no project', () => {
  const vaults = () =>
    beside({
      'a/Types/Edges.md': SCHEMA,
      'a/Ada.md': '---\ntype: Person\n---\n# Ada\n\n- worksAt:: [[Acme]]\n',
      'a/Acme.md': '---\ntype: Company\n---\n# Acme\n',
      'b/Types/Edges.md': SCHEMA,
      'b/Bob.md': '# Bob\n',
    });

  // @tg: verifies:: [[tests/cli-core#Project root discovery#Folder of a command without a project]] {level: integration}
  // @lat: [[tests/cli-core#Project root discovery#Folder of a command without a project]]
  // @tg: verifies:: [[openspec:tg-cli#Project root discovery#Explicit directory without a project]]
  it('reads the folder --dir names in validate, sync, export, ontology export and import, and okf check', async () => {
    const { top, work } = vaults();
    const notes = async (...a: string[]) => (await tgJson<{ notes: number }>({ cwd: work, args: ['validate', ...a] })).notes;
    expect(await notes('--dir', '../a')).toBe(3);
    expect((await tg({ cwd: work, args: ['sync', '--dir', '../a'] })).out).toContain('add    Acme.md: - hasEmployee:: [[Ada]]');
    expect((await tgJson<{ files: number }>({ cwd: work, args: ['okf', 'check', '--dir', '../a'], code: 1 })).files).toBe(3);

    // Paths given as arguments stay relative to the current directory.
    await tg({ cwd: work, args: ['export', 'out', '--dir', '../a'] });
    expect(existsSync(join(work, 'out/lat.md/Ada.md'))).toBe(true);
    expect((await tg({ cwd: work, args: ['ontology', 'export', 'types.ttl', '--dir', '../a'] })).code).toBe(0);
    expect(read(work, 'types.ttl')).toContain('worksAt');
    expect((await tg({ cwd: work, args: ['ontology', 'import', 'types.ttl', '--dir', '../c'] })).code).toBe(2);
    mkdirSync(join(top, 'c'));
    expect((await tg({ cwd: work, args: ['ontology', 'import', 'types.ttl', '--dir', '../c'] })).code).toBe(0);
    expect(existsSync(join(top, 'c/Types'))).toBe(true);
    expect(existsSync(join(work, 'Types'))).toBe(false);
  });

  // @tg: verifies:: [[tests/cli-core#Project root discovery#Folder of a command without a project]] {level: integration}
  // @lat: [[tests/cli-core#Project root discovery#Folder of a command without a project]]
  it('lets --vault or the folder argument win over --dir, relative to the current directory', async () => {
    const { top, work } = vaults();
    expect((await tgJson<{ notes: number }>({ cwd: work, args: ['validate', '--dir', '../a', '--vault', '../b'] })).notes).toBe(2);
    expect((await tgJson<{ files: number }>({ cwd: work, args: ['okf', 'check', '../b', '--dir', '../a'], code: 1 })).files).toBe(2);
    // Without either the command works on the current directory, never on a project above it.
    mkdirSync(join(top, 'b/.tg'));
    mkdirSync(join(top, 'b/sub'));
    writeFileSync(join(top, 'b/sub/Cy.md'), '# Cy\n');
    expect((await tgJson<{ notes: number }>({ cwd: join(top, 'b/sub'), args: ['validate'], code: 1 })).notes).toBe(1);
  });
});
