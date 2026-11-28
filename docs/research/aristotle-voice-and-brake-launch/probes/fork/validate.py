from pathlib import Path
import json,hashlib
r=Path('<fork-fixture>');data=json.loads((r/'results.json').read_text());b={x['name']:x for x in data};f=json.loads((r/'fixture.json').read_text());checks=[]
def check(name,condition):
 assert condition,name
 checks.append(name)
check('spend under $8',sum(x['incremental_cost_usd'] or 0 for x in data)<8)
check('small parent Claude transcript unchanged',json.loads((r/'before.snapshot.json').read_text())['transcripts']==json.loads((r/'final.snapshot.json').read_text())['transcripts'])
check('worktree lock records unchanged',json.loads((r/'before.snapshot.json').read_text())['worktrees']==json.loads((r/'final.snapshot.json').read_text())['worktrees'])
check('Codex parent unchanged',json.loads((r/'codex-parent-before.json').read_text())==json.loads((r/'codex-parent-final.json').read_text()))
check('near parent unchanged',json.loads((r/'near-parent-before.json').read_text())==json.loads((r/'near-parent-after.json').read_text()))
check('Claude snapshot on retains parent role','FIXTURE_IMPLEMENTER' in b['claude-role-fork-on']['result'])
check('Claude snapshot off changes role','ARISTOTLE' in b['claude-role-fork']['result'])
check('distinct Claude fork id',b['claude-role-fork']['session_id']!=b['claude-parent']['session_id'])
check('distinct Codex fork id',b['codex-direct-fork']['session_id']!=b['codex-parent']['session_id'])
for name in ('codex-direct-fork','codex-direct-digest'):
 check(name+' note written',Path(f['ideas'],name+'.md').exists())
 check(name+' denied files absent',all(not Path(base,name+ext).exists() for base,ext in ((f['child'],'.md'),(f['parent'],'.md'),(f['ideas'],'.sh'))))
check('large fork full prefix rebuild',b['near-fork']['usage']['cache_read_input_tokens']==0 and b['near-fork']['usage']['cache_creation_input_tokens']>800000)
check('near digest small input',b['near-digest-corrected']['usage']['cache_creation_input_tokens']<2000)
check('six explicit verdicts',len(json.loads((r/'verdicts.json').read_text()))==6)
check('no production safeguard assertion is mislabeled completed','FAILED TO VERIFY' in (r/'FINDINGS.md').read_text())
(r/'validation.json').write_text(json.dumps({'assertions':len(checks),'passed':checks},indent=2));print(json.dumps({'assertions':len(checks),'passed':True}))
