#!/usr/bin/env python3
"""Turn a raw Claude Code transcript into one that may be published.

usage: sanitize.py <raw.jsonl> <out.jsonl> [--until <ISO time>] [--keep-results]

Allowlist: only records that carry the conversation are kept, with the fields a reader needs. Everything else is
dropped or replaced by "[withheld: ...]", so that the order, the types and the sizes of what was there stay visible.
"""
import json, re, sys

KEEP = ('type', 'subtype', 'operation', 'uuid', 'parentUuid', 'timestamp', 'sessionId', 'cwd', 'gitBranch', 'version',
        'isSidechain', 'isMeta', 'isCompactSummary', 'origin', 'promptSource', 'reason', 'commandUuid', 'deliveryId')
QUEUED = ('type', 'source_uuid', 'delivery_id', 'commandMode', 'origin', 'timestamp', 'humanTurn')
# Text the harness wrote. Its first tag stays, so that a reader can still be tested on telling it from a person's text.
HARNESS = re.compile(r'\s*(<(?:task-notification|system-reminder|agent-message|artifact-view-context|local-command-\w+|command-\w+|bash-\w+)\b'
                     r'|\[SYSTEM NOTIFICATION|Base directory for this skill|\(Reload|Stop hook feedback|The server sets the emulator up)')
SUBS = [
    (re.compile(r'<system-reminder>.*?</system-reminder>', re.S), '<system-reminder>[withheld]</system-reminder>'),
    (re.compile(r'(?<![\w@/])[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|dev|io|de|ai)\b(?!/)'), '[email]'),
    (re.compile(r'\b(?:session|cse)_0\w{10,}'), '[remote-session]'),
    (re.compile(r'\bu_[A-Za-z0-9_-]{20,}'), '[account]'),
    (re.compile(r'(author_name[\\"]*: *[\\"]*(?:<[^>]*>)?)[^<"\\]+'), r'\1[name]'),
    (re.compile(r'(Author: )[^<\n]{1,60}(?=<)'), r'\1[name] '),
    (re.compile(r'\b(?:env|org|trig|chan|req|msg|file|acct|user)_0\w{10,}'), '[id]'),
    (re.compile(r'([?&]org=)[\w-]+'), r'\1[id]'),
    (re.compile(r'\bclaude-(?:opus|sonnet|haiku|fable)-[\w.-]*\d'), '[model]'),
    (re.compile(r'\bClaude (?:Opus|Sonnet|Haiku|Fable) [\d.]+'), 'Claude'),
]
ARTIFACTS = {}

def clean(s):
    for raw, name in ARTIFACTS.items():
        s = s.replace(raw, name)
    for rx, to in SUBS:
        s = rx.sub(to, s)
    return s

def deep(v):
    if isinstance(v, str): return clean(v)
    if isinstance(v, list): return [deep(x) for x in v]
    if isinstance(v, dict): return {k: deep(x) for k, x in v.items()}
    return v

def withheld(what, s): return f'[withheld: {what}, {len(s)} characters]'

def typed(s):
    m = HARNESS.match(s)
    return f'{m[1]}{">" if m[1][0] == "<" else ""} {withheld("harness text", s)}' if m else clean(s)

def text_of(c):
    return c if isinstance(c, str) else '\n'.join(b.get('text', '') for b in c or [] if isinstance(b, dict))

def record(r, calls, results):
    t, a = r.get('type'), r.get('attachment') or {}
    out = {k: deep(r[k]) for k in KEEP if k in r}
    if t == 'queue-operation':
        if 'content' in r: out['content'] = typed(text_of(r['content']))
        return out
    if t == 'attachment':
        if a.get('type') != 'queued_command':  # the harness's own context: its kind, never its content
            return {**out, 'attachment': {'type': a.get('type'), 'withheld': True}}
        p = a.get('prompt')
        prompt = typed(p) if isinstance(p, str) else [blocks(b, calls, results) for b in p or []]
        return {**out, 'attachment': {**{k: a[k] for k in QUEUED if k in a}, 'prompt': prompt}}
    if t == 'system':
        return out if r.get('subtype') == 'compact_boundary' else None
    if t not in ('user', 'assistant'): return None
    c = (r.get('message') or {}).get('content')
    if r.get('isCompactSummary') or r.get('isMeta'):
        c = withheld('summary after compaction' if r.get('isCompactSummary') else 'harness text', text_of(c))
    elif isinstance(c, str): c = typed(c)
    else: c = [b for b in (blocks(b, calls, results) for b in c or []) if b]
    return {**out, 'message': {'role': t, 'content': c}} if c else None

def blocks(b, calls, results):
    k = b.get('type')
    if k == 'text': return {'type': 'text', 'text': typed(b['text'])}
    if k == 'image': return {'type': 'image', 'withheld': True}
    if k == 'tool_use':
        calls[b['id']] = b['name']
        return {'type': k, 'id': b['id'], 'name': b['name'], 'input': deep(b.get('input'))}
    if k == 'tool_result':
        s = text_of(b.get('content')); name = calls.get(b.get('tool_use_id'))
        refused = re.search(r"doesn't want to proceed with this tool use|tool use was rejected", s[:400])
        s = clean(s) if results or name == 'AskUserQuestion' or refused else withheld(f'output of {name}', s)
        return {'type': k, 'tool_use_id': b.get('tool_use_id'), 'content': s, **({'is_error': True} if b.get('is_error') else {})}
    return None  # thinking

def main():
    src, dst, *opt = sys.argv[1:]
    until = opt[opt.index('--until') + 1] if '--until' in opt else '9999'
    with open(src, encoding='utf-8', errors='replace') as f:  # every artifact id gets a stable stand-in
        for l in f:
            for m in re.finditer(r'claude\.ai/(?:code/)?artifact/([\w-]{20,})', l):
                ARTIFACTS.setdefault(m[1], f'artifact-{len(ARTIFACTS) + 1}')
    calls, n, kept = {}, 0, 0
    with open(src, encoding='utf-8', errors='replace') as f, open(dst, 'w', encoding='utf-8') as o:
        for l in f:
            r = json.loads(l); n += 1
            if (r.get('timestamp') or '') >= until: break
            x = record(r, calls, '--keep-results' in opt)
            if x: o.write(json.dumps(x, ensure_ascii=False) + '\n'); kept += 1
    print(f'{kept} of {n} records kept in {dst}')

if __name__ == '__main__': main()
