import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { afterAll } from 'vitest';

const made: string[] = [];
afterAll(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Remove this folder when the tests of the file are done; `folder` does it for the ones it makes. */
export function removeAfterTests(dir: string): void {
  made.push(dir);
}

/** Write these files, given as path to content, into `dir`, making the folders they need. */
export function write(dir: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/** The text of a file, given by its folder and its path in there. */
export function read(dir: string, ...path: string[]): string {
  return readFileSync(join(dir, ...path), 'utf8');
}

/** The paths of all files below `dir`, relative to it and sorted. */
export function files(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => relative(dir, join(e.parentPath, e.name)))
    .sort();
}

/**
 * Everything below `dir`: its folders, and its files with their content and time of change. Two of them are equal when
 * nothing was written in between, not even the same content again. `except` names a folder or file to leave out.
 */
export function snapshot(dir: string, { except }: { except?: string } = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = relative(dir, join(e.parentPath, e.name));
    if (path === except || path.startsWith(`${except}/`)) continue;
    out[path] = e.isDirectory() ? 'folder' : `${statSync(join(dir, path)).mtimeMs}:${readFileSync(join(dir, path), 'latin1')}`;
  }
  return out;
}

/** Replace the first `from` in a file of `dir` with `to`. Throws when the file does not have it, so an edit cannot silently do nothing. */
export function edit(dir: string, path: string, from: string, to: string): void {
  const text = read(dir, path);
  if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
  writeFileSync(join(dir, path), text.replace(from, () => to));
}

/** Make a new temporary folder with these files, given as path to content, and return its path. It is removed after the tests of the file. */
export function folder(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-test-'));
  removeAfterTests(dir);
  write(dir, files);
  return dir;
}
