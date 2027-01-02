<!-- Filled when complete, an open ring for a gap, a square for a pending requirement; an empty ring for one out of scope. -->
<script lang="ts">
  import type { RequirementItem } from '../types.js';
  import { complete, stateText } from './text.js';

  const { item }: { item: RequirementItem } = $props();
  const text = $derived((item.status === 'retired' ? ['Out of scope'] : [item.change ? `Pending in ${item.change}.` : item.status === 'pending' && 'Pending.', stateText(item)]).filter(Boolean).join(' '));
  const unknown = $derived(item.status === 'retired' || (item.code === null && item.tested === null));
</script>

{#if text}
  <svg class={['mark', unknown ? 'plain' : complete(item) ? 'ok' : 'gap']} role="img" aria-label={text} width="12" height="12" viewBox="0 0 12 12">
    {#if item.status === 'pending'}<rect x="2" y="2" width="8" height="8" />{:else}<circle cx="6" cy="6" r="4.5" />{/if}
  </svg>
{/if}
