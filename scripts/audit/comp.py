import json,re
out=json.load(open('hum.json')); f=open('c.txt','w'); nc=0
for n,r in enumerate(out):
    x=r['x']
    if x.startswith('[Artifact comment'):
        nc+=1
        b=re.findall(r'=== BEGIN ARTIFACT COMMENT \w+ ===\n(.*?)=== END',x,re.S)
        a=re.search(r'\nLocation: (.*?)\nAnchor detail',x,re.S) or re.search(r'Location: (.{0,200})',x,re.S)
        at=re.search(r'Artifact: \S+/(\w{8})',x); th=re.search(r'thread: (\w{6})',x)
        hist=re.sub(r'\s+',' ',x.split('=== BEGIN')[0][-0:]) if not b else ''
        x='COMMENT '+(at.group(1) if at else '?')+' th '+(th.group(1) if th else '?')+'\n'+'\n'.join(b)+hist[:1500]+'\n  @ '+(a.group(1)[:220] if a else '-')
    f.write(f"\n=== {n} {r['ts'][5:19]} {r['ks'][-1] if r['ks'][0]=='qop' and len(r['ks'])>1 else r['ks']}\n{x[:6000]}{'...CUT%d'%len(x) if len(x)>6000 else ''}\n")
print(nc)
