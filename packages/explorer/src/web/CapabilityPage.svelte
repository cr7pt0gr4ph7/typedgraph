<!-- A capability as a whole: what it is for, its requirements in short, and the docs on it. -->
<script lang="ts">
  // @tg: implements:: [[openspec:explorer#Capability page]] {reviewed: "fp:6ed72a6006f0"}
  import { frameworkOf } from '../frameworks.js';
  import { typeIcon } from '../icons.js';
  import type { CapabilityView, ListedRequirement } from '../types.js';
  import FilePath from './FilePath.svelte';
  import Html from './Html.svelte';
  import Icon from './Icon.svelte';
  import Mark from './Mark.svelte';
  import MarkdownView from './MarkdownView.svelte';
  import SectionItem from './SectionItem.svelte';
  import { requirementHref } from './site.js';
  import { codeParts, plural } from './text.js';
  import ViewSwitch from './ViewSwitch.svelte';

  const { spec, markdown, docs }: { spec: CapabilityView; markdown: boolean; docs: boolean } = $props();
  const active = $derived(spec.requirements.filter((r) => r.status === 'active'));
  const pending = $derived(spec.requirements.filter((r) => r.status === 'pending'));
  const retired = $derived(spec.requirements.filter((r) => r.status === 'retired'));
  const framework = $derived(frameworkOf(spec.id));
  /** A capability that only a change has is described by what that change adds. */
  const counted = $derived(active.length ? active : pending);
  const changes = $derived([...new Set(pending.flatMap((r) => r.change ?? []))]);
  const withCode = $derived(counted.some((r) => r.code === null) ? null : counted.filter((r) => r.code).length);
  const scenarios = $derived(counted.reduce((n, r) => n + r.scenarios, 0));
  const tested = $derived(counted.some((r) => r.testedScenarios === null) ? null : counted.reduce((n, r) => n + r.testedScenarios!, 0));
  /** Where a requirement needs no scenario, the requirements are what is tested. */
  const whole = $derived(tested === null || framework.scenarios ? null : counted.filter((r) => r.tested).length);
  const tests = (of: number, all: number): string => `${of} of ${plural(all, 'scenario')} ${all === 1 ? 'has' : 'have'} a test`;
</script>

{#snippet list(items: ListedRequirement[])}
  <ul class="requirements">
    {#each items as r (`${r.id} ${r.change}`)}
      <li>
        <Mark item={r} />
        <div>
          <h3><a class="told" href={requirementHref(r.id, r.change)}>{r.name}</a>{#if r.change && active.length}<span class="tag">added by {r.change}</span>{/if}</h3>
          <p>{#each codeParts(r.about) as t}{#if t.as === 'code'}<code>{t.text}</code>{:else}{t.text}{/if}{/each}</p>
          <p class="figures">
            {#if r.status === 'retired'}<span>Out of scope</span>{:else}
            {#if r.places !== null}<span class={r.places ? 'ok' : 'gap-text'}>{r.places ? `Code linked in ${plural(r.places, 'place')}` : 'No code linked'}</span>{/if}
            {#if r.testedScenarios !== null}<span class={r.tested ? 'ok' : 'gap-text'}>{r.scenarios === 1 ? `Its scenario has ${r.tested ? 'a' : 'no'} test` : r.scenarios ? tests(r.testedScenarios, r.scenarios) : framework.scenarios ? 'No scenarios' : r.tested ? 'Tested' : 'No test'}</span>{/if}
            {/if}
          </p>
        </div>
      </li>
    {/each}
  </ul>
{/snippet}

<article class={{ filled: markdown }}>
  <p class="crumbs">{#each spec.files as file, i (file)}{i > 0 ? ', ' : ''}<FilePath {file} />{/each}</p>
  <div class="heading"><h1 tabindex="-1">{spec.name}</h1><ViewSwitch /></div>
  <ul class="types"><li><Icon of={typeIcon('Capability')} quiet />{framework.group}</li></ul>
  <ul class="state">
    {#if withCode !== null}<li class={withCode === counted.length ? 'ok' : 'gap-text'}>Code linked for {withCode} of {plural(counted.length, 'requirement')}</li>{/if}
    {#if whole !== null}<li class={whole === counted.length ? 'ok' : 'gap-text'}>{whole} of {plural(counted.length, 'requirement')} {counted.length === 1 ? 'is' : 'are'} tested</li>
    {:else if tested !== null}<li class={tested === scenarios ? 'ok' : 'gap-text'}>{tests(tested, scenarios)}</li>{/if}
    {#if spec.explained !== null}<li class={spec.explained ? 'ok' : 'muted'}>{spec.explained ? `Explained in ${plural(spec.explained, 'section')}` : 'No design intent linked'}</li>{/if}
  </ul>
  {#if !active.length && pending.length && !changes.length}<p class="note">All of it is pending.</p>{/if}
  {#if !active.length && changes.length}<p class="note">Pending in the {changes.length === 1 ? 'change' : 'changes'} <strong>{changes.join(', ')}</strong>.</p>{/if}
  {#if markdown}
    {#each spec.files as file (file)}{#if spec.files.length > 1}<p class="crumbs"><FilePath {file} /></p>{/if}<MarkdownView {file} line={null} />{/each}
  {:else}
    <Html class="text statement" html={spec.html} />
    {#if counted.length}<h2>Requirements</h2>{@render list(counted)}{/if}
    {#if active.length && pending.length}<h2>Pending requirements</h2>{@render list(pending)}{/if}
    {#if retired.length}<h2>Out of scope</h2>{@render list(retired)}{/if}
    {#if docs}
      <h2>Design intent</h2>
      {#if spec.intent.length}<ul class="links">{#each spec.intent as s (s.id)}<SectionItem {s} how={s.how} />{/each}</ul>{:else}<p class="muted">No design doc lists this spec or links to one of its requirements.</p>{/if}
    {/if}
  {/if}
</article>
