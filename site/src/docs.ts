// The documentation's pages in reading order, grouped as the sidebar and the overview show them.
// @tg: implements:: [[openspec:website#Documentation split into pages]] {reviewed: "fp:6d44440a6433"}
import { type CollectionEntry, getCollection, render } from 'astro:content';
import { docsRedirects, type RedirectTarget } from './docs-redirects';
import formerAnchors from './former-docs-anchors.json';

/** A sub-page, such as `cli/check`, follows the page it belongs to, and can have sub-pages too. */
const GROUPS: { title: string; pages: string[]; links?: { href: string; title: string }[] }[] = [
  { title: 'Start', pages: ['install'] },
  { title: 'Modelling', pages: ['edges', 'schemas', 'asciidoc', 'mdx'] },
  { title: 'Querying', pages: ['queries', 'graph-view'], links: [{ href: 'query-cheatsheet.html', title: 'Query cheat sheet' }] },
  { title: 'Sidecar', pages: ['sidecar'] },
  { title: 'CLI (tg)', pages: ['cli', 'cli/search', 'cli/check', 'cli/query', 'cli/ontology', 'cli/trace', 'cli/edit', 'cli/agents', 'cli/setup', 'cli/help', 'cli/topics', 'cli/topics/configuration', 'cli/topics/diagnostics', 'cli/topics/theming', 'ci', 'changes', 'roles', 'writes', 'code', 'agents', 'export'] },
  { title: 'More', pages: ['settings', 'faq'] },
];

/** Copied from Lucide (https://lucide.dev), as its package is large. To add one, copy its file to src/icons/. */
const ICONS = import.meta.glob<string>('./icons/*.svg', { query: '?raw', import: 'default', eager: true });

export type DocsPage = Awaited<ReturnType<typeof load>>[number]['pages'][number];

type Entry = CollectionEntry<'docs'>;
type PageEntry = Entry & { data: { description: string } };
const isPage = (entry: Entry): entry is PageEntry => !entry.data['redirect-to'];

async function load() {
  const entries = new Map((await getCollection('docs')).filter(isPage).map((entry) => [entry.id, entry]));
  const groups = await Promise.all(
    GROUPS.map(async ({ title: group, pages, links = [] }) => ({
      title: group,
      links,
      pages: await Promise.all(
        pages.map(async (slug) => {
          const parent = slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : undefined;
          if (parent && !pages.includes(parent)) throw new Error(`site/src/docs.ts lists ${slug} without the page ${parent}`);
          const entry = entries.get(slug);
          if (!entry) throw new Error(`site/src/docs.ts lists ${slug}, which is not in docs/user-guide/`);
          entries.delete(slug);
          const icon = ICONS[`./icons/${entry.data.icon}.svg`];
          if (!parent && !icon) throw new Error(`docs/user-guide/${slug}.md needs an icon from site/src/icons/`);
          const { Content, headings } = await render(entry);
          const title = headings.find((h) => h.depth === 1)?.text;
          if (!title) throw new Error(`docs/user-guide/${slug}.md has no title`);
          return { slug, parent, group, title, href: `docs/${slug}.html`, description: entry.data.description, aliases: entry.data.aliases, icon, sections: headings.filter((h) => h.depth === 2), anchors: headings.map((h) => h.slug), html: entry.rendered?.html ?? '', Content };
        }),
      ),
    })),
  );
  if (entries.size) throw new Error(`site/src/docs.ts does not list ${[...entries.keys()].join(', ')}`);
  return groups;
}

/** Every group with its pages. Links are relative to the site's root. */
export const docsGroups = load();

/** The addresses below docs/ that lead to another page: aliases of pages, and the files with `redirect-to`. */
export async function redirects() {
  const files = (await getCollection('docs')).filter((entry) => !isPage(entry));
  return docsRedirects(
    (await docsGroups).flatMap((group) => group.pages),
    files.map((entry) => ({ slug: entry.id, to: entry.data['redirect-to'] as RedirectTarget, body: entry.body ?? '' })),
  );
}

/** Where each section of the former single docs.html is now: its anchor and the page that holds it. */
export async function movedSections(): Promise<Record<string, string>> {
  const pages = (await docsGroups).flatMap((group) => group.pages);
  return Object.fromEntries(
    formerAnchors.map((anchor) => {
      const page = pages.find((p) => p.anchors.includes(anchor));
      if (!page) throw new Error(`No documentation page has the section #${anchor}, which published links point to`);
      return [anchor, page.href];
    }),
  );
}
