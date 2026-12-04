import json,sys,glob
sid=sys.argv[1]; base=sys.argv[2]
f=glob.glob(f"{base}/h/.claude/projects/*/{sid}.jsonl")[0]
uses={}
for line in open(f):
    d=json.loads(line); m=d.get('message') or {}
    c=m.get('content')
    if not isinstance(c,list): continue
    for b in c:
        if b.get('type')=='tool_use':
            uses[b['id']]=b; print('>>',b['name'],json.dumps(b['input'])[:400])
        elif b.get('type')=='tool_result':
            r=b.get('content'); r=r if isinstance(r,str) else json.dumps(r)
            print('<<', 'ERR' if b.get('is_error') else 'ok', r[:600].replace('\n','\n   '))
