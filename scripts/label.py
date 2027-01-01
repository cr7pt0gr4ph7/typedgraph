#!/usr/bin/env python3
"""List every message a person sent, from a sanitized transcript: one JSON line each, in the order of sending.

usage: label.py <transcript.jsonl> <messages.jsonl>

A message can be stored up to three times: when it is queued (queue-operation), when it reaches the agent in the
middle of a turn (attachment, queued_command), and as a plain user record when the agent was idle. Here it is one.
"""
import json, re, sys

HARNESS = re.compile(r'\s*<(?:task-notification|system-reminder|agent-message|artifact-view-context|command-\w+|local-command)|\s*\[(?:withheld|Image)|\s*(?:\[SYSTEM|Base directory|\(Reload|Stop hook feedback|The server sets)')
key = lambda s: re.sub(r'\W+', '', s)

def texts(c):
    if isinstance(c, str): return [c]
    return [b['text'] for b in c or [] if b.get('type') == 'text']

def rows(path):
    calls = {}
    for n, l in enumerate(open(path, encoding='utf-8'), 1):
        r = json.loads(l); t = r['type']; m = r.get('message') or {}
        if r.get('isMeta') or r.get('isCompactSummary'): continue
        if t == 'assistant':
            calls.update((b['id'], b['name']) for b in m['content'] if isinstance(b, dict) and b.get('type') == 'tool_use')
        elif t == 'user':
            yield from ((n, r, 'user', x) for x in texts(m['content']))
            for b in m['content'] if isinstance(m['content'], list) else []:
                if b.get('type') == 'tool_result' and calls.get(b['tool_use_id']) == 'AskUserQuestion': yield n, r, 'answer', b['content']
        elif t == 'attachment' and r['attachment'].get('type') == 'queued_command':
            yield from ((n, r, 'queued_command', x) for x in texts(r['attachment'].get('prompt')))
        elif t == 'queue-operation' and 'content' in r: yield n, r, r['operation'], r['content']

def main():
    out, seen = [], {}
    for line, r, how, x in rows(sys.argv[1]):
        if HARNESS.match(x) or not x.strip(): continue
        k = key(x)
        if k.startswith('Requestinterruptedbyuser'): k += str(line)  # each one counts
        if k in seen: seen[k]['stored'].append({'line': line, 'as': how}); continue
        quote = re.findall(r'=== BEGIN ARTIFACT COMMENT \w+ ===\n(.*?)\n=== END', x, re.S)
        kind = 'answer' if how == 'answer' else 'interrupt' if k.startswith('Requestinterrupted') else 'comment' if quote else 'typed'
        seen[k] = {'id': f'm{len(out) + 1:03}', 'sent': r.get('timestamp'), 'kind': kind,
                   'text': '\n'.join(re.sub(r'(?m)^> ?', '', q) for q in quote) or x, 'stored': [{'line': line, 'as': how}]}
        if quote and (a := re.search(r'\nLocation: (.*)', x)): seen[k]['about'] = a[1]
        out.append(seen[k])
    for m in out:
        kinds = {s['as'] for s in m['stored']}
        m['delivered'] = 'while working' if 'queued_command' in kinds else 'when idle' if 'user' in kinds else 'as an answer' if 'answer' in kinds else 'never'
    with open(sys.argv[2], 'w', encoding='utf-8') as f:
        f.writelines(json.dumps(m, ensure_ascii=False) + '\n' for m in out)
    from collections import Counter
    for k, n in sorted(Counter((m['kind'], m['delivered']) for m in out).items()): print(n, *k)

if __name__ == '__main__': main()
