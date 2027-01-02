import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';
import { Project } from '../src/project.mjs';

// Written from parts so this file's own fixtures are not read as annotations.
const TG = '@' + 'tg:';

const TYPES = `---
schemas:
  Guide:
    properties:
      status: text
  Limit: {}
edgeTypes:
  explains: {from: Guide, to: Limit, properties: {since: text}}
---
# Types
`;

const SETUP = `---
title: "Setup"
type: Guide
status: draft
---

## Install {#sec-install .unnumbered}

How a walrus is installed, see @sec-install.

::: {.callout-note}
## Read this first
Text.
:::

- explains:: [[limits]] {since: "2.3"}

\`\`\`{r}
#| label: setup
# Not a heading
explains:: [[hidden]]
\`\`\`

## Next steps {-}

- explains:: [Quota](quota.qmd#sec-b)
`;

const SITE: Record<string, string> = {
  'lat.md/lat.md': '# Project\n\nDocs.\n',
  'Types/types.md': TYPES,
  '.tg/config.json': '{"notes": ["docs/**/*.{md,qmd,Rmd}"]}',
  'docs/setup.qmd': SETUP,
  'docs/limits.Rmd': '---\ntype: Limit\noutput: html_document\n---\n\n# Limits\n\nWhat holds.\n',
  'docs/quota.qmd': '---\ntype: Limit\n---\n\n# Quota {#sec-b}\n\nHow much.\n',
};

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function write(dir: string, files: Record<string, string>): void {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
}

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-quarto-notes-'));
  dirs.push(dir);
  write(dir, files);
  return dir;
}

async function tg(cwd: string, ...args: string[]) {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}

const rows = async (dir: string, query: string) => (JSON.parse((await tg(dir, 'cypher', '--json', query)).out) as { rows: unknown[][] }).rows;

// @tg: verifies:: [[openspec:tg-cli#Quarto and R Markdown notes#Quarto and R Markdown pages are notes]] {level: integration}
// @lat: [[tests/quarto-notes#Typed page]]
it('reads Quarto and R Markdown pages as typed notes', async () => {
  const dir = project(SITE);
  expect(await rows(dir, 'MATCH (g:Guide)-[r:explains]->(l:Limit) RETURN g.path, g.title, g.status, l.path, r.since ORDER BY l.path')).toEqual([
    ['docs/setup.qmd', 'Setup', 'draft', 'docs/limits.Rmd', '2.3'],
    ['docs/setup.qmd', 'Setup', 'draft', 'docs/quota.qmd', null],
  ]);
  const check = await tg(dir, 'check');
  expect(check.out).toContain('All checks passed');
  expect(check.out).not.toMatch(/warning/i);
  expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
  for (const query of ['docs/setup.qmd#Install', 'docs/setup#Install', 'setup#Install']) expect((await tg(dir, 'section', query)).out, query).toMatch(/walrus[\s\S]*Read this first[\s\S]*explains:: \[\[limits\]\]/);
  expect((await tg(dir, 'section', 'limits#Limits')).out).toContain('What holds.');
  expect((await tg(dir, 'locate', 'Next steps')).out).toMatch(/docs\/setup\.qmd:24/);
  expect((await tg(dir, 'locate', 'Read this first')).out).not.toContain('docs/setup.qmd#');
  expect((await tg(dir, 'search', '--lexical', 'walrus')).out).toContain('docs/setup.qmd#Install');
  expect((await tg(dir, 'context', 'docs/setup.qmd')).code).toBe(0);
  write(dir, { 'docs/setup.qmd': SETUP.replace('Text.', 'See [[nowhere]].') });
  expect((await tg(dir, 'check')).out).toMatch(/docs\/setup\.qmd:13.*nowhere/s);
});

