import { noteFile } from '@typedgraph/core';

/** Whether a vault file is a note by its name: Markdown (`.md`, `.markdown`) or, unless `asciidoc` is false, AsciiDoc (`.adoc`, `.asciidoc`). */
// @tg: implements:: [[openspec:tg-cli#Note file extensions]]
export function isVaultNote(path: string, asciidoc = true): boolean {
  const format = noteFile(path, 'shared')?.format;
  return format === 'md' || (asciidoc && format === 'adoc');
}
