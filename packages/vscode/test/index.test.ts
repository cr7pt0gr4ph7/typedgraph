import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { schemasFromGraph, syncInverseEdges } from '@typedgraph/core';
import { backlinksFor, panelRows } from '../src/backlinks';
import { GraphSession } from '../src/graph-session';
import { inverseSettings } from '../src/inverse-edges';
import { WorkspaceIndex } from '../src/workspace-index';

// Built from parts so the repository's own scanner does not read these fixtures as annotations.
const TG = '@' + 'tg';

export function workspace(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tgvs-'));
  for (const [rel, text] of Object.entries(files)) {
    const full = join(dir, ...rel.split('/'));
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, text);
  }
  return dir;
}

const FILES: Record<string, string> = {
  'notes/Alice.md': 'knows:: [[Bob]] {since: 2020}\n-distrusts:: [[Eve]]\n',
  'notes/Carol.md': 'knows:: [[Bob]]\nblocks:: [[Bob]]\n',
  'notes/Bob.md': '',
  'notes/Eve.md': '',
  'lat.md/architecture.md': '# Architecture\n\nOverview.\n\n## Monorepo layout\n\nThree packages.\n',
  'src/auth.ts': '// @lat: [[architecture#Monorepo layout]]\nexport function login() {}\n',
  'src/plain.ts': 'export const x = 1;\n',
  'node_modules/pkg/README.md': 'knows:: [[Bob]]\n',
  '.hidden/secret.md': 'knows:: [[Bob]]\n',
  'docs/outside.md': 'knows:: [[Bob]]\n',
};

async function index(roots = ['.'], files = FILES) {
  const dir = workspace(files);
  const idx = new WorkspaceIndex({ workspace: dir, roots, ignore: ['node_modules'] });
  await idx.load();
  return { dir, idx };
}

// @tg: verifies:: [[tests/vscode-extension#Indexer#Roots and ignores]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Indexer#Roots and ignores]]
// @tg: verifies:: [[openspec:vscode-extension#Configurable roots#Monorepo noise]]
// @tg: verifies:: [[openspec:vscode-extension#Configurable roots#Nested vault]]
it('indexes only the roots and never dot or ignored folders', async () => {
  const { idx } = await index(['notes', 'lat.md', 'src']);
  expect(idx.isNote('notes/Alice.md')).toBe(true);
  expect(idx.isNote('docs/outside.md')).toBe(false);
  const all = await index();
  expect(all.idx.isNote('node_modules/pkg/README.md')).toBe(false);
  expect(all.idx.isNote('.hidden/secret.md')).toBe(false);
  expect(all.idx.isNote('docs/outside.md')).toBe(true);
  expect(all.idx.accepts('notes/x.md')).toBe(true);
  expect(idx.accepts('docs/x.md')).toBe(false);
});

// @tg: verifies:: [[tests/vscode-extension#Indexer#Live update]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Indexer#Live update]]
// @tg: verifies:: [[openspec:vscode-extension#Index the workspace in process#Live update]]
it('reflects a saved edge and a deleted note without reloading', async () => {
  const { dir, idx } = await index();
  expect(backlinksFor(idx, 'notes/Eve.md').groups.map((g) => g.title)).toEqual(['distrusts']);
  writeFileSync(join(dir, 'notes/Bob.md'), 'likes:: [[Eve]]\n');
  await idx.update('notes/Bob.md');
  expect(backlinksFor(idx, 'notes/Eve.md').groups.map((g) => g.title)).toEqual(['distrusts', 'likes']);
  rmSync(join(dir, 'notes/Bob.md'));
  await idx.update('notes/Bob.md');
  expect(backlinksFor(idx, 'notes/Eve.md').groups.map((g) => g.title)).toEqual(['distrusts']);
  expect(idx.isNote('notes/Bob.md')).toBe(false);
});

const snapshot = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => {
      const p = join(e.parentPath, e.name);
      return `${p}:${statSync(p).mtimeMs}:${readFileSync(p, 'utf8')}`;
    })
    .sort();

