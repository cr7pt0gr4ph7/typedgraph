import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteFile, noteFormat, type OkfNote } from '@typedgraph/core';
import { parseNote } from '@typedgraph/node-vault';
import { walkProject } from './walk.mjs';

/**
 * Read every `.md` file under `dir` with its frontmatter parsed as YAML, plus the paths of all other files. An export
 * asks for notes in every format, to report those it leaves out; in a bundle only `.md` files are concepts.
 */
export function readOkfNotes(dir: string, isNote: (path: string) => boolean = (path) => noteFile(path)?.ext === '.md'): { notes: OkfNote[]; others: string[] } {
  const notes: OkfNote[] = [];
  const others: string[] = [];
  for (const path of walkProject(dir)) {
    if (!isNote(path)) {
      others.push(path);
      continue;
    }
    notes.push(parseNote(path, readFileSync(join(dir, path), 'utf8'), noteFormat(path) === 'adoc' ? 'adoc' : 'md'));
  }
  return { notes, others };
}
