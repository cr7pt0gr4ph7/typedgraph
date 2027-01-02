import { describe, expect, it } from 'vitest';
import { noteFrontmatter, parseEdges, pathResolver, redactLinks, rstRefs, rstToMarkdown, scanHeadings, type Appearance } from '../src/index.js';

const AT = '@' + 'tg:';
const convert = (...lines: string[]) => {
  const out = rstToMarkdown(lines.join('\n')).split('\n');
  expect(out).toHaveLength(lines.length);
  return out;
};
const headings = (text: string) => scanHeadings(rstToMarkdown(text)).map((h) => [h.line, h.depth, h.text]);

describe('rstToMarkdown', () => {
  // @tg: verifies:: [[openspec:tg-cli#reStructuredText sections#Levels by order of appearance]]
  // @lat: [[tests/rst-notes#Titles]]
  it('reads titles at the level their style appears', () => {
    expect(headings('=====\nGuide\n=====\n\nSetup\n-----\n\nLinux\n~~~~~\n\n1. Usage\n--------\n\nText\n\n-----\n\nMore.\n')).toEqual([[1, 1, 'Guide'], [5, 2, 'Setup'], [8, 3, 'Linux'], [11, 2, '1. Usage']]);
    // The same character with and without an overline is two styles.
    expect(headings('====\nBook\n====\n\nPart\n====\n')).toEqual([[1, 1, 'Book'], [5, 2, 'Part']]);
    expect(headings('The ``dict`` *type* and :class:`~a.b.Item` of CSV_\n==================================================\n')).toEqual([[1, 1, 'The dict type and Item of CSV']]);
    expect(headings('The ``ix_()`` function\n----------------------\n')).toEqual([[1, 1, 'The ix_() function']]);
  });

  // @lat: [[tests/rst-notes#Lines that are no title]]
  it('takes no table, list, short rule or Markdown syntax for a title', () => {
    expect(headings('====  ====\nA     B\n====  ====\n1     2\n====  ====\n\nA longer line\n---\n\n- item\n------\n\n# not a title\n\n+---+\n| a |\n+---+\n')).toEqual([]);
    expect(convert('Text', '', '```', 'still text', '', 'Title', '=====').at(-2)).toBe('# Title');
  });

  // @tg: verifies:: [[openspec:tg-cli#reStructuredText sections#Code and directives]]
  // @lat: [[tests/rst-notes#Code and comments]]
  it('leaves code, comments and directive lines out of headings and edges', () => {
    const code = ['Title', '-----', '', '- explains:: [[hidden]]'];
    const indented = code.map((l) => (l ? `   ${l}` : ''));
    for (const text of [
      ['Example::', '', ...indented, '', 'After.'],
      ['.. code-block:: rst', '', ...indented, '', 'After.'],
      ['.. code-block:: rst', '   :name: sample', '', ...indented],
      ['..', ...indented],
      ['.. a comment', ...indented],
      ['- .. code-block:: rst', '', ...code.map((l) => (l ? `     ${l}` : ''))],
      ['Quoted::', '', '- explains:: [[hidden]]', '', 'After.'],
      ['.. seealso:: :ref:`limits`'],
      ['.. explains:: [[hidden]]'],
      ['.. note:: explains:: [[hidden]]'],
      ['>>> explains:: [[hidden]]', 'explains:: [[hidden]]'],
    ]) {
      const md = convert(...text).join('\n');
      expect(scanHeadings(md), text[0]).toEqual([]);
      expect(parseEdges(md, 'a.rst').edges, text[0]).toEqual([]);
    }
  });

  // @lat: [[tests/rst-notes#Directive bodies]]
  it('reads the text inside a directive', () => {
    const md = convert('.. note::', '   :class: x', '', '   See [[limits]].', '', '.. warning:: Mind [[quota]].');
    expect(parseEdges(md.join('\n'), 'a.rst', { linkEdges: true }).edges.map((l) => l.target)).toEqual(['limits', 'quota']);
  });

  // @lat: [[tests/rst-notes#Comments with edges]]
  it('gives an annotation comment the Markdown form, except in code', () => {
    const md = convert(`.. ${AT} explains:: [[limits]] {since: "3"}`, '', `.. ${AT}`, '   - explains:: [[quota]]', '', 'Example::', '', `   .. ${AT} explains:: [[hidden]]`);
    expect(md[0]).toBe(`<!-- ${AT} explains:: [[limits]] {since: "3"} -->`);
    expect(parseEdges(md.join('\n'), 'a.rst').edges.map((e) => [e.target, e.line, e.hidden])).toEqual([['limits', 0, true], ['quota', 3, true]]);
  });

  // @lat: [[tests/rst-notes#Escaped link]]
  it('drops backslashes in wiki links only outside literals', () => {
    expect(convert('See [[private\\_]], not ``[[private\\_]]``.')).toEqual(['See [[private_]], not ``[[private\\_]]``.']);
  });
});

// @tg: verifies:: [[openspec:tg-cli#reStructuredText properties#Field values]]
// @lat: [[tests/rst-notes#Properties]]
it('reads the field list before the title as properties', () => {
  const of = (text: string) => noteFrontmatter('a.rst', text).frontmatter;
  expect(of('.. comment\n\n.. _top:\n\n:type: [Requirement, Scenario]\n:priority: 3\n:orphan:\n:status: Cache: why #2\n:owner: [[people/ann]]\n:tags:\n   - a\n   - b\n\nTitle\n=====\n\n:after: no\n')).toEqual({
    type: ['Requirement', 'Scenario'], priority: 3, status: 'Cache: why #2', owner: '[[people/ann]]', tags: ['a', 'b'],
  });
  expect(of(':orphan:\n\nTitle\n=====\n')).toBeNull();
  expect(of('Title\n=====\n\n:type: Decision\n')).toBeNull();
  expect(convert(':type: Decision', '', 'Title', '=====')).toEqual(['', '', '# Title', '']);
});

