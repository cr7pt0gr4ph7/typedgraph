import json,re
T=json.load(open('show.json'))['turns']; H=json.load(open('hum.json'))
import collections
print(collections.Counter((t['role'],t['kind']) for t in T))
n=lambda s:re.sub(r'\W+','',s)
U=[t for t in T if t['role']=='user']
print('user turn max len',max(len(t['text'] or '') for t in U))
for i,r in enumerate(H):
    x=r['x']; b=re.findall(r'=== BEGIN ARTIFACT COMMENT (\w+)',x)
    b2=re.findall(r'=== BEGIN ARTIFACT COMMENT \w+ ===\n(.*?)=== END',x,re.S)
    hit=[t for t in T if (b and b[0] in (t['text'] or '')) or (not b and n(x)[:80] and n(x)[:80] in n(t['text'] or ''))]
    hu=[t for t in hit if t['role']=='user']
    full = all(n(b2[0]) in n(t['text']) if b2 else n(x)[:3000] in n(t['text']) for t in hu) if hu else None
    print(i, r['ks'][-1] if len(r['ks'])==1 or 'queued' not in r['ks'] else 'queued', 'u:',[t['n'] for t in hu][:4],'kinds',{t['kind'] for t in hu},'other:',[(t['n'],t['role'],t['kind']) for t in hit if t['role']!='user'][:2] if not hu else '', 'full' if full else full)
    r['turn']=hu[0]['n'] if hu else None
json.dump(H,open('hum2.json','w'))
