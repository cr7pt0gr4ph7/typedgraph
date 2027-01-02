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

type TgJsonOptions = Omit<TgOptions, 'merged'> & {
  /** The exit code the command must have; 0 unless given. */
  code?: number;
};

/** Run `tg` with `--json` and return what it printed, parsed. Fails when it exits with another code than `code` or writes to stderr. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function tgJson<T = any>({ args, code = 0, ...options }: TgJsonOptions, ctx?: TgContext): Promise<T> {
  const r = await tg({ ...options, args: [...args, '--json'] }, ctx);
  if (r.code !== code || r.err) throw new Error(`tg ${args.join(' ')} exited with ${r.code}, not ${code}: ${r.err || r.out}`);
  return JSON.parse(r.out) as T;
}

/** The rows a Cypher query returns for the project in `cwd`; `flags` are more options of `tg cypher`. */
export async function rows(cwd: string, query: string, ...flags: string[]): Promise<unknown[][]> {
  return (await tgJson<{ rows: unknown[][] }>({ cwd, args: ['cypher', ...flags, query] })).rows;
}
