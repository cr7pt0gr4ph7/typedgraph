import json,re,collections
p='/root/.claude/projects/-home-user-typedgraph/2ad6ff1b-9b3f-5a99-9da6-dad9db93cff9.jsonl'
types=collections.Counter(); out=[]
for i,l in enumerate(open(p)):
    try: d=json.loads(l)
    except Exception: types['bad']+=1; continue
    t=d.get('type'); a=d.get('attachment') or {}
    types[(t,d.get('subtype') or a.get('type') or d.get('operation'),bool(d.get('isMeta')),bool(d.get('isSidechain')),json.dumps(d.get('origin'))[:60])]+=1
    rec=dict(i=i,ts=d.get('timestamp'),uuid=d.get('uuid'),t=t,meta=d.get('isMeta'),comp=d.get('isCompactSummary'),origin=d.get('origin'),side=d.get('isSidechain'))
    if t=='user':
        c=d['message']['content']
        if isinstance(c,str): out.append({**rec,'k':'text','x':c})
        else:
            for b in c:
                if b.get('type')=='text': out.append({**rec,'k':'text','x':b['text']})
                elif b.get('type')=='tool_result':
                    s=b.get('content'); s=s if isinstance(s,str) else ' '.join(x.get('text','') for x in s or [] if isinstance(x,dict))
                    if 'answered' in s[:200] or 'user said' in s[:400].lower(): out.append({**rec,'k':'answer','x':s[:6000]})
                    if "doesn't want to proceed" in s[:300]: out.append({**rec,'k':'reject','x':s[:3000]})
                elif b.get('type')=='image': out.append({**rec,'k':'image','x':'[image]'})
    elif t=='attachment' and a.get('type')=='queued_command':
        pr=a.get('prompt'); pr=pr if isinstance(pr,str) else ' '.join(x.get('text','[img]') for x in pr or [])
        out.append({**rec,'k':'queued','x':pr,'origin':a.get('origin') or a.get('commandMode')})
    elif t=='queue-operation' and d.get('content'):
        out.append({**rec,'k':'qop','x':d['content'] if isinstance(d['content'],str) else json.dumps(d['content'])})
json.dump(out,open('raw.json','w'))
for k,v in types.most_common(60): print(v,k)
c=collections.Counter((o['k'],bool(o['meta']),bool(o['comp']),str(o['origin'])[:60],re.sub(r'\s+',' ',o['x'])[:28]) for o in out)
for k,v in c.most_common(70): print(v,k)
print(len(out))