describe('links', () => {
  const notes = [
    { path: 'docs/index.rst', text: 'Index\n=====\n' },
    { path: 'docs/limits.rst', text: '.. _Session  Limit:\n\nLimits\n======\n' },
    { path: 'docs/ops/limits.rst', text: '.. _session limit:\n.. _ops: https://example.org\n\nOps\n===\n' },
    { path: 'docs/plain.md', text: '# Plain\n' },
  ];
  const refs = rstRefs(notes, (folder) => folder === 'docs');
  const from = (path: string, ...lines: string[]) => rstToMarkdown(lines.join('\n'), path, refs).split('\n');

  // @tg: verifies:: [[openspec:tg-cli#reStructuredText links#Path from the Sphinx root]]
  // @tg: verifies:: [[openspec:tg-cli#reStructuredText links#Label of another project]]
  // @lat: [[tests/rst-notes#Roles]]
  it('turns roles into links where they name a note', () => {
    expect(from('docs/ops/index.rst', 'See :doc:`/limits`, :doc:`limits`, :doc:`All <../limits>` and :doc:`../plain`.')).toEqual(['See [[docs/limits.rst]], [[docs/ops/limits.rst]], [[docs/limits.rst|All]] and [[docs/plain.md]].']);
    // Two files have the label; the first in path order counts. A label with a URL is none.
    expect(from('docs/index.rst', 'See :ref:`the', 'limit <session limit>`, `Ops <ops/limits.rst>`_ now.')).toEqual(['See [[docs/limits.rst|the limit]]', ', [[docs/ops/limits.rst|Ops]] now.']);
    for (const line of ['See :ref:`python:tut-files`.', 'See :ref:`ops`.', 'See :doc:`gone`.', 'See ``:doc:`limits` ``.', 'See `Site <https://example.org>`_.']) expect(from('docs/index.rst', line)).toEqual([line]);
  });

  // @lat: [[tests/rst-notes#Markdown links]]
  it('reads no Markdown link in the text', () => {
    const md = from('docs/index.rst', '.. py:function:: first[T](limits)', '', 'Call first[T](limits) now.').join('\n');
    expect(parseEdges(md, 'docs/index.rst', { linkEdges: true }).edges).toEqual([]);
  });

  // @lat: [[tests/rst-notes#Edge targets]]
  it('takes roles as targets of an edge line, missing ones too', () => {
    const md = from('docs/index.rst', '- a:: :ref:`session limit` {since: "2.3"}', '- b:: [[x]], :doc:`T <ops/limits>`', '- c:: :doc:`gone`', '- d:: :ref:`gone`').join('\n');
    expect(parseEdges(md, 'docs/index.rst').edges.map((e) => [e.type, e.target, e.props])).toEqual([
      ['a', 'docs/limits.rst', { since: '2.3' }], ['b', 'x', {}], ['b', 'docs/ops/limits.rst', {}], ['c', 'docs/gone.rst', {}], ['d', ':ref:gone', {}],
    ]);
  });

  // @lat: [[tests/rst-notes#Contents lists]]
  it('links the entries of a toctree', () => {
    expect(from('docs/index.rst', '.. toctree::', '   :maxdepth: 2', '', '   limits', '   Ops <ops/limits>', '   self', '   https://example.org', '   gone')).toEqual(['', '', '', '[[docs/limits.rst]]', '[[docs/ops/limits.rst|Ops]]', '', '', '']);
  });

  // @lat: [[tests/rst-notes#Resolver]]
  it('finds a page without an extension', () => {
    const resolve = pathResolver(() => ['a/setup.rst', 'b/plain.rst', 'b/plain.md'], 'cli');
    expect(resolve('setup', 'a/x.md')).toBe('a/setup.rst');
    expect(resolve('a/setup.md', 'x.md')).toBe('a/setup.rst');
    expect(resolve('b/plain.md', 'x.md')).toBe('b/plain.md');
  });
});

// @tg: verifies:: [[openspec:tg-roles#Hidden links in reStructuredText#Label of a hidden note]]
// @lat: [[tests/rst-notes#Hidden links in the text]]
it('redacts roles and toctree entries that name a hidden note', () => {
  const as = (text: string, how: Appearance, rst = true) => redactLinks(text, { rst, resolve: (target) => (/zebra/.test(target) ? ['z'] : []), appearance: () => how, marker: () => '[hidden]' });
  expect(as('See :ref:`Stripes <zebra>` and :doc:`zebra`, `Stripes <zebra.rst>`_.', 'marker')).toBe('See [hidden] and [hidden], [hidden].');
  expect(as('.. toctree::\n\n   zebra\n   Stripes <zebra>\n   plain\n', 'marker')).toBe('.. toctree::\n\n   [hidden]\n   [hidden]\n   plain\n');
  expect(as('.. toctree::\n\n   zebra\n   plain\n', 'silent')).toBe('.. toctree::\n\n   plain\n');
  expect(as('- a:: :doc:`zebra`\n- a:: :doc:`plain`\n', 'silent')).toBe('- a:: :doc:`plain`\n');
  expect(as('   zebra\n', 'marker', false)).toBe('   zebra\n');
});
