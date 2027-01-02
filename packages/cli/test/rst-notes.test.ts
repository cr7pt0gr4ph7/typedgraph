import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';

const AT = '@' + 'tg:';

const TYPES = `---
schemas:
  Decision:
    properties:
      status: text
  Limit: {}
edgeTypes:
  motivated_by: {from: Decision, to: Limit, properties: {since: text}}
---
# Types
`;

const CACHE = `.. _cache:

:type: Decision
:status: draft

=====
Cache
=====

A walrus keeps the sessions.

- motivated_by:: [[limits]] {since: "2.3"}

With Redis
----------

- motivated_by:: :ref:\`session-limit\` {since: "2.4"}
`;

const SITE: Record<string, string> = {
  'lat.md/lat.md': '# Project\n\nDocs.\n',
  'Types/types.md': TYPES,
  '.tg/config.json': '{"notes": ["docs/**/*.{md,rst}"]}',
  'docs/conf.py': '',
  'docs/index.rst': 'Index\n=====\n\n.. toctree::\n\n   cache\n   ops/limits\n\nSee :ref:`python:tut-files` and :doc:`/generated`.\n',
  'docs/cache.rst': CACHE,
  'docs/limits.md': '---\ntype: Limit\n---\n# Limits\n\nWhat holds.\n',
  'docs/ops/limits.rst': ':type: Limit\n\n.. _session-limit:\n\nSession limit\n=============\n\nHow long, see :doc:`/cache`.\n',
};

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-rst-notes-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

async function tg(cwd: string, ...args: string[]) {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}

const rows = async (dir: string, query: string, ...flags: string[]) => (JSON.parse((await tg(dir, 'cypher', '--json', ...flags, query)).out) as { rows: unknown[][] }).rows;

// @tg: verifies:: [[openspec:tg-cli#reStructuredText notes#Page is a note]] {level: integration}
// @tg: verifies:: [[openspec:tg-cli#reStructuredText links#Label in another file]] {level: integration}
// @lat: [[tests/rst-notes#Typed page]]
it('reads an .rst page as a typed note', async () => {
  const dir = project(SITE);
  expect(await rows(dir, 'MATCH (d:Decision)-[r:motivated_by]->(l:Limit) RETURN d.path, d.status, l.path, r.since ORDER BY r.since')).toEqual([
    ['docs/cache.rst', 'draft', 'docs/limits.md', '2.3'],
    ['docs/cache.rst', 'draft', 'docs/ops/limits.rst', '2.4'],
  ]);
  const check = await tg(dir, 'check');
  expect(check.out).toContain('All checks passed');
  expect(check.out).not.toMatch(/warning/i);
  expect(check.code).toBe(0);
  expect((await tg(dir, 'ontology', 'check')).out).not.toContain('docs/cache.rst');
  for (const query of ['docs/cache.rst#Cache', 'docs/cache#Cache']) expect((await tg(dir, 'section', query)).out, query).toContain('A walrus keeps the sessions.');
  expect((await tg(dir, 'locate', 'With Redis')).out).toMatch(/docs\/cache\.rst:14/);
  expect((await tg(dir, 'search', '--lexical', 'walrus')).out).toContain('docs/cache.rst');
  expect((await tg(dir, 'context', 'docs/cache.rst')).code).toBe(0);
});

// @lat: [[tests/rst-notes#Links between pages]]
it('links pages through toctree, roles and bare names', async () => {
  const dir = project({ ...SITE, 'docs/a.md': '# A\n\nSee [[cache]].\n' });
  expect(await rows(dir, "MATCH (a)-[]->(b {path: 'docs/cache.rst'}) RETURN DISTINCT a.path ORDER BY a.path")).toEqual([['docs/a.md'], ['docs/index.rst'], ['docs/ops/limits.rst']]);
  const both = project({ ...SITE, 'docs/a.md': '# A\n\nSee [[cache]].\n', 'docs/cache.md': '# Cache\n\nOther.\n' });
  const check = await tg(both, 'check');
  expect(check.code).toBe(1);
  expect(check.out + check.err).toMatch(/docs\/a\.md:3: Ambiguous link/);
});

