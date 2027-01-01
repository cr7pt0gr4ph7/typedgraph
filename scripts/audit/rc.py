import json,re,collections
p='/root/.claude/projects/-home-user-typedgraph/2ad6ff1b-9b3f-5a99-9da6-dad9db93cff9.jsonl'
names=collections.Counter(); ids={}; 
f=open('rc.txt','w')
for i,l in enumerate(open(p)):
    try:d=json.loads(l)
    except: continue
    m=d.get('message') or {}; c=m.get('content')
    if not isinstance(c,list): continue
    for b in c:
        if b.get('type')=='tool_use':
            n=b['name']; names[n]+=1
            if 'comment' in n.lower() or n=='AskUserQuestion' or json.dumps(b['input']).find('read_comments')>=0: ids[b['id']]=n; f.write(f"\n#### {i} {d['timestamp']} {n} {json.dumps(b['input'])[:3500]}\n")
        if b.get('type')=='tool_result' and b.get('tool_use_id') in ids:
            s=b.get('content'); s=s if isinstance(s,str) else ' '.join(x.get('text','') for x in s or [] if isinstance(x,dict))
            f.write(f"-- result {i} len {len(s)} {s[:6000]}\n")
print(names)
