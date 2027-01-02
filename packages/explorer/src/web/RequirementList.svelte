<!-- The requirements by capability, or by change for the pending ones. -->
<script lang="ts" module>
  export type Filter = 'all' | 'gaps' | 'pending';
</script>

<script lang="ts">
  // @tg: implements:: [[openspec:explorer#Requirement list]]
  import { tick, untrack } from 'svelte';
  import type { Change, Index, RequirementItem } from '../types.js';
  import { typeIcon } from '../icons.js';
  import { FRAMEWORK_IDS, frameworkOf, groupOf } from '../frameworks.js';
  import { capabilityOf } from '../links.js';
  import Icon from './Icon.svelte';
  import Mark from './Mark.svelte';
  import { here } from './router.svelte.js';
  import { requirementHref } from './site.js';
  import Switch from './Switch.svelte';
  import { complete, linkedAreas, plural } from './text.js';

  let { index, filter = $bindable() }: { index: Index; filter: Filter } = $props();
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  const id = $derived(here().params.get('id') ?? '');
  const own = $derived(id.split('#').slice(0, 2).join('#'));
  /** The first requirement of the capability that is shown as a whole; only pending when it has no active one. */
  const spec = $derived(index.capabilities.find((c) => same(c.id, capabilityOf(id) ?? ''))?.items[0]);
  const shown = $derived(spec ?? index.capabilities.flatMap((c) => c.items).find((i) => same(i.id, own)));
  const change = $derived(here().params.get('change') ?? shown?.change ?? null);
  const current = $derived((capabilityOf(groupOf(id)) ?? '').toLowerCase());
  const several = $derived(index.frameworks.length > 1);
  const gapsKnown = $derived(linkedAreas(index.show) !== '');
  const GAPS: Record<string, string> = { 'code and tests': 'with no code linked, or with a scenario that has no test', code: 'with no code linked', tests: 'with a scenario that has no test' };
  const filters = $derived<{ key: Filter; text: string; about: string }[]>([
    { key: 'all', text: 'All', about: 'Shows all requirements except the pending ones' },
    ...(gapsKnown ? [{ key: 'gaps' as const, text: 'Gaps', about: `Shows only requirements ${GAPS[linkedAreas(index.show)]}` }] : []),
    { key: 'pending', text: 'Pending', about: 'Shows only requirements that a pending change adds, modifies or removes' },
  ]);
  let open = $state.raw<Record<string, boolean>>({});
  let nav: HTMLElement;
  const uid = $props.id();
  const COMPLETE: Record<string, string> = { 'code and tests': 'code is linked, and every scenario has a test', code: 'code is linked', tests: 'every scenario has a test' };
  const size = (c: Change): number => c.added.length + c.modified.length + c.removed.length;

  interface Group { key: string; /** Above the first group of a framework, when there are several. */ framework: string; capability: string | null; label: string; count: string; about: string; specs: { id: string; name: string; text: string }[]; items: { item: RequirementItem; tag: string }[] }
  const nameOf = (i: string | undefined): string => frameworkOf(i ?? '').name;
  /** Groups with the name of their framework above the first of each, when there are several. */
  const headed = (list: Group[]): Group[] => list.map((g, i) => ({ ...g, framework: several && g.framework !== list[i - 1]?.framework ? g.framework : '' }));
  const groups = $derived.by((): Group[] => {
    if (filter === 'pending') {
      const changes = index.changes.map((c): Group => ({
        key: `change ${c.name}`.toLowerCase(), framework: nameOf((c.added[0] ?? c.modified[0] ?? c.removed[0])?.id), capability: null, label: c.name, count: String(size(c)), about: `${plural(size(c), 'requirement')} in this change`,
        // What only this change has is in no other list.
        specs: index.capabilities.filter((s) => !s.totals.requirements && s.items.some((i) => i.change === c.name)).map((s) => ({ id: s.id, name: s.name, text: `Overview of ${s.name}` })),
        items: [...c.added.map((item) => ({ item, tag: '' })), ...c.modified.map((item) => ({ item, tag: 'modified' })), ...c.removed.map((item) => ({ item, tag: 'removed or renamed' }))],
      }));
      // Drafts that belong to no change.
      const drafts = index.capabilities.flatMap((c): Group[] => {
        const items = c.items.filter((i) => i.status === 'pending' && !i.change).map((item) => ({ item, tag: '' }));
        return items.length ? [{ key: `drafts ${c.id}`.toLowerCase(), framework: nameOf(c.id), capability: c.id, label: c.name, count: String(items.length), about: plural(items.length, 'pending requirement'), specs: [{ id: c.id, name: c.name, text: 'Overview' }], items }] : [];
      });
      const pending = [...changes, ...drafts];
      return headed(FRAMEWORK_IDS.flatMap((f) => pending.filter((g) => g.framework === nameOf(`${f}:`))));
    }
    return headed(index.capabilities.flatMap((c): Group[] => {
      const items = c.items.filter((i) => (i.status === 'active' && (filter === 'all' || !complete(i))) || (i.status === 'retired' && filter === 'all')).map((item) => ({ item, tag: item.status === 'retired' ? 'out of scope' : '' }));
      const count = filter === 'gaps' || !gapsKnown ? String(items.length) : `${c.totals.complete} of ${c.totals.requirements}`;
      const about = filter === 'gaps' ? `${plural(items.length, 'requirement has', 'requirements have')} gaps` : !gapsKnown ? plural(items.length, 'requirement')
        : `${c.totals.complete} of ${plural(c.totals.requirements, 'requirement')} ${c.totals.complete === 1 ? 'is' : 'are'} complete (i.e. ${COMPLETE[linkedAreas(index.show)]})`;
      if (!items.length) return [];
      return [{ key: c.id.toLowerCase(), framework: nameOf(c.id), capability: c.id, label: c.name, count, about, specs: [{ id: c.id, name: c.name, text: 'Overview' }], items }];
    }));
  });

  // Following a link into a capability opens it.
  $effect(() => {
    if (!current) return;
    const opened = { [current]: true, [`drafts ${current}`]: true, ...(change && { [`change ${change}`.toLowerCase()]: true }) };
    untrack(() => (open = { ...open, ...opened }));
  });
  // Pending requirements are only in their own list.
  $effect(() => {
    const [to, pending] = [id, change !== null || shown?.status === 'pending'];
    untrack(() => {
      if (pending) filter = 'pending';
      else if (to && filter === 'pending') filter = 'all';
    });
  });
  // Only when the list comes or is filtered: opening another page leaves it where the reader has it.
  // @tg: implements:: [[openspec:explorer#Independent scrolling]] {reviewed: "fp:6e92c9c01457"}
  $effect(() => {
    void filter;
    // The group that an effect above opened is drawn only after this one.
    void tick().then(() => {
      nav?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  });
</script>

{#snippet row(item: RequirementItem)}
  <li><a href={requirementHref(item.id, item.change)} aria-current={item.change === change && same(own, item.id) ? 'page' : undefined}><Mark {item} /><span>{item.name}{#if item.gist}{' '}<span class="gist">{item.gist}</span>{/if}</span></a></li>
{/snippet}

<div bind:this={nav}>
  <Switch label="Filter" options={filters} value={filter} pick={(f) => (filter = f)} />
  <ul class="tree">
    {#each groups as g, i (g.key)}
      {const on = $derived(open[g.key] ?? false)}
      {#if g.framework}<li class="framework">{g.framework}</li>{/if}
      <li>
        <div class="cap">
          <button type="button" class="group" aria-expanded={on} aria-describedby={`${uid}-${i}`} data-capability={g.capability} onclick={() => (open = { ...open, [g.key]: !on })}>{g.label}</button>
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions: the button beside it does the same -->
          <span class="count" onclick={() => (open = { ...open, [g.key]: !on })}>{g.count}</span><span class="tip" role="tooltip" id={`${uid}-${i}`}>{g.about}</span>
          <svg class="chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
        </div>
        {#if on}
          <ul>
            {#each g.specs as s (s.id)}<li><a href={requirementHref(s.id)} aria-label={`Overview of ${s.name}`} aria-current={same(capabilityOf(id) ?? '', s.id) ? 'page' : undefined}><Icon of={{ ...typeIcon('Capability'), label: frameworkOf(s.id).group }} quiet /><span>{s.text}</span></a></li>{/each}
            {#each g.items as { item, tag } (`${item.id} ${tag}`)}
              {#if filter === 'pending' || tag}<li class="tagged"><ul>{@render row(item)}</ul>{#if tag}<span class="muted">{tag}</span>{/if}</li>{:else}{@render row(item)}{/if}
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
  {#if filter === 'pending' && groups.length === 0}<p class="muted">No pending requirements.</p>{/if}
  {#if filter === 'gaps' && groups.length === 0}<p class="muted">No gaps.</p>{/if}
</div>
