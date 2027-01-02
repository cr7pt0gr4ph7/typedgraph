<script lang="ts">
  import { onMount } from 'svelte';
  import type { DocFile, Index } from '../types.js';
  import { docHref } from './site.js';

  const { index, id }: { index: Index; id: string } = $props();
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  const file = $derived(id.split('#')[0]!);
  const isOpen = (d: DocFile): boolean => [d.id, d.file, d.file.replace(/\.md$/, '')].some((x) => same(x, file));
  const folders = $derived([...new Set(index.docs.map((d) => d.folder))]);
  let nav: HTMLElement;

  // Only when the list comes: opening another section leaves it where the reader has it.
  onMount(() => {
    nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
</script>

<div bind:this={nav}>
  {#each folders as folder (folder)}
  <p class="top muted">{folder}</p>
  <ul class="tree docs">
    {#each index.docs.filter((d) => d.folder === folder) as d (d.file)}
      <li>
        <a href={docHref(d.id)} aria-current={same(id, d.id) ? 'page' : undefined} class={{ on: isOpen(d) }}><span>{d.file.slice(folder.length + 1).replace(/\.md$/, '')}</span></a>
        {#if isOpen(d) && d.sections.length}<ul>{#each d.sections as s (s.id)}<li><a class={`d${Math.min(s.depth, 5)}`} href={docHref(s.id)} aria-current={same(id, s.id) ? 'page' : undefined}><span>{s.title}</span></a></li>{/each}</ul>{/if}
      </li>
    {/each}
  </ul>
  {/each}
</div>
