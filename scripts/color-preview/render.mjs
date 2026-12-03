// Runs the tg commands that gained color on the fixtures and renders their ANSI output as one HTML page.
// Usage (from the repository root): node scripts/color-preview/render.mjs . <fixtures> <out.html>
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [repo, fixtures, outFile] = process.argv.slice(2).map((p) => resolve(p));
const tg = join(repo, 'packages/cli/dist/tg.mjs');
// FORCE_COLOR colors output that is not a terminal; NO_COLOR is dropped so a stray one cannot turn it off.
const env = { ...process.env, FORCE_COLOR: '1', TERM: 'xterm-256color' };
delete env.NO_COLOR;

function capture(cwd, args) {
  if (!existsSync(cwd)) throw new Error(`fixture folder ${cwd} is missing; run make-fixtures.sh first`);
  try {
    return { out: execFileSync('node', [tg, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), code: 0 };
  } catch (e) {
    return { out: `${e.stdout ?? ''}${e.stderr ?? ''}`, code: e.status ?? 2 };
  }
}

const picker = () => ({
  out: execFileSync('node', ['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, 'picker.mjs'), join(repo, 'packages/cli/src/tui.mts')], { encoding: 'utf8' }),
  code: null,
});

const runs = [
  { title: 'tg check', where: 'project', note: 'Broken links and a missing index entry: gray locations, cyan links, red error count.', ...capture(join(fixtures, 'project'), ['check']) },
  { title: 'tg check', where: 'typedgraph repository', note: 'A clean project: gray scan summary, green success line.', ...capture(repo, ['check']) },
  { title: 'tg ontology check', where: 'project', note: 'Wrong endpoint type, a value the property does not allow, an undeclared edge with a suggestion and an undeclared property: edges, types, properties, values and paths in their own colors.', ...capture(join(fixtures, 'project'), ['ontology', 'check']) },
  { title: 'tg ontology check', where: 'typedgraph repository', note: 'No findings: green success line.', ...capture(repo, ['ontology', 'check']) },
  { title: 'tg validate', where: 'vault', note: 'Red error and yellow warnings, gray codes, red summary because there is an error.', ...capture(join(fixtures, 'vault'), ['validate']) },
  { title: 'tg okf check', where: 'okf bundle', note: 'One conformance error and two warnings: red and yellow counts.', ...capture(join(fixtures, 'okf'), ['okf', 'check']) },
  { title: 'tg trace', where: 'traced project', note: 'Green ticks and titles for implemented and verified, red crosses, titles and gaps, yellow pending and removed requirements, a gray retired ADR with its title, gray locations, bold headers and totals.', ...capture(join(fixtures, 'trace'), ['trace']) },
  { title: 'tg migrate --dry-run --no-setup', where: 'plain lat.md project', note: 'The migration diff: bold file headers, green added lines, cyan hunk breaks.', ...capture(join(fixtures, 'lat'), ['migrate', '--dry-run', '--no-setup']) },
  { title: 'tg upgrade --dry-run', where: 'initialized project', note: 'A local edit to a skill file that the upgrade would undo: red removed lines.', ...capture(join(fixtures, 'upgrade'), ['upgrade', '--dry-run']) },
  { title: 'tg init --agent claude --dry-run', where: 'folder with a CLAUDE.md', note: 'Every file init would write; CLAUDE.md keeps its own lines as context and gains the tg block in green.', ...capture(join(fixtures, 'fresh'), ['init', '--agent', 'claude', '--dry-run']) },
  { title: 'tg init (agent picker)', where: 'interactive terminal', note: 'One frame of the checklist, cursor on Cursor: bold title, dim hints, cyan cursor, green ticks.', ...picker() },
  { title: 'tg ontology', where: 'project', note: 'The ontology listing, the first command that used the formatter.', ...capture(join(fixtures, 'project'), ['ontology']) },
];

const FG = { 30: 'black', 31: 'red', 32: 'green', 33: 'yellow', 34: 'blue', 35: 'magenta', 36: 'cyan', 37: 'white', 90: 'gray', 91: 'red', 92: 'green', 93: 'yellow', 94: 'blue', 95: 'magenta', 96: 'cyan', 97: 'white' };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Converts text with SGR sequences into spans; other escape sequences are dropped. */
function ansiToHtml(text) {
  const state = { fg: null, bold: false, dim: false, italic: false };
  let html = '';
  let open = false;
  const parts = text.replace(/\r/g, '').split(/(\x1b\[[0-9;?]*[A-Za-z])/);
  for (const part of parts) {
    const m = /^\x1b\[([0-9;]*)m$/.exec(part);
    if (m) {
      for (const c of (m[1] || '0').split(';').map(Number)) {
        if (c === 0) Object.assign(state, { fg: null, bold: false, dim: false, italic: false });
        else if (c === 1) state.bold = true;
        else if (c === 2) state.dim = true;
        else if (c === 3) state.italic = true;
        else if (c === 22) state.bold = state.dim = false;
        else if (c === 23) state.italic = false;
        else if (c === 39) state.fg = null;
        else if (FG[c]) state.fg = FG[c];
      }
      continue;
    }
    if (part.startsWith('\x1b[') || !part) continue;
    const cls = [state.fg && `fg-${state.fg}`, state.bold && 'b', state.dim && 'dim', state.italic && 'i'].filter(Boolean).join(' ');
    html += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
    open = open || !!cls;
  }
  return html;
}

const blocks = runs
  .map((r, i) => {
    const exit = r.code === null ? '' : `<span class="exit ${r.code === 0 ? 'ok' : 'bad'}">exit ${r.code}</span>`;
    const long = r.out.split('\n').length > 40;
    const term = `<div class="term"><div class="prompt"><span class="fg-green">${esc(r.where)}</span> <span class="fg-gray">$</span> ${esc(r.title.replace(/ \(.*\)$/, ''))}</div><pre>${ansiToHtml(r.out.replace(/\n+$/, ''))}</pre></div>`;
    return `<section id="run-${i}">
  <header><h2>${esc(r.title)}</h2>${exit}</header>
  <p>${esc(r.note)}</p>
  ${long ? `<details><summary>Show ${r.out.split('\n').length} lines</summary>${term}</details>` : term}
</section>`;
  })
  .join('\n');

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>tg colored output</title>
<style>
  :root {
    --page: #f6f7f9; --text: #1c2026; --muted: #5d6673; --card: #ffffff; --line: #e2e5ea;
    --term: #16191f; --term-text: #d6dae1;
    --black: #3b4048; --red: #f07178; --green: #9ece6a; --yellow: #e5c07b; --blue: #7aa2f7; --magenta: #c792ea; --cyan: #7fdbca; --white: #eceff4; --gray: #7c8594;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --page: #0e1014; --text: #e4e7ec; --muted: #9aa3b0; --card: #15181e; --line: #262b33; --term: #0a0c10; }
  }
  :root[data-theme="dark"] { --page: #0e1014; --text: #e4e7ec; --muted: #9aa3b0; --card: #15181e; --line: #262b33; --term: #0a0c10; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--page); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1040px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: 24px; margin: 0 0 6px; }
  .lede { color: var(--muted); margin: 0 0 28px; max-width: 70ch; }
  code { font: 13px/1.4 ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  section { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; margin-bottom: 20px; }
  section header { display: flex; align-items: baseline; gap: 10px; }
  h2 { font: 600 15px/1.3 ui-monospace, "SF Mono", Menlo, Consolas, monospace; margin: 0; }
  section p { color: var(--muted); margin: 4px 0 12px; font-size: 14px; }
  .exit { font: 12px ui-monospace, monospace; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); }
  .exit.ok { color: #2f9e44; border-color: #2f9e4455; }
  .exit.bad { color: #d6336c; border-color: #d6336c55; }
  .term { background: var(--term); color: var(--term-text); border-radius: 8px; overflow: hidden; }
  .prompt { font: 13px/1.4 ui-monospace, "SF Mono", Menlo, Consolas, monospace; padding: 10px 14px 0; }
  pre { margin: 0; padding: 8px 14px 14px; overflow-x: auto; font: 13px/1.5 ui-monospace, "SF Mono", Menlo, Consolas, monospace; white-space: pre; }
  details summary { cursor: pointer; color: var(--muted); font-size: 14px; margin-bottom: 8px; }
  .b { font-weight: 700; } .dim { opacity: .6; } .i { font-style: italic; }
  .fg-black { color: var(--black); } .fg-red { color: var(--red); } .fg-green { color: var(--green); } .fg-yellow { color: var(--yellow); }
  .fg-blue { color: var(--blue); } .fg-magenta { color: var(--magenta); } .fg-cyan { color: var(--cyan); } .fg-white { color: var(--white); } .fg-gray { color: var(--gray); }
</style>
</head>
<body>
<main>
  <h1>tg colored output</h1>
  <p class="lede">The commands that gained color on the <code>claude/cli-colors</code> branch, run on small fixtures with <code>FORCE_COLOR=1</code>. Escape codes are converted to styled text; terminal colors follow a common dark theme, so exact shades depend on your terminal.</p>
${blocks}
</main>
</body>
</html>
`;
writeFileSync(outFile, page);
console.log(`wrote ${outFile} (${runs.length} runs)`);
