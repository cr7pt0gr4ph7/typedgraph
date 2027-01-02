import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeSlug } from '../../src/sessions-cache.mjs';
import { read } from './folder.js';
import { REPO } from './repo.js';

/** The folder of the fixture transcripts, one folder per agent. They take place in a project at `/work/app`. */
export const SESSION_FIXTURES = join(REPO, 'packages/core/test/fixtures/sessions');

/** A fixture transcript, such as `claude/basic.jsonl`, as if it took place in the project at `root`. */
export function sessionFixture(path: string, root: string): string {
  return read(SESSION_FIXTURES, path).replaceAll('/work/app', root);
}

/** The folder in which Claude Code keeps the transcripts of the project at `root`, for a person with this home folder. */
export function claudeSessions(home: string, root: string): string {
  return join(home, '.claude/projects', claudeSlug(root));
}

/** Put a fixture transcript of Claude Code, such as `basic.jsonl`, where Claude Code would have written it. */
export function addClaudeSession(home: string, root: string, name: string): void {
  const dir = claudeSessions(home, root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), sessionFixture(`claude/${name}`, root));
}
