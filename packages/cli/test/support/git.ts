import { execFileSync } from 'node:child_process';

/** Run git in `dir`; throws when it fails. */
export function git(dir: string, ...args: string[]): void {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
}

/** Run git in `dir` and return what it prints, without the final newline. */
export function gitOut(dir: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trimEnd();
}

/** Make `dir` a repository on branch `main`, with an identity to commit as. */
export function initRepo(dir: string): void {
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.com');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'commit.gpgsign', 'false');
}

/** Commit everything in `dir`, at noon UTC on `date` (`YYYY-MM-DD`) when given. */
export function commit(dir: string, message: string, date?: string): void {
  git(dir, 'add', '-A');
  const at = date && `${date}T12:00:00Z`;
  const env = at ? { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : process.env;
  execFileSync('git', ['commit', '-q', '-m', message], { cwd: dir, stdio: 'ignore', env });
}

/** Clone only the last commit of the repository `from` into the folder `to`. */
export function shallowClone(from: string, to: string, ...args: string[]): void {
  git(from, 'clone', '-q', '--depth', '1', ...args, `file://${from}`, to);
}
