<script lang="ts">
  import type { Index } from '../types.js';
  import { docHref } from './site.js';

  const { index }: { index: Index } = $props();
</script>

<div class="empty">
  <h1>No requirements yet</h1>
  <p><code>tg</code> finds no specs with requirements in this project.</p>
  {#if index.docs[0]}<p>You can still <a href={docHref(index.docs[0].id)}>read the design docs</a>.</p>{/if}
</div>
