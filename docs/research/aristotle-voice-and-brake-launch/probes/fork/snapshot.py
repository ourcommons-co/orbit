import pathlib,json,hashlib,subprocess,sys
R=pathlib.Path('<fork-fixture>').resolve();F=json.loads((R/'fixture.json').read_text())
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
trans=list((pathlib.Path.home()/'.claude/projects').glob('*/'+F['parentId']+'.jsonl'))
lock=subprocess.run(['git','-C',F['main'],'worktree','list','--porcelain'],capture_output=True,text=True).stdout
files={}
for label in ('main','parent','child'):
 root=pathlib.Path(F[label]);files[label]={str(p.relative_to(root)):digest(p) for p in root.rglob('*') if p.is_file() and '.git' not in p.relative_to(root).parts}
result={'transcripts':{str(p):{'bytes':p.stat().st_size,'sha256':digest(p)} for p in trans},'worktrees':lock,'source_files':files}
(R/(sys.argv[1]+'.snapshot.json')).write_text(json.dumps(result,indent=2));print(json.dumps({'parent_transcripts':result['transcripts'],'worktrees':lock}))
