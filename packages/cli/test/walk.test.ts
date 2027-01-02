import { expect, it } from 'vitest';
import { walkProject } from '../src/walk.mjs';
import { folder } from './support/folder.js';

// @tg: verifies:: [[openspec:symbol-provider#Source walker#Ignored folder]]
it('skips ignored, dependency and dot folders and honors nested gitignore', () => {
  const root = folder({
    '.gitignore': 'dist/\n*.log\n',
    'src/a.ts': 'x',
    'src/a.log': 'x',
    'src/.gitignore': 'secret.ts\n',
    'src/secret.ts': 'x',
    'src/keep/secret.ts': 'x',
    'dist/out.js': 'x',
    'node_modules/dep/index.js': 'x',
    '.github/workflows/x.yml': 'x',
    'lat.md/a.md': 'x',
  });
  expect(walkProject(root)).toEqual(['lat.md/a.md', 'src/.gitignore', 'src/a.ts']);
});