// @tg: verifies:: [[openspec:tg-cli#Quarto and R Markdown notes#Quarto needs its own entry]] {level: integration}
// @lat: [[tests/quarto-notes#Entries that end in the extension]]
it('reads the files only through an entry that ends in the extension', () => {
  const dir = project({ 'lat.md/lat.md': '# P\n\nDocs.\n', 'docs/a.md': '# A\n', 'docs/b.qmd': '# B\n', 'docs/c.Rmd': '# C\n', 'docs/old.rmd': '# D\n', 'docs/drafts/e.Rmd': '# E\n' });
  const notes = (...entries: string[]) => {
    write(dir, { '.tg/config.json': JSON.stringify({ notes: entries }) });
    return new Project(dir).noteFiles();
  };
  for (const entry of ['docs', 'docs/**', 'docs/**/*.*', 'docs/**/*.md']) expect(notes(entry), entry).toEqual(['docs/a.md']);
  expect(notes('docs/**/*.qmd')).toEqual(['docs/b.qmd']);
  expect(notes('docs/**/*.{md,qmd,Rmd}', '!docs/drafts').sort()).toEqual(['docs/a.md', 'docs/b.qmd', 'docs/c.Rmd', 'docs/old.rmd']);
  expect(notes('docs/**/*.rmd', '!docs/drafts', '!docs/old.Rmd')).toEqual(['docs/c.Rmd']);
});

// @lat: [[tests/quarto-notes#Links between pages]]
it('links the pages with and without an extension', async () => {
  const links = ['[[setup]]', '[[setup.qmd]]', '[S](./setup)', '[S](setup.qmd#sec-install)', '[[setup#sec-install]]'];
  const from = Object.fromEntries(links.map((l, n) => [`docs/from${n}.${['md', 'qmd', 'Rmd'][n % 3]}`, `# From ${n}\n\nSee ${l}.\n`]));
  const dir = project({ ...SITE, ...from });
  expect((await tg(dir, 'check')).out).not.toMatch(/warning|error/i);
  expect(await rows(dir, "MATCH (a)-[]->(b {path: 'docs/setup.qmd'}) RETURN DISTINCT a.path ORDER BY a.path")).toEqual(Object.keys(from).sort().map((p) => [p]));
  expect(await rows(project({ ...SITE, 'docs/a.md': '# A\n\n[L](limits)\n' }), "MATCH (a)-[]->(b {path: 'docs/limits.Rmd'}) RETURN a.path ORDER BY a.path")).toEqual([['docs/a.md'], ['docs/setup.qmd']]);

  const both = await tg(project({ ...SITE, 'docs/setup.md': '# Setup\n\nOther.\n', 'docs/a.md': '# A\n\nSee [[setup]].\n' }), 'check');
  expect(both.code).toBe(1);
  expect(both.out + both.err).toMatch(/docs\/a\.md:3: Ambiguous link/);
});

// @lat: [[tests/quarto-notes#Links with reStructuredText]]
it('links .rst, .qmd and .Rmd pages to each other', async () => {
  const files = {
    ...SITE,
    '.tg/config.json': '{"notes": ["docs/**/*.{md,rst,qmd,Rmd}"]}',
    'docs/cache.rst': ':type: Guide\n\nCache\n=====\n\n- explains:: [[quota]] {since: "2.3"}\n- explains:: :doc:`limits` {since: "2.4"}\n\nSee :doc:`setup` and :doc:`/docs/report`.\n',
    'docs/report.Rmd': '---\ntype: Guide\n---\n\n# Report\n\n- explains:: [[size]] {since: "2.5"}\n\nSee [the cache](cache).\n',
    'docs/plan.qmd': '# Plan\n\nSee [[cache]] and [the size](size.rst).\n',
    'docs/size.rst': ':type: Limit\n\nSize\n====\n\nHow big.\n',
  };
  const dir = project(files);
  const check = await tg(dir, 'check');
  expect([check.code, check.out]).toEqual([0, expect.not.stringMatching(/warning/i)]);
  expect(await rows(dir, "MATCH (a)-[r:explains]->(b) WHERE a.path <> 'docs/setup.qmd' RETURN a.path, b.path, r.since ORDER BY r.since")).toEqual([
    ['docs/cache.rst', 'docs/quota.qmd', '2.3'],
    ['docs/cache.rst', 'docs/limits.Rmd', '2.4'],
    ['docs/report.Rmd', 'docs/size.rst', '2.5'],
  ]);
  const plain = async (path: string) => (await rows(dir, `MATCH (a {path: '${path}'})-[r]->(b) WHERE type(r) <> 'explains' RETURN b.path ORDER BY b.path`)).flat();
  expect(await plain('docs/cache.rst')).toEqual(['docs/report.Rmd', 'docs/setup.qmd']);
  expect(await plain('docs/report.Rmd')).toEqual(['docs/cache.rst']);
  expect(await plain('docs/plan.qmd')).toEqual(['docs/cache.rst', 'docs/size.rst']);
  const both = await tg(project({ ...files, 'docs/cache.qmd': '# Cache\n\nOther.\n' }), 'check');
  expect(both.code).toBe(1);
  expect(both.out + both.err).toMatch(/docs\/plan\.qmd:3: Ambiguous link/);
});