// @tg: verifies:: [[tests/vscode-extension#Indexer#Read-only]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Indexer#Read-only]]
it('leaves the workspace byte-identical', async () => {
  const dir = workspace(FILES);
  const before = snapshot(dir);
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: ['node_modules'] });
  await idx.load();
  await idx.update('notes/Alice.md');
  expect(snapshot(dir)).toEqual(before);
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Grouped by type]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Grouped by type]]
// @tg: verifies:: [[openspec:vscode-extension#Typed backlinks for notes#Grouped by type]]
it('groups incoming edges by type with source and line', async () => {
  const { idx } = await index();
  const r = backlinksFor(idx, 'notes/Bob.md');
  expect(r.kind).toBe('note');
  expect(r.groups.map((g) => [g.title, g.items.map((i) => i.path)])).toEqual([
    ['blocks', ['notes/Carol.md']],
    ['knows', ['docs/outside.md', 'notes/Alice.md', 'notes/Carol.md']],
  ]);
  expect(r.groups[1]!.items[1]).toMatchObject({ label: 'Alice', line: 1, sign: 1, props: { since: 2020 } });
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Negative edge sign]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Negative edge sign]]
// @tg: verifies:: [[openspec:vscode-extension#Typed backlinks for notes#Negative edge]]
it('marks a negative incoming edge', async () => {
  const { idx } = await index();
  const g = backlinksFor(idx, 'notes/Eve.md').groups[0]!;
  expect(g.title).toBe('distrusts');
  expect(g.items[0]).toMatchObject({ path: 'notes/Alice.md', sign: -1 });
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Code to spec]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Code to spec]]
// @tg: verifies:: [[openspec:vscode-extension#Backlinks for source files#Code to spec]]
it('lists the notes an active source file annotates, with the heading as written', async () => {
  const { idx } = await index();
  const r = backlinksFor(idx, 'src/auth.ts');
  expect(r.kind).toBe('source');
  expect(r.groups[0]!.items).toEqual([expect.objectContaining({ path: 'lat.md/architecture.md', target: 'architecture#Monorepo layout' })]);
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Spec to code]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Spec to code]]
// @tg: verifies:: [[openspec:vscode-extension#Backlinks for source files#Spec to code]]
it('lists annotating source files for an active note, apart from note edges', async () => {
  const { idx } = await index();
  const r = backlinksFor(idx, 'lat.md/architecture.md');
  expect(r.groups.map((g) => g.title)).toEqual(['referenced from code']);
  expect(r.groups[0]!.items[0]).toMatchObject({ path: 'src/auth.ts', line: 1, target: 'architecture#Monorepo layout' });
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Empty states]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Empty states]]
// @tg: verifies:: [[openspec:vscode-extension#Empty and unsupported states#No edges]]
it('returns an empty result for files without edges, outside the roots or unknown', async () => {
  const { idx } = await index(['notes', 'lat.md', 'src']);
  expect(backlinksFor(idx, 'notes/Carol.md')).toEqual({ kind: 'empty', groups: [] });
  expect(backlinksFor(idx, 'src/plain.ts')).toEqual({ kind: 'empty', groups: [] });
  expect(backlinksFor(idx, 'docs/outside.md')).toEqual({ kind: 'empty', groups: [] });
  expect(backlinksFor(idx, 'nope.md')).toEqual({ kind: 'empty', groups: [] });
});

// @tg: verifies:: [[tests/vscode-extension#Graph session#Expanded nodes survive refresh]] {since: "2026-10-04", level: unit}
// @lat: [[tests/vscode-extension#Graph session#Expanded nodes survive refresh]]
// @tg: verifies:: [[openspec:graph-ui#Neighborhood view-state#Expanded nodes kept]]
it('keeps expanded neighborhoods across refreshes and drops removed nodes', async () => {
  const { dir, idx } = await index();
  const session = new GraphSession(() => idx.graph);
  const ids = (a: string | null) => session.elements(a).nodes.map((n) => n.id).sort();
  expect(ids('notes/Carol.md')).toEqual(['notes/Bob.md', 'notes/Carol.md']);
  session.expand('notes/Alice.md');
  expect(ids('notes/Carol.md')).toEqual(['notes/Alice.md', 'notes/Bob.md', 'notes/Carol.md', 'notes/Eve.md']);
  writeFileSync(join(dir, 'notes/Carol.md'), 'knows:: [[Eve]]\n');
  await idx.update('notes/Carol.md');
  expect(ids('notes/Carol.md')).toEqual(['notes/Alice.md', 'notes/Bob.md', 'notes/Carol.md', 'notes/Eve.md']);
  rmSync(join(dir, 'notes/Alice.md'));
  await idx.update('notes/Alice.md');
  expect(ids('notes/Carol.md')).not.toContain('notes/Alice.md');
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Outside the roots]] {since: "2026-10-08", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Outside the roots]]
// @tg: verifies:: [[openspec:vscode-extension#Empty and unsupported states#Outside the roots]]
it('says a file is outside the configured roots, apart from the no-edges message', async () => {
  const { idx } = await index(['docs']);
  expect(panelRows(idx, { path: 'src/main.ts', inWorkspace: true }, false)).toEqual([{ kind: 'message', text: 'main.ts is outside the configured roots (typegraph.roots).' }]);
  expect(panelRows(idx, { path: '/elsewhere/x.md', inWorkspace: false }, false)).toEqual([{ kind: 'message', text: 'x.md is outside the configured roots (typegraph.roots).' }]);
  expect(panelRows(idx, { path: 'docs/outside.md', inWorkspace: true }, false)).toEqual([{ kind: 'message', text: 'No typed edges for outside.md.' }]);
});

