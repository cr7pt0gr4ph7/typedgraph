import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { run } from '../src/cli.mjs';
import '../src/commands/index.mjs';
import { Project } from '../src/project.mjs';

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

const SITE: Record<string, string> = {
  'lat.md/lat.md': '# Project\n\nDocs.\n',
  'Types/types.md': TYPES,
  '.tg/config.json': '{"notes": ["docs"]}',
  'docs/setup.markdown': '---\ntype: Guide\nstatus: draft\n---\n# Setup\n\nHow a walrus is installed.\n\n- explains:: [[limits]] {since: "2.3"}\n\n## With npm\n\nMore.\n',
  'docs/quota.markdown': '---\ntype: Limit\n---\n# Quota\n\nHow much.\n',
  'docs/limits.asciidoc': '////\ntype: Limit\n////\n= Limits\n\nWhat holds.\n\n== Per day\n\nA narwhal a day.\n',
};

function write(dir: string, files: Record<string, string>): string {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}
const project = (files: Record<string, string>) => write(mkdtempSync(join(tmpdir(), 'tg-note-extensions-')), files);

async function tg(cwd: string, ...args: string[]) {
  let out = '';
  const print = (t: string) => (out += t);
  const code = await run(args, { cwd, out: print, err: print, env: {}, interactive: false });
  return { code, out };
}

const rows = async (dir: string, query: string) => (JSON.parse((await tg(dir, 'cypher', '--json', query)).out) as { rows: unknown[][] }).rows;
const notesOf = (...entries: string[]) => new Project(project({ ...SITE, 'docs/plain.md': '# P\n', 'docs/page.mdx': '# M\n', 'docs/old/a.markdown': '# A\n', '.tg/config.json': JSON.stringify({ notes: entries }) })).noteFiles().sort();

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Typed notes in both spellings]] {level: integration}
// @lat: [[tests/note-extensions#Typed notes]]
it('reads .markdown and .asciidoc files as typed notes', async () => {
  const dir = project(SITE);
  expect(await rows(dir, 'MATCH (g:Guide)-[r:explains]->(l:Limit) RETURN g.path, g.status, l.path, l.title, r.since')).toEqual([['docs/setup.markdown', 'draft', 'docs/limits.asciidoc', 'Limits', '2.3']]);
  const check = await tg(dir, 'check');
  expect(check.out).toContain('All checks passed');
  expect(check.out).not.toContain('warning');
  expect((await tg(dir, 'ontology', 'check')).code).toBe(0);
  for (const query of ['docs/setup.markdown#Setup', 'docs/setup#Setup', 'setup']) expect((await tg(dir, 'section', query)).out, query).toContain('How a walrus is installed.');
  for (const query of ['docs/limits.asciidoc#Per day', 'limits#Per day']) expect((await tg(dir, 'section', query)).out, query).toContain('docs/limits.asciidoc:8');
  expect((await tg(dir, 'locate', 'With npm')).out).toContain('docs/setup.markdown:11');
  expect((await tg(dir, 'search', '--lexical', 'walrus')).out).toContain('[[docs/setup.markdown#Setup]]');
  expect((await tg(dir, 'search', '--lexical', 'narwhal')).out).toContain('docs/limits.asciidoc');
  expect((await tg(dir, 'expand', 'see [[setup]]')).out).toContain('[[docs/setup.markdown#Setup]]');
  for (const file of ['docs/setup.markdown', 'docs/limits.asciidoc']) expect((await tg(dir, 'context', file)).code, file).toBe(0);
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Folder and exclusion]] {level: integration}
// @lat: [[tests/note-extensions#Folders and globs]]
it('takes both in through folders and open globs, and MDX only through its own entry', () => {
  const all = ['docs/limits.asciidoc', 'docs/old/a.markdown', 'docs/plain.md', 'docs/quota.markdown', 'docs/setup.markdown'];
  for (const entry of ['docs', 'docs/**', 'docs/**/*.*']) expect(notesOf(entry), entry).toEqual(all);
  expect(notesOf('docs/**/*.{md,adoc}')).toEqual(['docs/plain.md']);
  expect(notesOf('docs/*.{asciidoc,markdown,mdx}')).toEqual(['docs/limits.asciidoc', 'docs/page.mdx', 'docs/quota.markdown', 'docs/setup.markdown']);
  expect(notesOf('docs', '!docs/**/*.markdown')).toEqual(['docs/limits.asciidoc', 'docs/plain.md']);
  expect(notesOf('docs', '!docs/**/*.asciidoc', '!docs/old')).toEqual(['docs/plain.md', 'docs/quota.markdown', 'docs/setup.markdown']);
});

