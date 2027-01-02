import { run } from '../../src/cli.mjs';

/** Run `tg` in this process, in `cwd`, with an empty environment and no terminal. Returns the exit code and what it wrote. */
export async function tg(cwd: string, args: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await run(args, { cwd, out: (t) => (out += t), err: (t) => (err += t), env: {}, interactive: false });
  return { code, out, err };
}