// @tg: verifies:: [[tests/vscode-extension#Backlinks#Setup offer]] {since: "2026-10-08", level: unit}
// @lat: [[tests/vscode-extension#Backlinks#Setup offer]]
// @tg: verifies:: [[openspec:vscode-extension#Set up Typed Graph#Value first]]
it('leaves the view empty for the welcome content and appends the setup offer to backlinks', async () => {
  const { idx } = await index();
  expect(panelRows(idx, null, true)).toEqual([]);
  expect(panelRows(idx, null, false)).toEqual([{ kind: 'message', text: 'Open a markdown or source file.' }]);
  const rows = panelRows(idx, { path: 'notes/Eve.md', inWorkspace: true }, true);
  expect(rows.map((r) => r.kind)).toEqual(['group', 'setup']);
  expect(panelRows(idx, { path: 'notes/Eve.md', inWorkspace: true }, false).map((r) => r.kind)).toEqual(['group']);
});

// @tg: verifies:: [[tests/vscode-extension#Graph session#Expansions reset on file switch]] {since: "2026-10-08", level: unit}
// @lat: [[tests/vscode-extension#Graph session#Expansions reset on file switch]]
// @tg: verifies:: [[openspec:vscode-extension#Graph webview#Expansions reset on file switch]]
it('clears expanded nodes when the active file changes and keeps the last file without one', async () => {
  const { idx } = await index();
  const session = new GraphSession(() => idx.graph);
  const ids = (a: string | null) => session.elements(a).nodes.map((n) => n.id).sort();
  expect(ids('notes/Carol.md')).toEqual(['notes/Bob.md', 'notes/Carol.md']);
  session.expand('notes/Alice.md');
  expect(ids(null)).toEqual(['notes/Alice.md', 'notes/Bob.md', 'notes/Carol.md', 'notes/Eve.md']);
  expect(ids('notes/Eve.md')).toEqual(['notes/Alice.md', 'notes/Eve.md']);
  expect(ids('notes/Carol.md')).toEqual(['notes/Bob.md', 'notes/Carol.md']);
});

const BOOK: Record<string, string> = {
  'Concepts/Metagraph.md': 'appears_in:: [[ch03]]\n',
  'book/ch03.adoc': '////\ntype: Chapter\n////\n= Metagraphs\n\n// ' + TG + ': defines:: [[Metagraph]]\n',
};

// @tg: verifies:: [[openspec:asciidoc-notes#Hosts index AsciiDoc notes#Obsidian graph]] {level: unit}
// @lat: [[tests/asciidoc-notes#Hosts#VS Code indexes notes]]
it('indexes AsciiDoc notes with backlinks and live updates, unless turned off', async () => {
  const dir = workspace(BOOK);
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [] });
  await idx.load();
  expect(idx.isNote('book/ch03.adoc')).toBe(true);
  expect(idx.graph.node('book/ch03.adoc')).toMatchObject({ labels: ['Chapter'], props: { title: 'Metagraphs' } });
  expect(backlinksFor(idx, 'book/ch03.adoc').groups.map((g) => g.title)).toEqual(['appears_in']);
  expect(backlinksFor(idx, 'Concepts/Metagraph.md').groups.map((g) => g.title)).toEqual(['defines']);

  writeFileSync(join(dir, 'book/ch03.adoc'), '= Metagraphs\n\n// ' + TG + ': cites:: [[Metagraph]]\n');
  await idx.update('book/ch03.adoc');
  expect(backlinksFor(idx, 'Concepts/Metagraph.md').groups.map((g) => g.title)).toEqual(['cites']);

  // @tg: verifies:: [[openspec:asciidoc-notes#Hosts index AsciiDoc notes#Setting off]] {level: unit}
  const off = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [], asciidoc: false });
  await off.load();
  await off.update('book/ch03.adoc');
  expect(off.isNote('book/ch03.adoc')).toBe(false);
  expect(off.graph.node('book/ch03.adoc')).toBeUndefined();
});

