import { run, type Io } from '../../src/cli.mjs';

type TgOptions = {
  cwd: string;
  args: string[];
  stdin?: string;
};

/** What a run may change from the defaults: an empty environment, no terminal, no role. */
type TgContext = Partial<Omit<Io, 'cwd' | 'out' | 'err'>>;

type TgResult = {
  code: number;
  out: string;
  err: string;
};

/** Run `tg` in this process, in `cwd`. Returns the exit code and what it wrote. */
export async function tg({ cwd, args, stdin }: TgOptions, ctx?: TgContext): Promise<TgResult> {
  let out = '';
  let err = '';
  const code = await run(args, { env: {}, interactive: false, ...ctx, ...(stdin !== undefined && { stdin: () => stdin }), cwd, out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
}
