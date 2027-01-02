import { join } from 'node:path';
import { read } from './folder.js';

/** The root folder of this repository, for tests that read its own docs, templates and baselines. */
export const REPO = join(import.meta.dirname, '../../../..');

/** A schema note of the ontology bundled with tg, such as `code-types.md`, as `tg init` writes it with the default folders. */
export function bundled(name: string): string {
  return read(REPO, 'packages/cli/templates/ontology', name).replaceAll('{{templates-folder}}', 'Templates/').replaceAll('{{schema-folder}}', 'Types/');
}
