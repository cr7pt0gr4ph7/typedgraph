import type { Annotation } from '../code/annotations.js';
import { elementProperties, latElementNodes, specElementNodes } from '../elements/nodes.js';
import type { SpecIndex } from '../openspec/index.js';
import { mergeSchemas, primaryTypes, withSupertypes, type SchemaSet } from '../schema/schema.js';
import { st, styledMessage, type StyledPart, type StyledText } from '../styling.js';
import type { LatIndex } from './index.js';
import type { SectionProps } from './properties.js';

export type SectionPropertyFindingKind = 'undeclared-property' | 'value-not-allowed' | 'unexpected-list';

/** A property written in a comment that the ontology does not allow there. */
export interface SectionPropertyFinding {
  kind: SectionPropertyFindingKind;
  /** Project-relative path with extension. */
  file: string;
  /** 1-based line of the comment. */
  line: number;
  message: string;
  /** `message` as styled pieces, for colored output. */
  messageParts?: StyledPart[];
}

/** The type whose properties every section, requirement and scenario may carry, whatever its own type. */
const ANY_SECTION = 'Section';

/** Where a property is not declared: neither for the types of its node nor, on a section, for every section. */
const where = (types: string[], section: boolean): StyledText => {
  const own = types.length ? st.join(types.map(st.type), ' or ') : st`this section's type`;
  return section ? st`declared neither for ${own} nor for every ${st.type(ANY_SECTION)}` : st`not declared for ${own}`;
};

const show = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/**
 * Check the properties written in `@tg:` comments against the ontology: those of the types of the node that carries
 * them and their supertypes, then, for a section, requirement or scenario, those of a declared `Section` type.
 * Only written properties are checked, not the ones tg derives; without a declaration for any of the types there is
 * nothing to check against.
 */
// @tg: implements:: [[openspec:section-properties#Ontology check of section properties]]
export function checkSectionProperties(index: LatIndex, specs: SpecIndex | null | undefined, set: SchemaSet, annotations: readonly Annotation[] = []): SectionPropertyFinding[] {
  const out: SectionPropertyFinding[] = [];
  const check = (types: string[], file: string, own: SectionProps | undefined, section = true) => {
    if (!own) return;
    const written = primaryTypes(types, set.aliases);
    const schema = mergeSchemas([...withSupertypes(written, set), ...(section ? [ANY_SECTION] : [])], set.schemas);
    if (!schema) return;
    for (const [name, value] of Object.entries(own.values)) {
      const push = (kind: SectionPropertyFindingKind, m: StyledText) => out.push({ kind, file, line: own.lines[name]!, ...styledMessage(m) });
      const p = schema.properties.find((x) => x.name === name);
      if (!p) {
        const declared = schema.properties.map((x) => st.prop(x.name));
        push('undeclared-property', st`property '${st.prop(name)}' is ${where(written, section)}${declared.length ? st` (declared: ${st.join(declared)})` : ''}`);
        continue;
      }
      const values = Array.isArray(value) ? value : [value];
      if (Array.isArray(value) && !p.many) push('unexpected-list', st`property '${st.prop(name)}' holds a list but is not declared many`);
      if (p.values && !values.every((x) => p.values!.some((a) => String(a) === String(x)))) push('value-not-allowed', st`property '${st.prop(name)}' is ${st.propValue(show(value))}; allowed: ${st.join(p.values.map((x) => st.propValue(show(x))))}`);
    }
  };
  const written = [...index.files.values()].some((f) => f.elementProps.length) || !!specs?.elementProps().length;
  const nodes = written ? [...latElementNodes(index, set), ...(specs ? specElementNodes(specs, set) : [])] : [];
  const elements = elementProperties(index, specs, nodes);
  for (const n of nodes) check(n.labels, n.file, elements.of.get(n.id), false);
  for (const s of index.sections()) check(index.typesOf(s), s.filePath, elements.outside(s.filePath, s.props));
  for (const s of index.noteSectionsWithProps(specs)) check(index.typesOf(s), s.filePath, s.props);
  for (const n of index.notesWithProps()) check(n.types, n.path, n.props, false);
  for (const a of annotations) check([a.source.kind === 'symbol' ? 'CodeSymbol' : 'CodeFile'], a.file, a.props, false);
  for (const r of specs?.requirements() ?? []) {
    check([r.kind === 'decision' ? 'Decision' : 'Requirement', ...(r.labels ?? [])], r.file, elements.outside(r.file, r.own));
    for (const sc of r.scenarios) check(['Scenario', ...(sc.labels ?? [])], sc.file, elements.outside(sc.file, sc.own));
  }
  return out;
}
