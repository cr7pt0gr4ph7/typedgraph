// Addresses below docs/ that only lead to another page: the `aliases` of a documentation page, and files with `redirect-to` in their frontmatter.
// @tg: implements:: [[openspec:website#Old documentation links forward]] {confidence: partial, note: "aliases and redirect files; site/src/pages/docs.astro forwards the anchors of the former single page"}
import { posix } from 'node:path';

const SITE = 'https://typedgraph.org/';
const GUIDE = 'docs/user-guide/';

/** Where a redirect file leads: to a page of the documentation, by its Markdown file as in a link, or to a full address. */
export type RedirectTarget = { page: string } | { url: string };

interface Page {
  slug: string;
  href: string;
  title: string;
  anchors: string[];
  /** Former addresses, relative to the page and without `.html`. */
  aliases: string[];
}

interface RedirectFile {
  slug: string;
  to: RedirectTarget;
  /** What follows the frontmatter. */
  body: string;
}

export interface Redirect {
  /** The address below `docs/`, without `.html`. */
  slug: string;
  title: string;
  /** Relative to the address. */
  href: string;
  /** The full address, for search engines. */
  canonical: string;
}

/** Every redirect. Throws when one leads nowhere, to another redirect, or is at the address of a page or of another redirect. */
export function docsRedirects(pages: Page[], files: RedirectFile[]): Redirect[] {
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const taken = new Map(pages.map((page) => [page.slug, `${GUIDE}${page.slug}.md`]));
  const redirects: Redirect[] = [];
  const add = (source: string, slug: string, title: string, to: string) => {
    const other = taken.get(slug);
    if (other) throw new Error(`${source}: docs/${slug}.html is already the address of ${other}`);
    taken.set(slug, source);
    redirects.push({ slug, title, href: relative(`docs/${slug}.html`, to), canonical: new URL(to, SITE).href });
  };

  for (const file of files) {
    const source = `${GUIDE}${file.slug}.md`;
    if (file.body.replace(/<!--\s*@tg:[^]*?-->/g, '').trim()) throw new Error(`${source}: a file with redirect-to holds nothing but its frontmatter and <!-- @tg: … --> comments`);
    if ('url' in file.to) {
      add(source, file.slug, file.to.url, file.to.url.startsWith(SITE) ? file.to.url.slice(SITE.length) : file.to.url);
      continue;
    }
    const [, path, anchor] = /^([^#]+)\.md(?:#(.+))?$/.exec(file.to.page) ?? [];
    const page = path && bySlug.get(posix.join(posix.dirname(file.slug), path));
    if (!page) throw new Error(`${source}: redirect-to names ${file.to.page}, which is not the Markdown file of a documentation page`);
    if (anchor && !page.anchors.includes(anchor)) throw new Error(`${source}: redirect-to names ${file.to.page}, but that page has no section #${anchor}`);
    add(source, file.slug, page.title, page.href + (anchor ? `#${anchor}` : ''));
  }
  for (const page of pages) {
    for (const alias of page.aliases) {
      const slug = posix.join(posix.dirname(page.slug), alias);
      const source = `The alias ${alias} of ${GUIDE}${page.slug}.md`;
      if (!/^[^./][^#?]*$/.test(slug) || /\.(?:md|html)$|\/$/.test(slug)) throw new Error(`${source} is not an address below docs/ without .html`);
      add(source, slug, page.title, page.href);
    }
  }
  return redirects;
}

/** An address of the website as a link on the page `from`; one elsewhere stays as it is. */
function relative(from: string, to: string): string {
  if (/^https?:/.test(to)) return to;
  const [, path = '', rest = ''] = /^([^?#]*)(.*)$/.exec(to)!;
  return (posix.relative(posix.dirname(from), path) || '.') + (path === '' || path.endsWith('/') ? '/' : '') + rest;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page at the old address. Its script keeps the reader's anchor, unless the redirect names one. Without scripts the `refresh` tag leads to the same page. */
export function redirectHtml({ title, href, canonical }: Redirect): string {
  const to = JSON.stringify(href).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escape(title)}</title>
  <script>location.replace(${to}${href.includes('#') ? '' : ' + location.hash'});</script>
  <meta http-equiv="refresh" content="0; url=${escape(href)}">
  <link rel="canonical" href="${escape(canonical)}">
</head>
<body>
  <p><a href="${escape(href)}">${escape(title)}</a></p>
</body>
</html>
`;
}