// @tg: verifies:: [[openspec:tg-cli#Links across note extensions#Links reach either spelling]] {level: integration}
// @lat: [[tests/note-extensions#Links with and without extension]]
it('links both spellings with and without an extension', async () => {
  const toSetup = ['[[setup]]', '[[setup.markdown]]', '[S](./setup)', '[S](setup.markdown)', '[S](setup.md)'];
  const from: Record<string, string> = Object.fromEntries(toSetup.map((l, n) => [`docs/from${n}.${n % 2 ? 'md' : 'markdown'}`, `# From ${n}\n\nSee ${l}.\n`]));
  const xrefs = ['xref:limits.asciidoc[]', 'xref:limits#_per_day[L]', '<<limits.adoc#,L>>'];
  xrefs.forEach((x, n) => (from[`docs/x${n}.${n % 2 ? 'adoc' : 'asciidoc'}`] = `= X ${n}\n\nSee ${x}.\n`));
  const dir = project({ ...SITE, ...from, 'lat.md/lat.md': '# Project\n\nSee [[setup]], [[limits]] and [text](../docs/limits.asciidoc).\n\n- explains:: [text](../docs/limits.asciidoc)\n' });
  const check = await tg(dir, 'check');
  expect(check.out).not.toMatch(/warning|error/i);
  const linking = (path: string) => rows(dir, `MATCH (a)-[]->(b {path: '${path}'}) WHERE a.path STARTS WITH 'docs/' RETURN DISTINCT a.path ORDER BY a.path`);
  expect(await linking('docs/setup.markdown')).toEqual(toSetup.map((_, n) => [`docs/from${n}.${n % 2 ? 'md' : 'markdown'}`]));
  expect(await linking('docs/limits.asciidoc')).toEqual([['docs/setup.markdown'], ['docs/x0.asciidoc'], ['docs/x1.adoc'], ['docs/x2.asciidoc']]);
  expect(await rows(dir, "MATCH (a)-[r:explains]->(b) WHERE a.path STARTS WITH 'lat.md' RETURN b.path")).toEqual([['docs/limits.asciidoc']]);
});

// @tg: verifies:: [[openspec:tg-cli#Links across note extensions#Same name in two spellings]] {level: integration}
// @lat: [[tests/note-extensions#Ambiguous names]]
it('reports a link that two files of one folder match, and lets the extension decide', async () => {
  for (const [a, b] of [['md', 'markdown'], ['markdown', 'mdx'], ['adoc', 'asciidoc']] as const) {
    const dir = project({
      'lat.md/lat.md': '# Project\n\nDocs.\n',
      'Types/types.md': TYPES,
      '.tg/config.json': '{"notes": ["docs", "docs/*.mdx"]}',
      [`docs/both.${a}`]: 'One.\n',
      [`docs/both.${b}`]: 'Two.\n',
      'docs/bare.md': '# Bare\n\nSee [[both]].\n',
      'docs/exact.md': `# Exact\n\nSee [[both.${b}]].\n`,
    });
    const check = await tg(dir, 'check');
    expect(check.code, `${a} ${b}`).toBe(1);
    expect(check.out).toMatch(/docs\/bare\.md:3: Ambiguous link/);
    expect(check.out).not.toMatch(/exact\.md/);
    expect(await rows(dir, `MATCH (a)-[]->(b {path: 'docs/both.${b}'}) RETURN a.path`)).toEqual([['docs/exact.md']]);
    expect(await rows(dir, `MATCH (a)-[]->(b {path: 'docs/both.${a}'}) RETURN a.path`)).toEqual([]);
  }
});

