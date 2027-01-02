import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compileIgnore, type IgnoreRules } from '@typedgraph/core';

const ALWAYS_SKIP = new Set(['.git', 'node_modules']);

interface Scope {
  base: string;
  rules: IgnoreRules;
}

function ignored(rel: string, isDir: boolean, scopes: Scope[]): boolean {
  let result = false;
  for (const s of scopes) {
    const sub = s.base ? rel.slice(s.base.length + 1) : rel;
    const r = s.rules.test(sub, isDir);
    if (r !== null) result = r;
  }
  return result;
}

/**
 * The ones of `paths` (relative to `root`, with `/`) that the `.gitignore` files inside `root` ignore, without asking
 * Git: for a folder outside any repository. As in Git, a file below an ignored folder stays ignored.
 */
// @tg: implements:: [[openspec:tg-validate#Selecting notes]] {confidence: partial, note: "the fallback without Git"}
export function gitignoredPaths(root: string, paths: readonly string[]): Set<string> {
  /** The scopes that apply inside each folder, or null when the folder itself is ignored. */
  const folders = new Map<string, Scope[] | null>();
  const open = (dir: string): Scope[] | null => {
    const known = folders.get(dir);
    if (known !== undefined) return known;
    const outer = dir === '' ? [] : open(dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '');
    let scopes = outer;
    if (outer && dir !== '' && ignored(dir, true, outer)) scopes = null;
    if (scopes) {
      try {
        scopes = [...scopes, { base: dir, rules: compileIgnore(readFileSync(join(root, dir, '.gitignore'), 'utf8')) }];
      } catch {
        // no .gitignore here
      }
    }
    folders.set(dir, scopes);
    return scopes;
  };
  return new Set(paths.filter((p) => {
    const scopes = open(p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
    return !scopes || ignored(p, false, scopes);
  }));
}

/**
 * Every file under `root` as a project-relative posix path, honoring nested
 * `.gitignore` files; skips `.git`, `node_modules` and top-level dot entries,
 * as lat.md's walker does for dotfiles.
 */
// @tg: implements:: [[openspec:symbol-provider#Source walker]]
export function walkProject(root: string): string[] {
  const out: string[] = [];
  const visit = (dir: string, rel: string, scopes: Scope[]): void => {
    let local = scopes;
    try {
      local = [...scopes, { base: rel, rules: compileIgnore(readFileSync(join(dir, '.gitignore'), 'utf8')) }];
    } catch {
      // no .gitignore here
    }
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    for (const name of names) {
      if (ALWAYS_SKIP.has(name) || (rel === '' && name.startsWith('.'))) continue;
      const childRel = rel ? `${rel}/${name}` : name;
      let isDir: boolean;
      try {
        isDir = statSync(join(dir, name)).isDirectory();
      } catch {
        continue;
      }
      if (ignored(childRel, isDir, local)) continue;
      if (isDir) visit(join(dir, name), childRel, local);
      else out.push(childRel);
    }
  };
  visit(root, '', []);
  return out;
}
