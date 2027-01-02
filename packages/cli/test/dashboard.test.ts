import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { apply, parseResult, refreshPatch } from '../src/dashboard.mjs';
import { newDrawing, readDrawing } from '../src/drawing.mjs';
import '../src/commands/index.mjs';
import { tg } from './support/tg.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const QUERY = 'MATCH (a)-[r:motivated_by]->(b) RETURN a, r, b';
function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-dashboard-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'lat.md'));
  writeFileSync(join(dir, 'lat.md/lat.md'), '# Index\n\nIndex.\n\n- [[dec]] — decisions\n');
  writeFileSync(join(dir, 'lat.md/dec.md'), '# Dec\n\nDecisions.\n\n## Short tokens\n\nShort.\n\n- motivated_by:: [[dec#Limit]]\n\n## Limit\n\nLimit.\n');
  return dir;
}
const boxes = (path: string) => readDrawing(readFileSync(path, 'utf8')).scene.elements.filter((e) => !e.isDeleted && e.type === 'rectangle');

describe('tg dashboard', () => {
  // @tg: verifies:: [[openspec:tg-dashboard#Dashboard command#Preview writes nothing]]
  it('previews without writing, then writes, then has nothing to do', async () => {
    const dir = project();
    const file = join(dir, 'lat.md/why.excalidraw.md');
    const preview = await tg({ cwd: dir, args: ['dashboard', 'lat.md/why.excalidraw.md', '--query', QUERY] });
    expect(preview.err).toBe('');
    expect(preview.out).toContain('Dry run: nothing written');
    expect(() => readFileSync(file)).toThrow();

    const base = /--base (\S+)/.exec(preview.out)![1]!;
    expect((await tg({ cwd: dir, args: ['dashboard', file, '--query', QUERY, '--write', '--base', base] })).code).toBe(0);
    expect(boxes(file)).toHaveLength(2);
    expect((await tg({ cwd: dir, args: ['dashboard', file] })).out).toContain('up to date');
    expect((await tg({ cwd: dir, args: ['check'] })).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:tg-dashboard#Dashboard command#Title of an existing dashboard]]
  it('says that --title does not rename an existing dashboard', async () => {
    const dir = project();
    const file = join(dir, 'lat.md/why.excalidraw.md');
    await tg({ cwd: dir, args: ['dashboard', file, '--query', QUERY, '--title', 'Why', '--write'] });
    const other = await tg({ cwd: dir, args: ['dashboard', file, '--title', 'Other'] });
    expect(other.code).toBe(0);
    expect(other.out).toContain('up to date');
    expect(other.err).toContain('this one keeps the heading "Why"');
    expect((await tg({ cwd: dir, args: ['dashboard', file, '--title', 'Why'] })).err).toBe('');
  });

  // @tg: verifies:: [[openspec:tg-dashboard#Dashboard command#Code mode of the query]]
  it('reads code as --code says, else TG_CODE, else annotated', async () => {
    const dir = project();
    const file = join(dir, 'lat.md/code.excalidraw.md');
    writeFileSync(join(dir, 'token.ts'), `// ${'@' + 'tg:'} implements:: [[dec#Short tokens]]\nexport function token() {}\n`);
    const draw = ['dashboard', file, '--query', 'MATCH (c:CodeSymbol)-[r:implements]->(d) RETURN c, r, d'];
    expect((await tg({ cwd: dir, args: draw })).code).toBe(0);
    expect((await tg({ cwd: dir, args: [...draw, '--code', 'off'] })).code).toBe(2);
    expect((await tg({ cwd: dir, args: draw }, { env: { TG_CODE: 'off' } })).code).toBe(2);
    expect((await tg({ cwd: dir, args: [...draw, '--code', 'annotated', '--write'] }, { env: { TG_CODE: 'off' } })).code).toBe(0);
    expect(boxes(file)).toHaveLength(2);
    expect((await tg({ cwd: dir, args: ['dashboard', file] }, { env: { TG_CODE: 'some' } })).err).toContain('unknown code mode "some"');
  });

  // @tg: verifies:: [[openspec:tg-dashboard#Refresh keeps what the user did#A new node appears]]
  it('refreshes with the stored query', async () => {
    const dir = project();
    const file = join(dir, 'lat.md/why.excalidraw.md');
    await tg({ cwd: dir, args: ['dashboard', file, '--query', QUERY, '--write'] });
    writeFileSync(join(dir, 'lat.md/dec.md'), `${readFileSync(join(dir, 'lat.md/dec.md'), 'utf8')}\n## Rotating\n\nThey rotate.\n\n- motivated_by:: [[dec#Limit]]\n`);
    expect((await tg({ cwd: dir, args: ['dashboard', file, '--write'] })).code).toBe(0);
    expect(boxes(file)).toHaveLength(3);
  });

  // @tg: verifies:: [[openspec:tg-dashboard#Dashboard command#Other files are left alone]]
  it('refuses a note, another query, a path outside the project and a stale base', async () => {
    const dir = project();
    const file = join(dir, 'lat.md/why.excalidraw.md');
    const note = await tg({ cwd: dir, args: ['dashboard', 'lat.md/dec.md', '--query', QUERY, '--write'] });
    expect([note.code, note.err]).toEqual([2, expect.stringContaining('not a drawing')]);
    expect((await tg({ cwd: dir, args: ['dashboard', file] })).err).toContain('needs --query');
    expect((await tg({ cwd: dir, args: ['dashboard', '../x.excalidraw.md', '--query', QUERY, '--write'] })).err).toContain('outside the project');
    expect((await tg({ cwd: dir, args: ['dashboard', file, '--query', QUERY, '--write', '--base', 'stale'] })).code).toBe(1);
    expect(() => readFileSync(file)).toThrow();
    await tg({ cwd: dir, args: ['dashboard', file, '--query', QUERY, '--write'] });
    expect((await tg({ cwd: dir, args: ['dashboard', file, '--query', 'MATCH (n) RETURN n'] })).err).toContain('already draws');
  });

  // @tg: verifies:: [[openspec:tg-dashboard#Same drawing as Vaultdraw#Shared fixture]]
  it('draws the shared fixture the way Vaultdraw does', () => {
    const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures/dashboard-result.json'), 'utf8')) as { rows: unknown[]; elements: unknown[] };
    const drawing = apply(newDrawing(), refreshPatch([], 'MATCH q', 'Why', parseResult({ rows: fixture.rows })));
    const elements = readDrawing(drawing)
      .scene.elements.map((e) => [e.type, e.x, e.y, e.width, e.height, e.text ?? null, e.link ?? null, e.strokeStyle, e.strokeColor, e.points ?? null])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    expect(elements).toEqual(fixture.elements);
  });
});
