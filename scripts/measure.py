#!/usr/bin/env python3
"""Run `tg sessions` and `tg harvest` on a transcript and compare what they see with the list of real messages.

usage: measure.py <out folder> [-- <tg command>]     (default command: npx @typedgraph/cli)

Works in a temporary project, so neither your project nor your session cache is touched. Exit code 1 while a message
is missing.
"""
import json, os, re, shlex, subprocess, sys, tempfile
from collections import Counter
from datetime import datetime

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ID = '2ad6ff1b-9b3f-5a99-9da6-dad9db93cff9'
args = sys.argv[1:]
tg = args[args.index('--') + 1:] if '--' in args else ['npx', '@typedgraph/cli']
out = os.path.abspath(args[0]); os.makedirs(out, exist_ok=True)
key = lambda s: re.sub(r'\W+', '', s)

with tempfile.TemporaryDirectory() as tmp:
    root, home = f'{os.path.realpath(tmp)}/project', f'{os.path.realpath(tmp)}/transcripts'
    os.makedirs(f'{root}/lat.md'); os.makedirs(f'{home}/project'); os.makedirs(f'{root}/.tg')
    open(f'{root}/lat.md/lat.md', 'w').write('# Docs\n\nDocs.\n')
    open(f'{root}/.tg/config.json', 'w').write('{"sessions": {"enabled": true}}')
    subprocess.run(['git', 'init', '-q', root], check=True)
    raw = open(f'{HERE}/transcripts/{ID}.jsonl', encoding='utf-8').read()
    open(f'{home}/project/{ID}.jsonl', 'w', encoding='utf-8').write(raw.replace('/home/user/typedgraph', root))
    def run(*a):
        p = subprocess.run([*tg, *a, '--dir', root], capture_output=True, text=True, cwd=root)
        if p.returncode: print(f'tg {shlex.join(a)} ended with {p.returncode}: {p.stderr[:600]}', file=sys.stderr)
        return p.stdout.replace(root, '.').replace(home, '<transcripts>')
    run('sessions', 'index', '--sessions-dir', f'claude={home}')
    status = run('sessions', 'status', '--sessions-dir', f'claude={home}')
    shown = json.loads(run('sessions', 'show', f'session:claude/{ID[:8]}', '--json'))
    harvest = run('harvest', '--session', f'session:claude/{ID[:8]}', '--limit', '200')

turns = shown['turns']
people = [t for t in turns if t['role'] == 'user' and t['kind'] != 'summary']
at = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
def found(m):  # the same words within ten minutes: short comments such as "Revert this" come more than once
    want = key(m['text'])[:300]
    return next((t['n'] for t in people if -2 <= at(t['at']) - at(m['sent']) < 600 and want in key(re.sub(r'(?m)^> ?', '', t['text']))), None)
rows = [json.loads(l) for l in open(f'{HERE}/labels/messages.jsonl', encoding='utf-8')]
for m in rows: m['turn'] = found(m)
open(f'{out}/status.txt', 'w').write(status)
open(f'{out}/harvest.md', 'w').write(harvest)
json.dump(people, open(f'{out}/user-turns.json', 'w'), ensure_ascii=False, indent=1)
missed = [m for m in rows if not m['turn']]
with open(f'{out}/coverage.md', 'w') as f:
    f.write(f'# What tg saw\n\n{len(rows) - len(missed)} of {len(rows)} messages are user turns, {len(missed)} are missing.\n\n| Delivered | Messages | Missing |\n|---|---|---|\n')
    for d, n in Counter(m['delivered'] for m in rows).items(): f.write(f"| {d} | {n} | {sum(m['delivered'] == d for m in missed)} |\n")
    f.write('\n## Missing\n\n' + ''.join(f"- `{m['id']}` {m['sent'][:19]} {m['kind']}, {m['delivered']}: {' '.join(m['text'].split())[:100]}\n" for m in missed))
    f.write(f"\n## Turns\n\n" + ''.join(f'- {n} {r} {k}\n' for (r, k), n in Counter((t['role'], t['kind']) for t in turns).most_common()))
print(f'{len(rows) - len(missed)} of {len(rows)} messages found, {len(missed)} missing; see {out}/coverage.md')
sys.exit(1 if missed else 0)