// @tg: verifies:: [[openspec:tg-cli#Quarto and R Markdown notes#Annotation in a code cell]] {level: integration}
// @lat: [[tests/quarto-notes#Annotations in cells]]
it('reads annotations by the scan and edge lines by the note, each once', async () => {
  const page = `---\ntype: Guide\n---\n\n# Page\n\n- explains:: [[limits]]\n\n<!-- ${TG} {audience: admins} -->\n<!-- ${TG} mentions:: [[lat]] -->\n\n\`\`\`{r}\n# ${TG} implements:: [[lat]] {since: "2.3"}\nf <- function() 1\n\`\`\`\n`;
  const dir = project({ ...SITE, 'docs/page.qmd': page, 'web/page.Rmd': page });
  expect((await tg(dir, 'check')).out).not.toContain('could not read an edge');
  const edges = (JSON.parse((await tg(dir, 'edges', '--json')).out) as { source: string; type: string }[]);
  const list = edges.map((e) => `${e.source.split('#')[0]} ${e.type}`).sort();
  expect(list).toEqual(['docs/page.qmd implements', 'docs/page.qmd mentions', 'web/page.Rmd implements', 'web/page.Rmd mentions']);
  expect(await rows(dir, "MATCH (a {path: 'docs/page.qmd'})-[r]->(b) RETURN type(r), b.path ORDER BY type(r)")).toEqual([['explains', 'docs/limits.Rmd'], ['mentions', 'lat.md/lat#Project']]);
  expect((await tg(dir, 'context', 'docs/page.qmd')).code).toBe(0);
});

// @tg: verifies:: [[openspec:tg-cli#Quarto and R Markdown notes#Edge in an HTML comment]] {level: integration}
// @lat: [[tests/quarto-notes#Edges in comments]]
it('reads an edge in an HTML comment once and none from a code cell, scanned as code or not', async () => {
  const comment = (to: string) => `<!-- ${TG} explains:: [[${to}]] {since: "2.3"} -->`;
  const page = (to: string, cell = 'quota') => `---\ntype: Guide\n---\n\n# Page\n\n${comment(to)}\n\n\`\`\`{r}\n${comment(cell)}\n\`\`\`\n\n\`\`\`\`{.markdown}\n\`\`\`{r}\n${comment(cell)}\n\`\`\`\n${comment(cell)}\n\`\`\`\`\n`;
  const notes = ['docs/**/*.{md,qmd,Rmd}'];
  for (const file of ['docs/page.qmd', 'docs/page.Rmd']) {
    for (const code of [undefined, ['src'], { include: ['docs'], exclude: [] }]) {
      const dir = project({ ...SITE, '.tg/config.json': JSON.stringify({ notes, code }), 'src/a.ts': 'export const a = 1;\n', [file]: page('limits') });
      const at = JSON.stringify([file, code]);
      for (const layer of [[], ['--code', 'annotated']]) {
        const r = await tg(dir, 'cypher', '--json', ...layer, `MATCH (a {path: '${file}'})-[r]->(b) RETURN type(r), b.path, r.since`);
        expect((JSON.parse(r.out) as { rows: unknown[][] }).rows, at + layer).toEqual([['explains', 'docs/limits.Rmd', '2.3']]);
      }
      // A note without a heading has no section, but the edge may end at the note.
      write(dir, { 'docs/bare.Rmd': '---\ntype: Limit\n---\n\nText.\n', [file]: page('bare') });
      const fine = await tg(dir, 'check');
      expect([fine.code, fine.out], at).toEqual([0, expect.not.stringContaining('bare')]);
      write(dir, { [file]: page('nowhere') });
      expect((await tg(dir, 'check')).out.match(/docs\/page\.[qR]md:7: .*\[\[nowhere\]\]/g), at).toHaveLength(1);
      // Out of `code`, nothing reads the cell, so its broken link is not reported.
      write(dir, { [file]: page('limits', 'nowhere') });
      if (Array.isArray(code)) expect((await tg(dir, 'check')).out, at).not.toContain('nowhere');
    }
  }
});