// @tg: verifies:: [[openspec:tg-cli#Note file extensions#Every host reads both]] {level: unit}
// @lat: [[tests/note-extensions#VS Code reads both]]
it('indexes .markdown and .asciidoc notes with live updates, the second unless AsciiDoc is off', async () => {
  const dir = workspace({ 'a.markdown': '---\ntype: Guide\n---\nexplains:: [[b]]\n\n<!-- ' + TG + ': covers:: [[b]] -->\n', 'b.asciidoc': '= B\n\n// ' + TG + ': cites:: [[a]]\n' });
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [] });
  await idx.load();
  expect(idx.graph.node('a.markdown')).toMatchObject({ labels: ['Guide'] });
  expect(backlinksFor(idx, 'b.asciidoc').groups.map((g) => g.title).sort()).toEqual(['covers', 'explains']);
  expect(backlinksFor(idx, 'a.markdown').groups.map((g) => g.title)).toEqual(['cites']);
  writeFileSync(join(dir, 'a.markdown'), 'uses:: [[b]]\n');
  await idx.update('a.markdown');
  expect(backlinksFor(idx, 'b.asciidoc').groups.map((g) => g.title)).toEqual(['uses']);

  const off = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [], asciidoc: false });
  await off.load();
  expect([off.isNote('a.markdown'), off.isNote('b.asciidoc')]).toEqual([true, false]);
});

const ids = (idx: WorkspaceIndex, path: string) => idx.graph.outEdges(path).map((e) => [e.type, e.target]);

// @tg: verifies:: [[openspec:vscode-extension#reStructuredText notes#Page in the graph]] {level: unit}
// @tg: verifies:: [[openspec:vscode-extension#reStructuredText notes#Setting off]] {level: unit}
// @lat: [[tests/rst-notes#VS Code indexes pages]]
it('indexes .rst notes with properties, links and backlinks, unless turned off', async () => {
  const dir = workspace({
    'docs/cache.rst': ':type: Decision\n:status: accepted\n\nCache\n=====\n\n- motivated_by:: :ref:`limit` {since: "2.3"}\n\n.. ' + TG + ': refines:: [[guide]]\n',
    'docs/ops/limits.rst': '------\nLimits\n------\n\n.. _limit:\n\nSessions\n========\n',
    'docs/guide.md': 'explains:: [[cache]]\n',
    'src/a.ts': '// ' + TG + ': implements:: [[cache]]\nexport const a = 1;\n',
  });
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [] });
  await idx.load();
  expect(idx.graph.node('docs/cache.rst')).toMatchObject({ labels: ['Decision'], props: { status: 'accepted', title: 'cache' } });
  expect(ids(idx, 'docs/cache.rst')).toEqual([['motivated_by', 'docs/ops/limits.rst'], ['refines', 'docs/guide.md']]);
  expect(backlinksFor(idx, 'docs/ops/limits.rst').groups).toEqual([{ title: 'motivated_by', items: [expect.objectContaining({ path: 'docs/cache.rst', label: 'cache', line: 7, props: { since: '2.3' } })] }]);
  expect(backlinksFor(idx, 'docs/cache.rst').groups.map((g) => g.title)).toEqual(['explains', 'referenced from code']);
  expect(idx.graph.diagnostics()).toEqual([]);

  const off = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [], rst: false });
  await off.load();
  await off.update('docs/cache.rst');
  expect([off.isNote('docs/cache.rst'), off.graph.node('docs/cache.rst')]).toEqual([false, undefined]);
});

