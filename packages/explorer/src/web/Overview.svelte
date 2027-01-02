<!-- The figures of `tg trace`, for each spec framework by itself, and the pending changes. -->
<script lang="ts">
  // @tg: implements:: [[openspec:explorer#Overview page]]
  // @tg: implements:: [[openspec:explorer-frameworks#Figures per framework]] {confidence: partial}
  import { frameworkOf } from '../frameworks.js';
  import { typeIcon } from '../icons.js';
  import type { Index } from '../types.js';
  import Figures from './Figures.svelte';
  import Icon from './Icon.svelte';
  import NoSpecs from './NoSpecs.svelte';
  import { requirementHref } from './site.js';
  import { linkedAreas, plural } from './text.js';

  const { index }: { index: Index } = $props();
  const pending = $derived(index.capabilities.some((c) => c.items.some((i) => i.status === 'pending')));
</script>

{#snippet changes()}
  <section>
    <h2>Pending changes</h2>
    {#if index.changes.length === 0}<p class="muted">No unarchived change touches a requirement.</p>{/if}
    <ul class="changes">
      {#each index.changes as c (c.name)}
        {const first = $derived(c.added[0] ?? c.modified[0] ?? c.removed[0]!)}
        {const counts = $derived([c.added.length && `${c.added.length} added`, c.modified.length && `${c.modified.length} modified`, c.removed.length && `${c.removed.length} removed or renamed`].filter(Boolean))}
        <li class="entry"><Icon of={typeIcon('Change')} /><a data-change={c.name} href={requirementHref(first.id, first.change)}>{c.name}</a><span class="muted">{plural(c.added.length + c.modified.length + c.removed.length, 'requirement')}: {counts.join(', ')}</span></li>
      {/each}
    </ul>
    {#if pending && linkedAreas(index.show)}<p class="muted small">Pending requirements are not counted in the figures above.</p>{/if}
  </section>
{/snippet}

{#if index.frameworks.length === 0}
  <NoSpecs {index} />
{:else if index.frameworks.length === 1}
  {const framework = $derived(frameworkOf(`${index.frameworks[0]!.id}:`))}
  <div class="wide"><Figures {index} of={index.frameworks[0]!} named={false} aside={framework.changes ? changes : undefined} /></div>
{:else}
  <div class="wide">
    <h1 tabindex="-1">Requirements by spec framework</h1>
    <p class="muted">A link says that code or a test names the requirement, not that the code is right or the test passes.</p>
    {#each index.frameworks as f (f.id)}<div class="figures-of"><Figures {index} of={f} named /></div>{/each}
    {#if index.changes.length}<div class="figures-of">{@render changes()}</div>{/if}
  </div>
{/if}