// @tg: verifies:: [[openspec:tg-cli#Heading ids in Quarto notes#Heading is renamed]] {level: integration}
// @lat: [[tests/quarto-notes#Links to heading ids]]
it('reaches a section by the id of its heading, also after the heading is renamed', async () => {
  const page = (title: string) => `---\ntype: Guide\n---\n\n# Setup\n\nIntro.\n\n## ${title} {#sec-w}\n\nHow a walrus is installed.\n`;
  for (const ext of ['qmd', 'Rmd']) {
    const dir = project({
      ...SITE,
      'docs/setup.qmd': '# Other\n\nText.\n',
      [`docs/guide.${ext}`]: page('Install'),
      'docs/a.md': `# A\n\n[G](guide.${ext}#sec-w)\n`,
      'docs/b.md': '# B\n\n- mentions:: [[guide#sec-w]]\n',
      'lat.md/lat.md': `# Project\n\nDocs, see [[guide#sec-w]].\n\n- mentions:: [[docs/guide.${ext}#sec-w]]\n`,
      'src/a.ts': `// ${TG} implements:: [[guide#sec-w]]\nexport function a() {}\n// @${'lat'}: [[docs/guide.${ext}#sec-w]]\nexport function b() {}\n`,
    });
    for (const title of ['Install', 'Getting started']) {
      write(dir, { [`docs/guide.${ext}`]: page(title) });
      const id = `docs/guide.${ext}#Setup#${title}`;
      const check = await tg(dir, 'check');
      expect([check.code, check.out], id).toEqual([0, expect.stringContaining('All checks passed')]);
      for (const query of ['guide#sec-w', `docs/guide.${ext}#sec-w`, 'sec-w']) {
        const section = (await tg(dir, 'section', query)).out;
        for (const text of [`[[${id}]]`, 'walrus', '[[lat.md/lat#Project]]', 'src/a.ts:1', 'src/a.ts:3']) expect(section, query).toContain(text);
        expect((await tg(dir, 'locate', query)).out, query).toMatch(new RegExp(`\\[\\[docs/guide\\.${ext}#Setup#${title}\\]\\] \\(.*heading id`));
      }
      expect((await tg(dir, 'refs', 'guide#sec-w')).out).toMatch(/lat\.md\/lat#Project[\s\S]*src\/a\.ts:1/);
      const into = JSON.parse((await tg(dir, 'cypher', '--json', '--code', 'annotated', `MATCH (a)-[r]->(b {path: 'docs/guide.${ext}'}) RETURN DISTINCT a.path, type(r) ORDER BY a.path`)).out) as { rows: unknown[][] };
      expect(into.rows).toEqual([['docs/a.md', 'links_to'], ['docs/b.md', 'mentions'], ['lat.md/lat#Project', 'mentions'], ['src/a.ts', 'implements'], ['src/a.ts', 'references']]);
    }
    write(dir, { [`docs/guide.${ext}`]: page('Install').replace('sec-w', 'sec-x') });
    const broken = await tg(dir, 'check');
    expect(broken.code).toBe(1);
    expect(broken.out + broken.err).toMatch(/lat\.md\/lat\.md:3: broken link \[\[guide#sec-w\]\]/);
  }
});

// @tg: verifies:: [[openspec:tg-cli#Heading ids in Quarto notes#Repeated id]] {level: integration}
// @lat: [[tests/quarto-notes#Repeated heading ids]]
it('reports two headings with one id', async () => {
  const dir = project({ ...SITE, 'docs/b.qmd': '# B {#sec-a}\n\n## C {#sec-a}\n\n## D {#sec-d}\n', 'docs/c.Rmd': '# C {#sec-a}\n' });
  const check = await tg(dir, 'check', '--json');
  expect(check.code).toBe(1);
  expect((JSON.parse(check.out) as { findings: unknown[] }).findings).toEqual([expect.objectContaining({ kind: 'element', file: 'docs/b.qmd', line: 3, message: expect.stringContaining('heading id "sec-a" is used twice') })]);
});
