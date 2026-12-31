import { expect, it } from 'vitest';
import { parseEdges } from '../src/index.js';
import { quartoToMarkdown } from '../src/quarto.js';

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
it('stays fast on a heading that almost ends in attributes', () => {
  const t = Date.now();
  quartoToMarkdown(`## x {${'.a'.repeat(5000)} ${'a=b '.repeat(5000)}!`);
  quartoToMarkdown(`## ${'[a '.repeat(5000)}${' '.repeat(20000)}x`);
  expect(Date.now() - t).toBeLessThan(1000);
});