// @tg: verifies:: [[openspec:tg-cli#Links across note extensions#Include names its file]] {level: integration}
// @lat: [[tests/note-extensions#Includes and broken references]]
it('reads includes by their exact name and reports references to nothing', async () => {
  const book = '= Book\n\nSee xref:gone.asciidoc[] and xref:gone[G].\n\ninclude::part.asciidoc[]\n\ninclude::rest.adoc[]\n';
  const dir = project({ ...SITE, 'docs/book.asciidoc': book, 'docs/part.asciidoc': 'Part.\n', 'docs/rest.asciidoc': 'Rest.\n', 'docs/a.markdown': '# A\n\nSee [[nowhere]].\n' });
  expect(await rows(dir, "MATCH (a {path: 'docs/book.asciidoc'})-[r:includes]->(b {path: 'docs/part.asciidoc'}) RETURN r.order")).toHaveLength(1);
  const check = (await tg(dir, 'check')).out;
  expect(check).toMatch(/docs\/book\.asciidoc:3: .*cross reference target "docs\/gone\.asciidoc" not found/s);
  expect(check).toContain('include target "docs/rest.adoc" not found');
  expect(check).not.toContain('include target "docs/part.asciidoc"');
  expect(check).toMatch(/docs\/a\.markdown:3: .*nowhere/);
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Annotations in both spellings]] {level: integration}
// @lat: [[tests/note-extensions#Annotations count once]]
it('scans .markdown for annotations and .asciidoc not, and counts nothing twice', async () => {
  const markdown = `---\ntype: Guide\n---\n# Page\n\n<!-- ${TG} {audience: admins} -->\n\n<!-- ${TG} explains:: [[limits]] -->\n\n- explains:: [[quota]]\n`;
  const dir = project({ ...SITE, 'docs/page.markdown': markdown, 'docs/chapter.asciidoc': `////\ntype: Guide\n////\n= Chapter\n\n// ${TG} explains:: [[limits]]\n\nText.\n`, 'web/loose.markdown': markdown, 'web/loose.asciidoc': `// ${TG} explains:: [[nowhere]]\n` });
  const edges = (await tg(dir, 'edges')).out;
  expect(edges.match(/docs\/page\.markdown/g)).toHaveLength(1);
  expect(edges.match(/web\/loose\.markdown/g)).toHaveLength(1);
  expect(edges).not.toContain('.asciidoc:');
  expect(await rows(dir, "MATCH (a {path: 'docs/page.markdown'})-[r]->(b) RETURN type(r), b.path ORDER BY b.path")).toEqual([['explains', 'docs/limits.asciidoc'], ['explains', 'docs/quota.markdown']]);
  expect(await rows(dir, "MATCH (a {path: 'docs/chapter.asciidoc'})-[r]->(b) RETURN type(r), b.path")).toEqual([['explains', 'docs/limits.asciidoc']]);
  const check = await tg(dir, 'check');
  expect(check.out).not.toMatch(/could not read an edge|nowhere/);
  expect(check.code).toBe(0);
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Hidden edge in a .markdown note]] {level: integration}
// @lat: [[tests/note-extensions#Hidden edges]]
it('reads a hidden edge of a .markdown note once and reports a broken one once, scanned as code or not', async () => {
  const page = (to: string) => `---\ntype: Guide\n---\n# Page\n\n<!-- ${TG} explains:: [[${to}]] {since: "2.3"} -->\n\nText.\n`;
  for (const config of [{ notes: ['docs'] }, { notes: ['docs'], code: ['src'] }, { notes: ['docs'], code: { include: ['docs'], exclude: [] } }]) {
    const dir = project({ ...SITE, '.tg/config.json': JSON.stringify(config), 'src/a.ts': 'export const a = 1;\n', 'docs/page.markdown': page('limits') });
    for (const code of [[], ['--code', 'annotated']]) {
      const r = await tg(dir, 'cypher', '--json', ...code, "MATCH (a {path: 'docs/page.markdown'})-[r:explains]->(b) RETURN b.path, r.since");
      expect((JSON.parse(r.out) as { rows: unknown[][] }).rows, JSON.stringify([config, code])).toEqual([['docs/limits.asciidoc', '2.3']]);
    }
    // A note without a heading has no section, but the edge may end at the note.
    write(dir, { 'docs/bare.markdown': '---\ntype: Limit\n---\nText.\n', 'docs/page.markdown': page('bare') });
    const fine = await tg(dir, 'check');
    expect([fine.code, fine.out]).toEqual([0, expect.not.stringContaining('bare')]);
    write(dir, { 'docs/page.markdown': page('nowhere') });
    expect((await tg(dir, 'check')).out.match(/docs\/page\.markdown:6: .*\[\[nowhere\]\]/g)).toHaveLength(1);
  }
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Docs folder stays .md]] {level: integration}
// @lat: [[tests/note-extensions#Not in the docs folder]]
it('reads neither spelling in the docs folder', async () => {
  const r = await tg(project({ ...SITE, 'lat.md/page.markdown': '# Page\n\nText.\n', 'lat.md/chapter.asciidoc': '= Chapter\n' }), 'check');
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/page\.markdown.*not a \.md file/s);
  expect(r.out).toMatch(/lat\.md\/ holds only Markdown; lat\.md\/chapter\.asciidoc is not read/);
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Init proposes AsciiDoc in both spellings]] {level: integration}
// @lat: [[tests/note-extensions#Init proposals]]
it('init proposes the .asciidoc files it finds, and nothing for .markdown alone', async () => {
  const init = async (files: Record<string, string>) => {
    const dir = project(files);
    const { out } = await tg(dir, 'init', '--yes', '--only', 'instructions');
    const config = join(dir, '.tg/config.json');
    return { out, config: existsSync(config) ? (JSON.parse(readFileSync(config, 'utf8')) as unknown) : null };
  };
  const both = await init({ 'book/a.asciidoc': '= A\n', 'book/b.adoc': '= B\n', 'preface.asciidoc': '= P\n', 'web/c.markdown': '# C\n' });
  expect(both.config).toEqual({ notes: ['*.asciidoc', 'book/**/*.adoc', 'book/**/*.asciidoc'] });
  expect(both.out).toContain('3 .adoc and .asciidoc files found');
  expect((await init({ 'web/c.markdown': '# C\n' })).config).toBeNull();
});

