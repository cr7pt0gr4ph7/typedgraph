import type { SpecIndex } from '../openspec/index.js';
import { mergeSchemas, primaryTypes, withSupertypes, type SchemaSet } from '../schema/schema.js';
import { st, styledMessage, type StyledPart, type StyledText } from '../styling.js';
import type { LatIndex } from './index.js';
import type { SectionProps } from './properties.js';

export type SectionPropertyFindingKind = 'undeclared-property' | 'value-not-allowed' | 'unexpected-list';

/** A property written below a heading that the ontology does not allow there. */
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

const show = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/**
 * Check the properties written in comments below headings against the ontology: those of the section's types and
 * their supertypes, then those of a declared `Section` type, which hold for every section, requirement and scenario.
 * Only written properties are checked, not the ones tg derives; without a declaration for any of the types there is
 * nothing to check against.
 */
// @tg: implements:: [[openspec:section-properties#Ontology check of section properties]]
export function checkSectionProperties(index: LatIndex, specs: SpecIndex | null | undefined, set: SchemaSet): SectionPropertyFinding[] {
  const out: SectionPropertyFinding[] = [];
  const check = (types: string[], file: string, own: SectionProps | undefined) => {
    if (!own) return;
    const written = primaryTypes(types, set.aliases);
    const schema = mergeSchemas([...withSupertypes(written, set), ANY_SECTION], set.schemas);
    if (!schema) return;
    for (const [name, value] of Object.entries(own.values)) {
      const push = (kind: SectionPropertyFindingKind, m: StyledText) => out.push({ kind, file, line: own.lines[name]!, ...styledMessage(m) });
      const p = schema.properties.find((x) => x.name === name);
      if (!p) {
        const declared = schema.properties.map((x) => st.prop(x.name));
        push('undeclared-property', st`property '${st.prop(name)}' is declared neither for ${written.length ? st`${st.join(written.map(st.type), ' or ')} nor for every ${st.type(ANY_SECTION)}` : st`this section's type nor for every ${st.type(ANY_SECTION)}`}${declared.length ? st` (declared: ${st.join(declared)})` : ''}`);
        continue;
      }
      const values = Array.isArray(value) ? value : [value];
      if (Array.isArray(value) && !p.many) push('unexpected-list', st`property '${st.prop(name)}' holds a list but is not declared many`);
      if (p.values && !values.every((x) => p.values!.some((a) => String(a) === String(x)))) push('value-not-allowed', st`property '${st.prop(name)}' is ${st.propValue(show(value))}; allowed: ${st.join(p.values.map((x) => st.propValue(show(x))))}`);
    }
  };
  for (const s of [...index.sections(), ...index.noteSectionsWithProps(specs)]) check(index.typesOf(s), s.filePath, s.props);
  for (const r of specs?.requirements() ?? []) {
    check([r.kind === 'decision' ? 'Decision' : 'Requirement', ...(r.labels ?? [])], r.file, r.own);
    for (const sc of r.scenarios) check(['Scenario', ...(sc.labels ?? [])], sc.file, sc.own);
  }
  return out;
}