// @tg: verifies:: [[openspec:vscode-extension#reStructuredText notes#Label moves to another page]] {level: unit}
// @lat: [[tests/rst-notes#VS Code follows labels and pages]]
it('looks the links of .rst notes up again when a label, a page or a conf.py comes or goes', async () => {
  const dir = workspace({ 'docs/a.rst': '- uses:: :ref:`x`\n- cites:: :doc:`/b`\n', 'docs/b.rst': '.. _x:\n\nB\n=\n', 'docs/c.rst': 'C\n=\n', 'b.rst': 'Root\n====\n' });
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [] });
  await idx.load();
  const uses = () => ids(idx, 'docs/a.rst').find(([type]) => type === 'uses')?.[1];
  const cites = () => idx.graph.outEdges('docs/a.rst').filter((e) => e.type === 'cites' && idx.isNote(e.target)).map((e) => e.target);
  const write = async (path: string, text: string | null) => {
    if (text === null) rmSync(join(dir, path));
    else writeFileSync(join(dir, path), text);
    await idx.update(path);
  };
  expect([uses(), cites()]).toEqual(['docs/b.rst', ['b.rst']]);
  await write('docs/conf.py', '');
  expect(cites()).toEqual(['docs/b.rst']);
  await write('docs/b.rst', 'B\n=\n');
  await write('docs/c.rst', '.. _x:\n\nC\n=\n');
  expect(uses()).toBe('docs/c.rst');
  await write('docs/b.rst', null);
  expect(cites()).toEqual([]);
  await write('docs/b.md', '# B\n');
  expect(cites()).toEqual(['docs/b.md']);
  await write('docs/conf.py', null);
  expect(cites()).toEqual(['b.rst']);
});

// @tg: verifies:: [[openspec:vscode-extension#reStructuredText notes#Inverse edges]] {level: unit}
// @lat: [[tests/rst-notes#VS Code writes no page]]
it('writes no inverse edge into an .rst note, and keeps the extension in a link an .rst note makes ambiguous', async () => {
  const dir = workspace({
    'Types/Edges.md': '---\nedgeTypes:\n  worksAt: {inverseEdge: hasEmployee}\n---\n',
    'n/Ada.md': 'worksAt:: [[Acme]]\n',
    'n/Ada.rst': 'Ada\n===\n\n- worksAt:: [[Acme]]\n',
    'n/Acme.md': '',
    'n/Bob.md': 'worksAt:: [[Site]]\n',
    'n/Site.rst': 'Site\n====\n',
  });
  const idx = new WorkspaceIndex({ workspace: dir, roots: ['.'], ignore: [] });
  await idx.load();
  const files = {
    read: async (p: string) => readFileSync(join(dir, p), 'utf8'),
    mtime: () => null,
    process: async (p: string, fn: (t: string) => string) => writeFileSync(join(dir, p), fn(readFileSync(join(dir, p), 'utf8'))),
  };
  const r = await syncInverseEdges(idx.graph, schemasFromGraph(idx.graph, 'Types/'), files, inverseSettings((_, fallback) => fallback));
  expect(r.written).toEqual(['n/Acme.md']);
  expect(readFileSync(join(dir, 'n/Acme.md'), 'utf8')).toContain('hasEmployee:: [[n/Ada.md]]');
  expect(r.actions.filter((a) => a.kind === 'skip').map((a) => a.path)).toEqual(['n/Site.rst']);
});

// @tg: verifies:: [[tests/inverse-edges#Backlinks named from the note's side]] {level: unit}
// @lat: [[tests/inverse-edges#Backlinks named from the note's side]]
// @tg: verifies:: [[openspec:vscode-extension#Backlinks named from the note's side#Incoming edge under its inverse name]]
it('lists an incoming edge under the name it has at the open note', async () => {
  const { idx } = await index(['.'], {
    'Types/Edges.md': '---\nedgeTypes:\n  worksAt: {inverseEdge: hasEmployee}\n  friendsWith: {inverseEdge: friendsWith}\n---\n',
    'notes/Ada.md': 'worksAt:: [[Acme]]\nfriendsWith:: [[Bob]]\n',
    'notes/Acme.md': '',
    'notes/Bob.md': 'knows:: [[Ada]]\n',
  });
  const schemas = schemasFromGraph(idx.graph, 'Types/');
  expect(backlinksFor(idx, 'notes/Acme.md', schemas).groups.map((g) => [g.title, g.items.map((i) => i.label)])).toEqual([['hasEmployee', ['Ada']]]);
  expect(backlinksFor(idx, 'notes/Bob.md', schemas).groups.map((g) => g.title)).toEqual(['friendsWith']);
  expect(backlinksFor(idx, 'notes/Ada.md', schemas).groups.map((g) => g.title)).toEqual(['knows']);
  expect(backlinksFor(idx, 'notes/Acme.md').groups.map((g) => g.title)).toEqual(['worksAt']);
});
