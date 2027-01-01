import json,re
o=json.load(open('raw.json')); seen={}; out=[]
for r in o:
    x=r['x']; 
    if r['comp'] or r['k'] in('image',): continue
    if re.match(r'\s*(<task-notification|<agent-message|<artifact-view-context|Base directory|\(Reload|\[Image|<system-reminder)',x): continue
    if r['k'] in('answer','reject') : 
        continue
    key=re.sub(r'\W+','',x)[:5000]
    if key in seen: seen[key]['ks'].append(r['k']); continue
    r['ks']=[r['k']]; seen[key]=r; out.append(r)
json.dump(out,open('hum.json','w'))
print(len(out), sum(len(r['x']) for r in out))
import collections
print(collections.Counter(tuple(r['ks']) for r in out))
with open('hum.txt','w') as f:
    for n,r in enumerate(out):
        f.write(f"\n=== {n} {r['ts'][5:19]} {','.join(r['ks'])}\n{r['x']}\n")
with open('ans.txt','w') as f:
    for r in o:
        if r['k'] in('answer','reject'): f.write(f"\n=== {r['ts']} {r['k']}\n{r['x'][:1500]}\n")
