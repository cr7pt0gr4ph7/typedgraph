import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { run, type Io } from '../../src/cli.mjs';

type TgOptions = {
  cwd: string;
  args: string[];
  stdin?: string;
  /** Put what it wrote to stderr in `out` too, in the order written, and leave `err` empty. */
  merged?: 'stdout+stderr' | null;
};

/** What a run may change from the defaults: an empty environment, no terminal, no role. */
export type TgContext = Partial<Omit<Io, 'cwd' | 'out' | 'err'>>;

type TgResult = {
  code: number;
  out: string;
  err: string;
};

/** Run `tg` in this process, in `cwd`. Returns the exit code and what it wrote. */
export async function tg({ cwd, args, stdin, merged }: TgOptions, ctx?: TgContext): Promise<TgResult> {
  let out = '';
  let err = '';
  const code = await run(args, { env: {}, interactive: false, ...ctx, ...(stdin !== undefined && { stdin: () => stdin }), cwd, out: (t) => (out += t), err: (t) => (merged ? (out += t) : (err += t)) });
  return { code, out, err };
}

/** Write these files, given as path to content, into `dir`, making the folders they need. */
export function write(dir: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/** Make a new temporary folder with these files, given as path to content, and return its path. */
export function folder(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'tg-test-'));
  write(dir, files);
  return dir;
}
