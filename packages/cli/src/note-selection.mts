import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileIgnore } from '@typedgraph/core';
import { listNotes } from '@typedgraph/node-vault';
import { flag } from './cli/args.mjs';
import type { Ctx } from './cli/context.mjs';
import { st } from './cli/styling.mjs';
import { UsageError } from './cli/usage-error.mjs';
import { GitError, ignoredPaths } from './git.mjs';
import { gitignoredPaths } from './walk.mjs';

export const INCLUDE_FLAG = flag({ kind: 'string', separator: ',', placeholder: 'glob', description: st`read only the notes that match one of these globs, written as in ${st.loc('.gitignore')} and relative to the vault; include the schema folder too` });
export const EXCLUDE_FLAG = flag({ kind: 'string', separator: ',', placeholder: 'glob', description: st`leave out the notes that match one of these globs, also when ${st.flag('--include')} matches them` });
export const INCLUDE_FILE_FLAG = flag({ kind: 'string', placeholder: 'file', complete: 'file', description: st`like ${st.flag('--include')}, with the globs in a file, one per line` });
export const EXCLUDE_FILE_FLAG = flag({ kind: 'string', placeholder: 'file', complete: 'file', description: st`like ${st.flag('--exclude')}, with the globs in a file, one per line` });
export const EXCLUDE_GITIGNORE_FLAG = flag({ kind: 'optional-bool', description: 'leave out the notes that Git ignores (default: off)' });

/** What the options that choose files ask for; an option that is not given is undefined. */
export interface NoteSelectionOptions {
  include?: readonly string[];
  exclude?: readonly string[];
  includeFile?: string;
  excludeFile?: string;
  excludeGitignore?: boolean;
}

export interface NoteSelection {
  /** Vault-relative paths of the notes to read. */
  paths: string[];
  /** The other notes `listNotes` finds; notes in dot folders are in neither list. */
  leftOut: string[];
}

/**
 * Whether a list of `.gitignore`-style globs selects a path. A glob that matches a folder selects everything below
 * it, and the last glob that matches the path or one of its folders wins, so `!docs/drafts/` takes back a part of
 * `docs/`. (Git itself never looks inside an ignored folder, where that `!` would do nothing.)
 */
function globMatcher(globs: readonly string[]): (path: string) => boolean {
  const rules = globs.map((g) => compileIgnore(g.replace(/^(!?)\.\//, '$1/'))).reverse();
  return (path) => {
    const segs = path.split('/');
    const prefixes = segs.map((_, i) => segs.slice(0, i + 1).join('/'));
    for (const r of rules) {
      for (const [i, p] of prefixes.entries()) {
        const verdict = r.test(p, i < segs.length - 1);
        if (verdict !== null) return verdict;
      }
    }
    return false;
  };
}

function globFile(ctx: Pick<Ctx, 'cwd'>, option: string, file: string): string[] {
  try {
    return readFileSync(resolve(ctx.cwd, file), 'utf8').split(/\r?\n/);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    throw new UsageError(`cannot read ${file} for ${option}: ${code === 'ENOENT' ? 'no such file' : code === 'EISDIR' ? 'it is a directory' : (e as Error).message}`);
  }
}

/** The notes Git ignores; without a repository, those the `.gitignore` files inside the vault ignore, with a warning. */
function gitIgnored(ctx: Pick<Ctx, 'err' | 'fmt'>, vault: string, paths: readonly string[]): Set<string> {
  try {
    return ignoredPaths(vault, paths);
  } catch (e) {
    if (!(e instanceof GitError)) throw e;
    ctx.err(`${ctx.fmt.warning('warning')} --exclude-gitignore cannot ask Git about ${vault} (${e.message}); only the .gitignore files inside it apply\n`);
    return gitignoredPaths(vault, paths);
  }
}

/**
 * The notes of a vault to read: each note `listNotes` finds that an include matches, when one is given, and no exclude
 * does. The options only narrow that list, so notes in dot folders never come back. Includes that match no note and a
 * glob file that cannot be read are usage errors, since the run would check nothing that was asked for.
 */
// @tg: implements:: [[openspec:tg-validate#Selecting notes]]
// @tg: implements:: [[cli#Vault validation#Choosing the notes to read]]
// @lat: [[cli#Vault validation#Choosing the notes to read]]
export async function selectNotes(ctx: Pick<Ctx, 'cwd' | 'err' | 'fmt'>, vault: string, options: NoteSelectionOptions): Promise<NoteSelection> {
  // `!` takes back globs of its own list only, so each option is a matcher of its own.
  const matchers = (globs: readonly string[] | undefined, option: string, file: string | undefined) => [
    ...(globs ? [globMatcher(globs)] : []),
    ...(file !== undefined ? [globMatcher(globFile(ctx, option, file))] : []),
  ];
  const includes = matchers(options.include, '--include-file', options.includeFile);
  const excludes = matchers(options.exclude, '--exclude-file', options.excludeFile);
  const all = (await listNotes(vault)).map((f) => f.path);

  const included = includes.length ? all.filter((p) => includes.some((m) => m(p))) : all;
  if (includes.length && !included.length) {
    const given = [options.include && `--include ${options.include.join(',')}`, options.includeFile !== undefined && `--include-file ${options.includeFile}`].filter(Boolean);
    throw new UsageError(`no note in ${vault} matches ${given.join(' or ')}; globs are relative to the vault, and dot folders are never read`);
  }
  const kept = included.filter((p) => !excludes.some((m) => m(p)));
  const ignored = options.excludeGitignore ? gitIgnored(ctx, vault, kept) : new Set<string>();
  const paths = kept.filter((p) => !ignored.has(p));
  const read = new Set(paths);
  return { paths, leftOut: all.filter((p) => !read.has(p)) };
}