// @lat: [[tests/note-extensions#Changed files]]
it('counts a changed .markdown note as an annotated file in a diff, and an .asciidoc one not', async () => {
  const dir = project(SITE);
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'base');
  write(dir, Object.fromEntries(['docs/setup.markdown', 'docs/limits.asciidoc'].map((f) => [f, `${SITE[f]}\nMore.\n`])));
  const { units } = JSON.parse((await tg(dir, 'impact', '--since', 'HEAD', '--json')).out) as { units: { file: string }[] };
  expect(units.map((u) => u.file)).toEqual(['docs/setup.markdown']);
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Every host reads both]] {level: integration}
// @lat: [[tests/note-extensions#Vault commands read both]]
it('validates both files of a vault and writes a missing inverse end into a .markdown note', async () => {
  const dir = project({
    'Types/types.md': '---\nschemas:\n  Person:\n    properties:\n      age: {kind: number, required: true}\n  Org: {}\nedgeTypes:\n  worksAt: {inverseEdge: hasEmployee}\n---\n',
    'Ada.markdown': '---\ntype: Person\n---\n\nworksAt:: [[Acme]]\n',
    'Bo.asciidoc': '////\ntype: Person\n////\n= Bo\n',
    'Acme.markdown': '---\ntype: Org\n---\n# Acme\n',
  });
  const { out } = await tg(dir, 'validate', '--json');
  const paths = new Set([...out.matchAll(/"(Ada\.markdown|Bo\.asciidoc)"/g)].map((m) => m[1]));
  expect([...paths].sort()).toEqual(['Ada.markdown', 'Bo.asciidoc']);
  expect((await tg(dir, 'sync', '--write')).code).toBe(0);
  expect(readFileSync(join(dir, 'Acme.markdown'), 'utf8')).toContain('- hasEmployee:: [[Ada]]');
  expect((await tg(dir, 'sync')).out).not.toContain('hasEmployee::');
});

const EXPORTED = {
  'docs/setup.markdown': '---\ntype: Guide\n---\n# Setup\n\nHow it is installed.\n\n## With npm\n\nMore.\n',
  'docs/a file (x).markdown': '# File\n\nText.\n',
  'docs/a.md': '# Short\n\nText.\n',
  'docs/a.markdown': '# Long\n\nSee [[a]].\n',
  'docs/b.asciidoc': '= Book\n',
  'start.md':
    '# Start\n\nRead [[setup]], [[setup.markdown#With npm|npm]], [[docs/a.markdown]], [S](docs/setup.markdown#with-npm "t"), [x](docs/a%20file%20%28x%29.markdown), ' +
    '[y](<docs/a file (x).markdown>), [u](https://example.org/setup.markdown) and `[[setup.markdown]]`.\n\n- explains:: [[setup.markdown]] {since: "2"}\n- cites:: [A](docs/a.markdown) {n: 1}\n',
};

