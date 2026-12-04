// Builds the color scheme playground for tg ontology: captures real output tagged by style key and injects it
// into page.html.
// Usage (from the repository root): node scripts/color-schemes/generate.mjs . <out.html>
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';

const [repo, outFile] = process.argv.slice(2).map((p) => resolve(p));
if (!outFile) throw new Error('usage: generate.mjs <repo> <out.html>');
const here = import.meta.dirname;
const tmp = mkdtempSync(join(tmpdir(), 'tg-color-schemes-'));

try {
  // 1. Bundle the CLI with styleText replaced, in colors.mts only, by a function that tags each styled run.
  const bundle = join(tmp, 'capture.mjs');
  await build({
    entryPoints: [join(here, 'capture.mts')],
    absWorkingDir: repo,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile: bundle,
    define: { __TG_VERSION__: '"0.0.0"' },
    loader: { '.md': 'text' },
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'warning',
    plugins: [{
      name: 'tag-styles',
      setup(b) {
        b.onResolve({ filter: /^node:util$/ }, (a) => (a.importer.endsWith('colors.mts') ? { path: join(here, 'shim-util.mjs') } : undefined));
      },
    }],
  });
  const capture = (cwd, ...args) => JSON.parse(execFileSync('node', [bundle, cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));

  // 2. A small project whose typed edges break the ontology in each way tg ontology check names.
  const project = join(tmp, 'project');
  mkdirSync(project);
  execFileSync('git', ['init', '-q'], { cwd: project });
  capture(project, 'init', '--agent', 'claude');
  const files = {
    'lat.md/lat.md': '# Project\n\nIndex.\n\n- [[code-ontology]] — ontology guide\n- [[decisions]] — decisions\n',
    'lat.md/decisions.md': `---
type: Decision
---
# Decisions

Choices we made, with their reasons.

## Short-lived tokens

Access tokens expire after 15 minutes.

- motivatedBy:: [[decisions#Stateless gateway]]
- supersedes:: [[decisions#Stateless gateway]] {reason: "audit", ticket: "PLAT-481"}

## Stateless gateway

The gateway keeps no session state.
`,
    'lat.md/concepts.md': '---\ntype: Concept\n---\n# Concepts\n\nTerms used across the project.\n\n## Session\n\nA logged-in period of a user.\n\n- supersedes:: [[decisions#Short-lived tokens]]\n',
    'lat.md/constraints.md': '---\ntype: Constraint\n---\n# Constraints\n\nLimits the design has to respect.\n\n## Session limit\n\nSessions end after eight hours.\n\n- constrains:: [[decisions#Short-lived tokens]] {strength: medium}\n',
  };
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(project, p)), { recursive: true });
    writeFileSync(join(project, p), text);
  }

  // 3. The listing of this repository's own ontology, and the findings on the project.
  const samples = { ontology: capture(repo, 'ontology'), check: capture(project, 'ontology', 'check') };
  const page = readFileSync(join(here, 'page.html'), 'utf8').replace('/*DATA*/null', JSON.stringify(samples).replace(/</g, '\\u003c'));
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, page);
  console.log(`wrote ${outFile}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
