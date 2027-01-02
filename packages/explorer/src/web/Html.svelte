<!-- Text rendered by the server. Its links to words, and on pages with a right pane those to source, open beside the page that is shown. -->
<script lang="ts">
  import { here, withParams } from './router.svelte.js';
  import { ownLinks } from './site.js';

  const { html, tag = 'div', class: cls }: { html: string; tag?: 'div' | 'span'; class?: string } = $props();
  const word = $derived(here().params.get('word'));
  const base = $derived(withParams({ src: null, word: '' }).replace(/&/g, '&amp;'));
  // @tg: implements:: [[openspec:explorer#Source links in text]]
  // @tg: implements:: [[explorer#Source links open beside the page]]
  const source = $derived(here().path === '/source' ? null : withParams({ word: null, src: '' }).replace(/&/g, '&amp;'));
  const beside = $derived(source === null ? html : html.replace(/href="\/source\?at=([^"]*)"/g, (_, at: string) => `href="${source}${at}"`));
  const linked = $derived(ownLinks(beside).replace(/href="#word:([^"]*)"/g, (_, name: string) => `href="${base}${name}"${word !== null && decodeURIComponent(name) === word ? ' aria-current="true"' : ''}`));
</script>

<svelte:element this={tag} class={cls}>{@html linked}</svelte:element>