// @tg: verifies:: [[openspec:lat-vault-integration#Notes left out of exports#Notes in other formats]] {level: integration}
// @tg: verifies:: [[openspec:lat-vault-integration#Notes left out of exports#Nothing to export]] {level: integration}
// @lat: [[tests/note-extensions#Notes missing from exports]]
it.each(['lat', 'okf'])('names the notes the %s export leaves out', async (format) => {
  const others = { 'a.mdx': '# A\n', 'b.qmd': '# B\n', 'docs/c.Rmd': '# C\n', 'docs/d.rst': 'D\n=\n', 'e.adoc': '= E\n', 'f.asciidoc': '= F\n' };
  const outDir = () => mkdtempSync(join(tmpdir(), 'tg-note-extensions-out-'));
  const args = (out: string) => ['export', out, '--format', format];
  const mixed = { ...others, 'start.md': '---\ntype: Note\n---\n# Start\n\nText.\n', 'notes.markdown': '# Notes\n\nText.\n', 'data.csv': 'a,b\n' };
  const json = JSON.parse((await tg(project(mixed), ...args(outDir()), '--json')).out) as { report: { kind: string; count: number; examples: string[] }[] };
  expect(json.report.find((e) => e.kind === 'left-out')).toEqual({ kind: 'left-out', count: 6, examples: ['a.mdx', 'b.qmd', 'docs/c.Rmd'] });
  const text = await tg(project(mixed), ...args(outDir()));
  expect(text.code).toBe(0);
  expect(text.out).toContain('6  notes left out, since only .md and .markdown notes are exported (e.g. a.mdx, b.qmd, docs/c.Rmd)');

  expect((await tg(project({ 'start.md': '# Start\n\nText.\n', 'data.csv': 'a,b\n' }), ...args(outDir()))).out).not.toContain('left out');

  const none = await tg(project(others), ...args(outDir()));
  expect(none.code).toBe(2);
  expect(none.out).toContain('no markdown notes found');
  expect(none.out).toContain('6 notes left out, since only .md and .markdown notes are exported: a.mdx, b.qmd, docs/c.Rmd, ...');
});

// @tg: verifies:: [[openspec:lat-vault-integration#Notes left out of exports#Link to a note left out]] {level: integration}
// @lat: [[tests/note-extensions#Links to notes missing from exports]]
it('writes links to notes left out of an OKF bundle as text, and prefers an exported note', async () => {
  const start = '---\ntype: Note\n---\n# Start\n\nSee [[README]], [[docs/limits.rst|the limits]] and [[gone]].\n\n- explains:: [[setup]] {since: "2"}\n';
  const dir = project({ 'start.md': start, 'README.md': '# Read me\n\nText.\n', 'README.Rmd': '# Read me\n', 'setup.qmd': '# Setup\n', 'docs/limits.rst': 'Limits\n======\n' });
  const out = mkdtempSync(join(tmpdir(), 'tg-note-extensions-out-'));
  const json = JSON.parse((await tg(dir, 'export', out, '--format', 'okf', '--json')).out) as { attachments: number; report: { kind: string; count: number }[] };
  const text = readFileSync(join(out, 'start.md'), 'utf8');
  expect(text).toContain('See [README](/README.md), the limits and [gone](/gone.md).');
  expect(text).toContain('- explains:: setup {since: "2"}');
  const count = (kind: string) => json.report.find((e) => e.kind === kind)?.count;
  expect([count('left-out'), count('left-out-link'), count('broken-link'), json.attachments]).toEqual([3, 2, 1, 0]);
});

