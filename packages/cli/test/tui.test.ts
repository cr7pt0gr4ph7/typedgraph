import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { expect, it } from 'vitest';
import { run, type Io } from '../src/cli.mjs';
import '../src/commands/index.mjs';
import { checklist, select } from '../src/tui.mjs';

/** SGR sequences: colors and text styles, as opposed to cursor movement. */
const SGR = /\x1b\[[0-9;]*m/;

/** A fake terminal: keys typed into `input`, everything drawn collected from `output`. */
function terminal() {
  const input = Object.assign(new PassThrough(), { isRaw: false, isTTY: true, setRawMode(this: { isRaw: boolean }, on: boolean) { this.isRaw = on; return this; } });
  const output = new PassThrough();
  let drawn = '';
  output.on('data', (d: Buffer) => (drawn += d.toString()));
  return { input: input as unknown as NodeJS.ReadStream, output: output as unknown as NodeJS.WriteStream, drawn: () => drawn, press: (s: string) => input.write(s) };
}

// @lat: [[tests/cli-core#Color opt-out#Picker without color]]
// @tg: verifies:: [[openspec:tg-cli#Color opt-out#Interactive picker]] {level: unit}
it('draws the checklist and single choice without color codes when color is off, and with them when on', async () => {
  for (const color of [false, true]) {
    const t = terminal();
    const picked = checklist('Coding agents to set up', [{ id: 'claude', label: 'Claude Code', checked: true }, { id: 'codex', label: 'Codex', checked: false }], { color, input: t.input, output: t.output });
    t.press(' ');
    t.press('\r');
    expect(await picked).toEqual([]);
    expect(SGR.test(t.drawn())).toBe(color);
    expect(t.drawn()).toContain('Coding agents to set up');

    const s = terminal();
    const one = select('Docs folder to create', [{ id: 'lat.md', label: 'lat.md/' }, { id: 'tg.md', label: 'tg.md/' }], { color, input: s.input, output: s.output });
    s.press('\x1b[B');
    s.press('\r');
    expect(await one).toBe('tg.md');
    expect(SGR.test(s.drawn())).toBe(color);
    // Redrawing still moves the cursor, which is not color.
    expect(s.drawn()).toContain('\x1b[?25l');
  }
});

// @lat: [[tests/cli-core#Color opt-out#Pickers get the color setting]]
it('passes the command color setting to the pickers', async () => {
  for (const [args, color] of [[['--no-color'], false], [[], true]] as const) {
    const seen: (boolean | undefined)[] = [];
    const io: Io = {
      cwd: mkdtempSync(join(tmpdir(), 'tg-color-')),
      out: () => {},
      err: () => {},
      env: {},
      stdin: () => '',
      choose: async (_, items, options) => (seen.push(options?.color), items.filter((i) => i.checked).map((i) => i.id)),
      select: async (_, items, options) => (seen.push(options?.color), items[0]!.id),
      ask: async () => '',
    };
    expect(await run(['init', ...args], io)).toBe(0);
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set([color]));
  }
});
