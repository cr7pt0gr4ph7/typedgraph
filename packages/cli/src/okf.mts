import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteFile, noteFormat, type OkfNote } from '@typedgraph/core';
import { parseNote } from '@typedgraph/node-vault';
import { walkProject } from './walk.mjs';

/**
 * Read every `.md` file under `dir` with its frontmatter parsed as YAML, plus the paths of all other files. An export
 * asks for `.markdown` notes too, and for AsciiDoc ones to report them as left out; in a bundle neither is a concept.
 */
export function readOkfNotes(dir: string, extensions: readonly string[] = ['.md']): { notes: OkfNote[]; others: string[] } {
  const notes: OkfNote[] = [];
  const others: string[] = [];
  for (const path of walkProject(dir)) {
    if (!extensions.includes(noteFile(path)?.ext ?? '')) {
      others.push(path);
      continue;
    }
    notes.push(parseNote(path, readFileSync(join(dir, path), 'utf8'), noteFormat(path) === 'adoc' ? 'adoc' : 'md'));
  }
  return { notes, others };
}