// @tg: verifies:: [[openspec:tg-cli#reStructuredText notes#Own entry needed]] {level: integration}
// @lat: [[tests/rst-notes#Own entry]]
it('reads .rst only through an entry that ends in it', async () => {
  const files = async (notes: string[]) => rows(project({ ...SITE, '.tg/config.json': JSON.stringify({ notes }) }), "MATCH (n) WHERE n.path ENDS WITH '.rst' RETURN n.path ORDER BY n.path");
  expect(await files(['docs/**'])).toEqual([]);
  expect(await files(['docs/**/*.rst', '!docs/ops'])).toEqual([['docs/cache.rst'], ['docs/index.rst']]);
});

// @tg: verifies:: [[openspec:tg-cli#reStructuredText links#Name that ends in an underscore]] {level: integration}
// @lat: [[tests/rst-notes#Findings name the line]]
it('reports findings at their line in the .rst file', async () => {
  const dir = project({ ...SITE, 'docs/private_.md': '# Private\n\nText.\n', 'docs/cache.rst': `${CACHE.replace('`session-limit`', '`gone`')}\n- motivated_by:: :doc:\`missing\`\n\nSee [[private_]].\n` });
  const check = (await tg(dir, 'check')).out;
  expect(check).toMatch(/docs\/cache\.rst:17.*:ref:`gone` matches no label/s);
  expect(check).toMatch(/docs\/cache\.rst:19.*docs\/missing/s);
  expect(check).toMatch(/docs\/cache\.rst:21.*\[\[private\\_\]\]/s);
  expect(check).not.toMatch(/generated|tut-files/);
  const fixed = project({ ...SITE, 'docs/private_.md': '# Private\n\nText.\n', 'docs/cache.rst': `${CACHE}\nSee [[private\\_]].\n` });
  expect((await tg(fixed, 'check')).out).not.toMatch(/warning|private/i);
  expect(await rows(fixed, "MATCH (a)-[]->(b {path: 'docs/private_.md'}) RETURN a.path")).toEqual([['docs/cache.rst']]);
});

// @tg: verifies:: [[openspec:tg-annotations#Annotations in reStructuredText comments#Comment in a note]] {level: integration}
// @lat: [[tests/rst-notes#Edges in comments]]
it('reads an edge in an .rst comment once', async () => {
  const page = `${CACHE}\n.. ${AT} motivated_by:: [[docs/limits.md]] {since: "3"}\n`;
  const query = "MATCH (a)-[r:motivated_by]->(l) WHERE r.since = '3' RETURN a.path, l.path";
  for (const config of ['{"notes": ["docs/**/*.{md,rst}"]}', '{"notes": ["docs/**/*.{md,rst}"], "code": ["src"]}']) {
    const dir = project({ ...SITE, 'docs/cache.rst': page, '.tg/config.json': config });
    expect(await rows(dir, query)).toEqual([['docs/cache.rst', 'docs/limits.md']]);
    expect(await rows(dir, query, '--code', 'annotated')).toEqual([['docs/cache.rst', 'docs/limits.md']]);
    expect((await tg(dir, 'check')).out).not.toMatch(/limits|cache/);
    if (!config.includes('code')) expect((await tg(dir, 'edges')).out.match(/motivated_by/g)).toHaveLength(1);
    writeFileSync(join(dir, 'docs/cache.rst'), page.replace('docs/limits.md', 'docs/gone.md'));
    expect((await tg(dir, 'check')).out.match(/docs\/gone/g), config).toHaveLength(1);
  }
});

// @lat: [[tests/rst-notes#Annotations outside notes]]
it('scans comments of .rst files that are no notes', async () => {
  const dir = project({ ...SITE, 'web/page.rst': `Page\n====\n\n.. ${AT} implements:: [[lat]]\n\nExample::\n\n   .. ${AT} implements:: [[nowhere]]\n`, 'web/page.txt': `.. ${AT} implements:: [[nowhere]]\n` });
  const edges = (await tg(dir, 'edges')).out;
  expect(edges).toContain('web/page.rst:4');
  expect(edges).not.toContain('nowhere');
});
