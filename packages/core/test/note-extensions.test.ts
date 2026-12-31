import { describe, expect, it } from 'vitest';
import { Graph, markdownTarget, noteFile, noteFormat, pathResolver } from '../src/index.js';

// @lat: [[tests/note-extensions#One table of extensions]]
it('tells format and family by extension in any case', () => {
  expect(['a.md', 'a.markdown', 'a.MARKDOWN', 'a.mdx', 'a.adoc', 'a.asciidoc', 'a.txt'].map((p) => noteFormat(p))).toEqual(['md', 'md', 'md', 'mdx', 'adoc', 'adoc', 'md']);
  for (const path of ['a.asc', 'a.txt', 'markdown', 'a.markdown.bak']) expect(noteFile(path), path).toBeNull();
  expect(noteFile('a.markdown', 'shared')).toBeNull();
  expect(noteFile('a.asciidoc', 'shared')).toBeNull();
});

// @tg: verifies:: [[openspec:tg-cli#Links across note extensions#Other hosts keep their links]]
describe('hosts other than the CLI', () => {
  // @lat: [[tests/note-extensions#Other hosts unchanged]]
  it('read links as before unless the caller asks for the CLI scope', () => {
    const paths = ['docs/setup.markdown', 'docs/limits.asciidoc', 'docs/page.mdx'];
    const shared = pathResolver(() => paths);
    const cli = pathResolver(() => paths, 'cli');
    for (const link of ['setup', 'setup.md', 'limits', 'limits.adoc']) {
      expect(shared(link, 'docs/index.md'), link).toBeNull();
      expect(cli(link, 'docs/index.md'), link).not.toBeNull();
    }
    expect(shared('page', 'docs/index.md')).toBe('docs/page.mdx');
    for (const dest of ['setup.markdown', 'limits.asciidoc']) {
      expect(markdownTarget(dest, 'docs/index.md'), dest).toBeNull();
      expect(markdownTarget(dest, 'docs/index.md', 'cli'), dest).not.toBeNull();
    }
    const titles = (noteScope?: 'cli') => {
      const graph = new Graph(shared, undefined, { linkEdges: true, ...(noteScope ? { noteScope } : {}) });
      graph.upsertNote({ path: 'docs/setup.markdown', text: '# S', frontmatter: null });
      return [...graph.nodes()].map((n) => n.props.title);
    };
    expect(titles()).toEqual(['setup.markdown']);
    expect(titles('cli')).toEqual(['setup']);
  });
});
