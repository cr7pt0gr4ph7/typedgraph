import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-finding-shape-'));
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), t);
  }
  return dir;
}

async function findings(cwd: string, ...args: string[]): Promise<Record<string, unknown>[]> {
  let out = '';
  await run([...args, '--json'], { cwd, out: (t) => (out += t), err: () => {}, env: {}, interactive: false });
  return (JSON.parse(out) as { findings: Record<string, unknown>[] }).findings;
}

// @lat: [[tests/cli-core#Finding shape]]
// @tg: verifies:: [[openspec:tg-cli#Finding shape#One shape across commands]] {level: integration}
it('gives the findings of check, ontology check, okf check and validate one shape', async () => {
  const docs = folder({ 'lat.md/lat.md': '# Project\n\nIndex.\n\nSee [[nowhere]].\n' });
  const okf = folder({ 'a.md': '# No frontmatter\n' });
  const vault = folder({ 'Types/Person.md': '---\nschema:\n  properties: {email: {required: true}}\n---\n', 'Bob.md': '---\ntype: Person\n---\n' });
  const all = [...(await findings(docs, 'check')), ...(await findings(docs, 'ontology', 'check')), ...(await findings(okf, 'okf', 'check')), ...(await findings(vault, 'validate'))];
  expect(all.length).toBeGreaterThanOrEqual(4);
  for (const f of all) {
    expect(f).toEqual(expect.objectContaining({ code: expect.any(String), severity: expect.stringMatching(/^(error|warning|info)$/), message: expect.any(String) }));
    expect(f).toHaveProperty('file');
    expect(f).toHaveProperty('line');
    expect(f).not.toHaveProperty('kind');
    expect(f).not.toHaveProperty('path');
    expect(f).not.toHaveProperty('messageParts');
  }
  expect((await findings(docs, 'check'))[0]).toMatchObject({ code: 'link', severity: 'error', file: 'lat.md/lat.md', line: 5, target: 'nowhere' });
});