// @tg: verifies:: [[openspec:lat-vault-integration#Notes named .markdown in exports#Written as .md]] {level: integration}
// @tg: verifies:: [[openspec:lat-vault-integration#Notes named .markdown in exports#Name taken]] {level: integration}
// @lat: [[tests/note-extensions#Exports write .md]]
it('exports .markdown notes as .md with their links, and keeps both notes of one name', async () => {
  const dir = project(EXPORTED);
  for (const format of ['lat', 'okf']) {
    const out = mkdtempSync(join(tmpdir(), 'tg-note-extensions-out-'));
    const r = await tg(dir, 'export', out, '--format', format, '--json');
    const json = JSON.parse(r.out) as { report: { kind: string; count: number; examples: string[] }[] };
    expect(r.code, r.out).toBe(0);
    const read = (path: string) => readFileSync(join(out, format === 'lat' ? 'lat.md' : '', path), 'utf8');
    expect(json.report.find((e) => e.kind === 'markdown-renamed')?.count).toBe(3);
    expect(json.report.find((e) => e.kind === 'left-out')).toEqual({ kind: 'left-out', count: 1, examples: ['docs/b.asciidoc'] });
    expect(json.report.find((e) => e.kind === 'name-clash')).toEqual({ kind: 'name-clash', count: 1, examples: ['docs/a.markdown -> docs/a-markdown.md'] });
    expect(read('docs/a.md')).toContain('# Short');
    expect(read('docs/a-markdown.md')).toContain('# Long');
    expect(existsSync(join(out, format === 'lat' ? 'lat.md' : '', 'docs/setup.markdown'))).toBe(false);
    const start = read('start.md');
    for (const link of ['[S](docs/setup.md#with-npm "t")', '[x](docs/a%20file%20%28x%29.md)', '[y](<docs/a file (x).md>)', '[u](https://example.org/setup.markdown)', '`[[setup.markdown]]`', '[A](docs/a-markdown.md) {n: 1}']) expect(start).toContain(link);
    for (const link of format === 'lat' ? ['[[setup]], [[setup#With npm|npm]], [[docs/a-markdown]]', 'explains: [[setup]]'] : ['[npm](/docs/setup.md#with-npm)', '(/docs/a-markdown.md)', 'explains:: [setup](/docs/setup.md) {since: "2"}']) expect(start).toContain(link);
  }
  const only = await tg(project({ 'one.markdown': '# One\n\nText.\n' }), 'export', mkdtempSync(join(tmpdir(), 'tg-note-extensions-out-')));
  expect([only.code, only.out]).toEqual([0, expect.stringContaining('Exported 1 notes')]);
});

// @tg: verifies:: [[openspec:schema-notes#Schema notes named .markdown#Only such notes]] {level: integration}
// @tg: verifies:: [[openspec:schema-notes#Schema notes named .markdown#Same type in both spellings]] {level: integration}
// @lat: [[tests/note-extensions#Schema notes in either spelling]]
it('reads .markdown schema notes as it reads .md ones', async () => {
  const files = { 'lat.md/lat.md': '# Project\n\nDocs.\n', 'Types/Extra.markdown': '---\nschema: {properties: {size: {type: number, required: true}}}\n---\nTemplate.\n', 'Types/old/x.markdown': '---\nschemas: {Old: {}}\n---\n', 'a.md': '---\ntype: Extra\n---\n' };
  const root = project(files);
  const listed = await tg(root, 'ontology', 'files', '--json');
  expect(JSON.parse(listed.out)).toEqual([{ relativePath: 'Types/Extra.markdown', types: ['Extra'], edgeTypes: [] }]);
  const valid = JSON.parse((await tg(root, 'validate', '--json')).out) as { findings: { code: string; path: string }[] };
  expect(valid.findings.map((f) => [f.code, f.path])).toEqual([['missing-property', 'a.md']]);
  expect((await tg(root, 'cypher', 'RETURN 1')).code).toBe(0);
  expect([(await tg(root, 'ontology', 'check')).code, new Project(root).schemas().schemas.has('Extra')]).toEqual([0, true]);

  const twice = project({ ...files, 'Types/Extra.md': '---\nschema: {}\n---\n' });
  const r = await tg(twice, 'validate', '--schema-only', '--json');
  const { findings } = JSON.parse(r.out) as { findings: { code: string; message: string }[] };
  expect([r.code, findings.map((f) => f.code)]).toEqual([1, ['duplicate-declaration']]);
  expect(findings[0]!.message).toContain('Types/Extra.markdown');
});

// @tg: verifies:: [[openspec:schema-notes#Schema notes named .markdown#Import updates the file]] {level: integration}
// @lat: [[tests/note-extensions#Schema import keeps the spelling]]
it('imports into a .markdown schema note instead of a second file', async () => {
  const note = '---\nschemas:\n  Extra: {}\n---\n# Mine\n';
  const root = project({ 'lat.md/lat.md': '# Project\n\nDocs.\n', 'Types/Shapes.markdown': note });
  expect((await tg(root, 'ontology', 'export', 'shapes.ttl')).code).toBe(0);
  writeFileSync(join(root, 'Types/Shapes.markdown'), '---\ntitle: Empty\nschemas: {}\n---\n# Mine\n');
  for (const into of ['Shapes', 'Shapes.markdown']) expect((await tg(root, 'ontology', 'import', 'shapes.ttl', '--layout', 'single', '--into', into)).code).toBe(0);
  expect(readdirSync(join(root, 'Types'))).toEqual(['Shapes.markdown']);
  const text = readFileSync(join(root, 'Types/Shapes.markdown'), 'utf8');
  expect(text).toContain('Extra:');
  expect(text).toContain('# Mine');
});
