import { expect, it } from 'vitest';
import { Graph, markdownTarget, noteFile, noteFormat, pathResolver, planInverseSync, schemasFromGraph } from '../src/index.js';

// @lat: [[tests/note-extensions#One table of extensions]]
it('tells format and family by extension in any case', () => {
  expect(['a.md', 'a.markdown', 'a.MARKDOWN', 'a.mdx', 'a.adoc', 'a.asciidoc', 'a.txt'].map((p) => noteFormat(p))).toEqual(['md', 'md', 'md', 'mdx', 'adoc', 'adoc', 'md']);
  for (const path of ['a.asc', 'a.txt', 'markdown', 'a.markdown.bak']) expect(noteFile(path), path).toBeNull();
  expect(['a.markdown', 'a.asciidoc'].map((p) => noteFormat(p, 'shared'))).toEqual(['md', 'adoc']);
});

// @tg: verifies:: [[openspec:tg-cli#Links across note extensions#Every host links the same]] {level: unit}
// @lat: [[tests/note-extensions#Shared by every host]]
it('reads links and titles of both spellings without the CLI scope', () => {
  const paths = ['docs/setup.markdown', 'docs/limits.asciidoc', 'docs/both.md', 'docs/both.markdown'];
  const resolve = pathResolver(() => paths);
  for (const link of ['setup', 'setup.md', 'setup.markdown']) expect(resolve(link, 'docs/index.md'), link).toBe('docs/setup.markdown');
  for (const link of ['limits', 'limits.adoc', 'limits.asciidoc']) expect(resolve(link, 'docs/index.md'), link).toBe('docs/limits.asciidoc');
  expect(resolve.ambiguous!('both', 'docs/index.md')).toEqual(['docs/both.md', 'docs/both.markdown']);
  expect(markdownTarget('setup.markdown', 'docs/index.md')).toMatchObject({ target: 'docs/setup.markdown' });
  const graph = new Graph(resolve, undefined, { linkEdges: true });
  graph.upsertNote({ path: 'docs/setup.markdown', text: 'No heading', frontmatter: null });
  expect(graph.node('docs/setup.markdown')!.props.title).toBe('setup');
});

const SCHEMA = '---\nschemas:\n  Person: {}\nedgeTypes:\n  worksAt: {inverseEdge: hasEmployee}\n---\n';

// @tg: verifies:: [[openspec:schema-notes#Maintain inverse edges#Note named .markdown]] {level: unit}
// @lat: [[tests/note-extensions#Inverse edges in either spelling]]
it('writes the missing end into a .markdown note and keeps the extension where a link needs it', () => {
  const plan = (files: Record<string, string>) => {
    const graph = new Graph(pathResolver(() => Object.keys(files)));
    for (const [path, text] of Object.entries(files)) graph.upsertNote({ path, text, frontmatter: path.startsWith('Types/') ? { edgeTypes: { worksAt: { inverseEdge: 'hasEmployee' } } } : null });
    return planInverseSync(graph, schemasFromGraph(graph, 'Types/'), (p) => files[p] ?? null).actions.map((a) => [a.kind, a.path, a.text]);
  };
  expect(plan({ 'Types/w.md': SCHEMA, 'Ada.markdown': 'worksAt:: [[Acme]]\n', 'Acme.markdown': '# Acme\n' })).toEqual([['add', 'Acme.markdown', '- hasEmployee:: [[Ada]]']]);
  expect(plan({ 'Types/w.md': SCHEMA, 'Ada.markdown': 'worksAt:: [[Acme]]\n', 'Ada.md': '# Other\n', 'Acme.md': '# Acme\n' })).toEqual([['add', 'Acme.md', '- hasEmployee:: [[Ada.markdown]]']]);
  expect(plan({ 'Types/w.md': SCHEMA, 'Ada.markdown': 'worksAt:: [[Acme]]\n', 'Acme.asciidoc': '= Acme\n' })).toEqual([['skip', 'Acme.asciidoc', 'the other end is not a Markdown note']]);
});
