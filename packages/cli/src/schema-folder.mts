import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isSchemaNote, misnamedSchemaNotes, MISSING_ONTOLOGY, noOntologyMessage, type Diagnostic, type NoteInput } from '@typedgraph/core';
import type { ExistingNote } from '@typedgraph/core/src/shacl.js';
import { parseNote } from '@typedgraph/node-vault';
import type { Ctx } from './cli.mjs';

/** Finding code of `tg validate` and `tg ontology check`, and the code `--ignore` takes in `tg cypher` and `tg ontology`, when there is no ontology to read. */
export { MISSING_ONTOLOGY };

/**
 * The "No ontology declared" message of `tg ontology` when `folder` (relative
 * to `root`, with a trailing slash) gives no schema notes (`isSchemaNote` in
 * core): it is missing, is not a directory, or none of the markdown notes
 * directly inside it has frontmatter that parses as a YAML mapping; null when
 * it holds at least one.
 */
// @tg: implements:: [[openspec:tg-cli#Schema folder required]]
// @tg: implements:: [[cli#Code ontology#Schema folder required]] {since: "2026-11-26"}
// @lat: [[cli#Code ontology#Schema folder required]]
export function missingOntology(root: string, folder: string): string | null {
  const notes = readSchemaNotes(root, folder);
  return notes.some((n) => isSchemaNote(n, folder)) ? null : noOntologyMessage(folder, notes, misnamedIn(root, folder));
}

/** A warning for each `.markdown` file in the schema folder that looks like a schema note, as `tg validate` reports it. */
export function misnamedIn(root: string, folder: string): Diagnostic[] {
  return misnamedSchemaNotes(readSchemaNotes(root, folder, '.markdown').map((n) => ({ path: n.path, hasFrontmatter: n.frontmatter != null || !!n.frontmatterError })), folder);
}

/** Those warnings as lines for stderr. */
export const misnamedWarnings = (ctx: Ctx, root: string, folder: string): string => misnamedIn(root, folder).map((d) => `${ctx.fmt.warning('warning')} ${d.path}: ${d.message}.\n`).join('');

/** A markdown note directly in the schema folder, with its frontmatter parsed as `tg validate` parses it. */
export type SchemaFolderNote = ExistingNote & Required<Pick<NoteInput, 'frontmatterError'>>;

/** Markdown notes directly in the schema folder, by default the `.md` ones that schemas are read from, with parsed frontmatter, or why it could not be read. */
export function readSchemaNotes(vault: string, folder: string, extension: '.md' | '.markdown' = '.md'): SchemaFolderNote[] {
  const dir = join(vault, folder);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir)
    .filter((f) => (extension === '.md' ? f.endsWith('.md') : f.toLowerCase().endsWith(extension)) && statSync(join(dir, f)).isFile())
    .sort()
    .map((f) => {
      const { path, text, frontmatter, frontmatterError } = parseNote(`${folder}${f}`, readFileSync(join(dir, f), 'utf8'), 'md');
      return { path, text, frontmatter, frontmatterError };
    });
}

