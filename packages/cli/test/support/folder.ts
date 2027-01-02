import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

/** Make a new temporary folder with these files, given as path to content, and return its path. It is removed after the tests of the file. */
export function folder(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-test-'));
  removeAfterTests(dir);
  write(dir, files);
  return dir;
}
