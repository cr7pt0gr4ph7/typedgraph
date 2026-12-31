/** How a note file is read. */
export type NoteFormat = 'md' | 'adoc' | 'mdx' | 'rst' | 'qmd';

/** Which note files a caller knows: `shared` for the ones every host reads, `cli` for every one, as the CLI and the VS Code extension read them. */
export type NoteScope = 'shared' | 'cli';

interface NoteFile {
  /** Lower case, with the dot. */
  ext: string;
  format: NoteFormat;
  /** The family's usual spelling: a link that ends in it finds this file too when no file of that exact name exists. */
  usual: '.md' | '.adoc';
  /** Known in the `cli` scope alone; to Obsidian and the sidecar a file of this name is no note. */
  cliOnly?: true;
  /** Also scanned for code annotations by default, as `lat check` scans it. */
  scanned: boolean;
  /** A note only through a `notes` entry that ends in this extension, not through a folder or an open glob. */
  ownEntry?: true;
}

/** Every note extension. A new spelling is a new line here; the usual spelling of a family comes first. */
const NOTE_FILES: readonly NoteFile[] = [
  { ext: '.md', format: 'md', usual: '.md', scanned: false },
  { ext: '.markdown', format: 'md', usual: '.md', scanned: true },
  { ext: '.mdx', format: 'mdx', usual: '.md', scanned: true, ownEntry: true },
  { ext: '.rst', format: 'rst', usual: '.md', scanned: true, cliOnly: true, ownEntry: true },
  { ext: '.qmd', format: 'qmd', usual: '.md', scanned: true, ownEntry: true, cliOnly: true },
  { ext: '.rmd', format: 'qmd', usual: '.md', scanned: true, ownEntry: true, cliOnly: true },
  { ext: '.adoc', format: 'adoc', usual: '.adoc', scanned: false },
  { ext: '.asciidoc', format: 'adoc', usual: '.adoc', scanned: false },
];

/** What tg knows about a file by its extension, in any case; null when it is no note. */
// @lat: [[cli#Note extensions]]
// @tg: implements:: [[openspec:tg-cli#Note file extensions]]
export function noteFile(path: string, scope: NoteScope = 'cli'): Readonly<NoteFile> | null {
  const lower = path.toLowerCase();
  return NOTE_FILES.find((f) => lower.endsWith(f.ext) && (scope === 'cli' || !f.cliOnly)) ?? null;
}

/** Format of a note file by extension; a file with no note extension is read as Markdown. */
export function noteFormat(path: string, scope: NoteScope = 'cli'): NoteFormat {
  return noteFile(path, scope)?.format ?? 'md';
}

/** Whether a path ends in a note extension. */
export const isNoteFile = (path: string, scope: NoteScope = 'cli'): boolean => noteFile(path, scope) !== null;

/** Whether a path is a note read as Markdown: every spelling, and the formats converted to it, such as MDX, reStructuredText and Quarto. */
export const isMarkdownNote = (path: string): boolean => noteFile(path)?.usual === '.md';

/** Whether a path is an AsciiDoc note in any spelling. */
export const isAsciidocNote = (path: string): boolean => noteFile(path)?.usual === '.adoc';

/** A path without its note extension; `exactCase` keeps an extension in capitals. */
export function noteStem(path: string, scope: NoteScope = 'cli', exactCase = false): string {
  const ext = noteFile(path, scope)?.ext;
  return ext && (!exactCase || path.endsWith(ext)) ? path.slice(0, -ext.length) : path;
}

/** The names a link without an extension may mean, one list per family: `setup.md`, `setup.markdown`, … and `setup.adoc`, …. */
export function noteNames(name: string, scope: NoteScope = 'cli'): string[][] {
  return (['.md', '.adoc'] as const).map((usual) => NOTE_FILES.filter((f) => f.usual === usual && (scope === 'cli' || !f.cliOnly)).map((f) => name + f.ext));
}

/**
 * The other spellings a link that ends in the usual extension may mean when no file has that exact name: `setup.markdown`,
 * `setup.mdx` and `setup.rst` for `setup.md`. A Markdown link without an extension arrives as `.md`, an AsciiDoc one as `.adoc`.
 */
export function otherSpellings(path: string, scope: NoteScope = 'cli'): string[] {
  const file = noteFile(path, scope);
  if (!file || file.ext !== file.usual) return [];
  const stem = noteStem(path, scope);
  return noteNames(stem, scope).find((names) => names[0] === stem + file.ext)!.slice(1);
}
