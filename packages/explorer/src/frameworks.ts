import type { SpecFrameworkId, SpecRequirement } from '@typedgraph/core';
import { escapeRegExp } from './escape.js';

// @lat: [[explorer#Framework differences in one place]]
// @tg: implements:: [[explorer#Framework differences in one place]]
// Everything in which the explorer treats one spec framework unlike another. No Node here: the browser uses it too.

/** A framework that holds requirements. Decision records are design docs and have no entry. */
export type FrameworkId = Exclude<SpecFrameworkId, 'adr'>;

interface Framework {
  /** Short, to stand in a sentence. */
  name: string;
  /** What a group of requirements is called, and several of them. */
  group: string;
  groups: string;
  /** The heading above what a group is for, if its files have one. */
  purpose: RegExp | null;
  /** Whether every requirement needs a scenario. Elsewhere one without is proven by a test of its own. */
  scenarios: boolean;
  /** Whether requirements can be pending in a change. */
  changes: boolean;
}

/** In the order in which they are shown. */
const FRAMEWORKS: Record<FrameworkId, Framework> = {
  openspec: { name: 'OpenSpec', group: 'Capability', groups: 'capabilities', purpose: /^Purpose$/i, scenarios: true, changes: true },
  speckit: { name: 'Spec Kit', group: 'Feature', groups: 'features', purpose: null, scenarios: false, changes: false },
  kiro: { name: 'Kiro', group: 'Feature', groups: 'features', purpose: /^Introduction$/i, scenarios: false, changes: false },
  bmad: { name: 'BMAD', group: 'Group', groups: 'groups', purpose: null, scenarios: false, changes: false },
  gsd: { name: 'GSD', group: 'Group', groups: 'groups', purpose: null, scenarios: false, changes: false },
  openflow: { name: 'OpenFlow', group: 'Capability', groups: 'capabilities', purpose: null, scenarios: false, changes: true },
};
export const FRAMEWORK_IDS = Object.keys(FRAMEWORKS) as FrameworkId[];

/** The framework of a requirement's or group's id; an id without a scheme is OpenSpec's. */
export function frameworkOf(id: string): Framework & { id: FrameworkId } {
  const scheme = id.slice(0, Math.max(0, id.indexOf(':'))).toLowerCase();
  const fw = FRAMEWORK_IDS.find((f) => f === scheme) ?? 'openspec';
  return { id: fw, ...FRAMEWORKS[fw] };
}

/** The id of a requirement's group, such as `kiro:auth`. */
export const groupOf = (id: string): string => id.split('#')[0]!;

const LABELS: Record<string, string> = {
  UserStory: 'User story', FunctionalRequirement: 'Functional requirement', NonFunctionalRequirement: 'Non-functional requirement',
  SuccessCriterion: 'Success criterion', AcceptanceCriterion: 'Acceptance criterion', BehaviorScenario: 'Behavior scenario', Story: 'Story',
};
/** What a requirement is called in its framework. */
export const kindOf = (r: SpecRequirement): string => LABELS[r.labels?.[0] ?? ''] ?? 'Requirement';

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** What the file says about a requirement or decision record besides its text. */
export function factsOf(r: SpecRequirement): string[] {
  const p = r.props ?? {};
  return [
    p.priority && `Priority ${p.priority}`, p.criticality && `Criticality ${p.criticality}`, p.category, p.clarification && 'Needs clarification',
    p.status && capital(p.status), p.done === 'true' && 'Checked off', r.kind !== 'decision' && r.status === 'retired' && 'Out of scope',
    p.adrStatus && capital(p.adrStatus), p.date,
  ].filter((f): f is string => !!f);
}

/** The name of a requirement with its title, where the name alone is a number: `US1: Sign in`. */
export const titleOf = (r: SpecRequirement): string => (r.props?.title ? `${r.name}: ${r.props.title}` : r.name);

const GIST = 70;
/** The start of the text, for a requirement that is named by a number alone; else empty. */
export function gistOf(r: SpecRequirement): string {
  if ((r.framework ?? 'openspec') === 'openspec' || r.props?.title) return '';
  return r.text.length > GIST ? `${r.text.slice(0, GIST).replace(/\s+\S*$/, '')}…` : r.text;
}

/** The text of a requirement as Markdown, from the lines of its file: without its heading, list mark and name. */
export function requirementText(r: SpecRequirement, lines: string[]): string {
  const [first = '', ...rest] = lines;
  if ((r.framework ?? 'openspec') === 'openspec') return rest.join('\n');
  // A scenario of OpenFlow is data, which the reader puts into words; a table row means nothing without its header.
  if (r.framework === 'openflow' && /(^|\/)spec\.md$/.test(r.file)) return r.text.replace(/(^|\s+)(Given|When|Then) (?=\S)/g, (_, gap: string, word: string) => `${gap && '  \n'}**${word}** `);
  if (/^\s*\|/.test(first)) return r.text;
  const titled = /^\s*#/.test(first) && (r.framework !== 'bmad' || r.labels?.[0] === 'Story');
  let own = first.replace(new RegExp(`^\\s*(?:[-*]\\s+|#+\\s+)?(?:\\[[ x]\\]\\s+)?(?:\\*\\*)?${escapeRegExp(r.name)}(?:\\*\\*)?\\s*[:.\\-–—]?\\s*`, 'i'), '');
  // `**FR1: Sign in** …`: the mark that opened stood before the name.
  if ((own.match(/\*\*/g)?.length ?? 0) % 2) own = `**${own}`;
  // Scenarios and the status are shown by themselves, which leaves their headings with nothing below.
  const kept = (titled ? rest : [own, ...rest]).filter((l) => !r.scenarios.length || !/^\s*(#{2,6}\s+Acceptance Criteria|\*\*Acceptance Scenarios\*\*:?)\s*$/i.test(l)).join('\n');
  return r.props?.status ? kept.replace(/^(##\s+Status\s*\n\s*\n*.+|Status:.*)$/im, '') : kept;
}

/** The text of a scenario as Markdown: without its heading or number. */
export function scenarioText(r: SpecRequirement, lines: string[]): string {
  const [first = '', ...rest] = lines;
  return (r.framework ?? 'openspec') === 'openspec' ? rest.join('\n') : [first.replace(/^\s*\d+\.\s+/, ''), ...rest].join('\n');
}

const STEP = /\*\*(GIVEN|WHEN|THEN|AND|BUT)\*\*:?/i;
const word = (s: string): string => capital(s.toLowerCase());

/** The steps of a scenario, which stand in a list or in one sentence; null when it holds anything else. */
export function stepsOf(text: string): { word: string; text: string }[] | null {
  const out: { word: string; text: string }[] = [];
  const parts = text.trim().split(new RegExp(STEP.source, 'gi'));
  if (parts.length > 1 && !parts[0]) {
    for (let i = 1; i < parts.length; i += 2) out.push({ word: word(parts[i]!), text: parts[i + 1]!.replace(/\s+/g, ' ').trim().replace(/,$/, '') });
    return out;
  }
  for (const line of text.split('\n')) {
    const m = new RegExp(`^\\s*[-*]\\s+${STEP.source}\\s*(.*)$`, 'i').exec(line);
    if (m) out.push({ word: word(m[1]!), text: m[2]! });
    else if (!line.trim()) continue;
    else if (out.length && /^\s+[^\s\-*`~|>]/.test(line)) out[out.length - 1]!.text += ` ${line.trim()}`;
    else return null;
  }
  return out.length ? out : null;
}
