import json,os,sys
p=json.load(sys.stdin)
with open(os.environ['FIXTURE_HOOK_LOG'],'a') as f: f.write(json.dumps(p)+'\n')
