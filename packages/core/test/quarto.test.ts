import { expect, it } from 'vitest';
import { LatIndex, parseEdges } from '../src/index.js';
import { quartoParts, quartoToMarkdown } from '../src/quarto.js';

const convert = (...lines: string[]) => {
  const out = quartoToMarkdown(lines.join('\n')).split('\n');
  expect(out).toHaveLength(lines.length);
  return out;
};

// @tg: verifies:: [[openspec:tg-cli#Quarto syntax in notes#Heading attributes]]
// @lat: [[tests/quarto-notes#Heading attributes]]
it('takes Pandoc attributes out of headings and keeps other braces', () => {
  expect(
    convert(
      '## Setup {#sec-setup .unnumbered data-x="a } b"}',
      '# Preface {-}',
      '## Closed ## {#closed}',
      '## With [New]{.badge} label',
      'Underlined {#under}',
      '==========',
      '## Set {a, b}',
      '## Since {since: "2.3"}',
      '## Release {{< meta version >}}',
      '## Windows {#win}\r',
      'Plain text {.not-a-heading}',
    ),
  ).toEqual(['## Setup', '# Preface', '## Closed ##', '## With New label', 'Underlined', '==========', '## Set {a, b}', '## Since {since: "2.3"}', '## Release {{< meta version >}}', '## Windows', 'Plain text {.not-a-heading}']);
});

// @tg: verifies:: [[openspec:tg-cli#Quarto syntax in notes#Fenced divs]]
// @lat: [[tests/quarto-notes#Fenced divs]]
it('blanks div lines and makes the titles of callouts and tabs text', () => {
  expect(convert(':::: {.columns}', '::: {.callout-note collapse="true"}', '', '## A tip {#t}', 'Text.', '## Real', ':::', '## Column', '::::', '## After')).toEqual(['', '', '', 'A tip', 'Text.', '## Real', '', '## Column', '', '## After']);
  expect(convert('::: {.callout-tip}', 'Text.', '## Real', ':::')).toEqual(['', 'Text.', '## Real', '']);
  expect(convert('::: panel-tabset', '## R {.active}', '### Inside', '::: {.callout-note}', 'Text.', ':::', '## Python', ':::', '## After')).toEqual(['', 'R', '### Inside', '', 'Text.', '', 'Python', '', '## After']);
  expect(convert('--- ', 'title: ":::"', '# not a heading {#x}', '---', '- explains:: [[limits]] {since: "2.3"}')).toEqual(['---', 'title: ":::"', '# not a heading {#x}', '---', '- explains:: [[limits]] {since: "2.3"}']);
});

// @tg: verifies:: [[openspec:tg-cli#Quarto syntax in notes#Code cells]]
// @lat: [[tests/quarto-notes#Code cells]]
it('reads nothing in code cells, also in a cell shown inside a longer fence', () => {
  const lines = ['```{r}', '#| label: a', '# Comment {#x}', 'explains:: [[hidden]]', '::: {.x}', '```', '````{.markdown}', '```{python}', 'explains:: [[hidden]]', '```', 'explains:: [[hidden]]', '````', '- explains:: [[limits]]'];
  const out = convert(...lines);
  expect(out.slice(0, 6)).toEqual(lines.slice(0, 6));
  expect(parseEdges(out.join('\n')).edges.map((e) => [e.target, e.line, e.heading])).toEqual([['limits', 12, null]]);
});

// @lat: [[tests/quarto-notes#Long attribute-like text]]
it('stays fast on lines that almost are attributes or a div', () => {
  const t = Date.now();
  quartoToMarkdown(`## x {${'.a'.repeat(5000)} ${'a=b '.repeat(5000)}!`);
  quartoToMarkdown(`## ${'[a '.repeat(5000)}${' '.repeat(20000)}x`);
  quartoToMarkdown(`## x {${' '.repeat(50000)}!`);
  quartoToMarkdown(`:::${' '.repeat(50000)}{`);
  quartoToMarkdown(`${':'.repeat(50000)}{`);
  expect(Date.now() - t).toBeLessThan(1000);
});

// @lat: [[tests/quarto-notes#Ids of headings]]
it('keeps the ids written on headings, by line', () => {
  const lines = [
    '## Setup {#sec-setup .unnumbered data-x="a #b"}',
    '## Use {.x id="sec-use"}',
    '## Two {#a #b}',
    'Under {#under}',
    '-----',
    '## Plain',
    '## Braces {a, #b}',
    '## With [New]{#badge}',
    '::: {#div .callout-note}',
    '## Tip {#tip}',
    ':::',
    '```{r}',
    '# Comment {#cell}',
    '```',
  ];
  expect([...quartoParts(lines.join('\n')).ids]).toEqual([[1, 'sec-setup'], [2, 'sec-use'], [3, 'b'], [4, 'under']]);
});

// @tg: verifies:: [[openspec:tg-cli#Heading ids in Quarto notes#Title and id collide]]
// @lat: [[tests/quarto-notes#Titles before ids]]
it('finds a section by its id, and by its title first', () => {
  const index = new LatIndex([{ path: 'lat.md/lat.md', text: '# Project\n\nDocs.\n' }]);
  index.setNotes([
    { path: 'docs/a.qmd', text: '# Guide\n\n## Install {#sec-w}\n\nOne.\n\n## Use {#install}\n\nTwo.\n\n## Example {#ex-one}\n\nThree.\n\n## Example {#ex-two}\n\nFour.\n\n<!--\n## Old {#old}\n-->\n' },
    { path: 'docs/b.md', text: '# B {#sec-md}\n' },
  ]);
  const line = (target: string) => {
    const r = index.resolve(target);
    return r.kind === 'section' ? [r.id, r.section.startLine] : r.kind;
  };
  for (const target of ['a#sec-w', 'a.qmd#sec-w', 'docs/a#sec-w', 'docs/a.qmd#Sec-W', 'a#Install', 'a#install']) expect(line(target), target).toEqual(['docs/a.qmd#Guide#Install', 3]);
  // Sections with one title have one id in tg, and the heading id tells them apart.
  expect(line('a#ex-one')).toEqual(['docs/a.qmd#Guide#Example', 11]);
  expect(line('a#ex-two')).toEqual(['docs/a.qmd#Guide#Example', 15]);
  for (const target of ['a#old', 'a#use-1', 'b#sec-md']) expect(line(target), target).toBe('missing');
  expect(index.find('a#sec-w').map((m) => [m.section.startLine, m.reason])).toEqual([[3, 'exact match on heading id']]);
  expect(index.find('a#install').map((m) => m.section.startLine)).toEqual([3]);
  expect(index.find('ex-two')[0]).toMatchObject({ section: { startLine: 15 }, reason: 'heading id match' });
  expect(index.duplicateAnchors()).toEqual([]);
});
