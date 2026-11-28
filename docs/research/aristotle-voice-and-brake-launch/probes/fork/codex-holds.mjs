import{readFileSync,writeFileSync,mkdirSync}from'node:fs';
import{join}from'node:path';
import{collect,format,codexTouches}from'<repo>/ops/agent_holds.mjs';
const base='<fork-fixture>',f=JSON.parse(readFileSync(join(base,'fixture.json'))),paths=JSON.parse(readFileSync(join(base,'codex-after.json'))),file=Object.keys(paths['codex-fork'])[0],h=join(base,'codex-holds');mkdirSync(h,{recursive:true});
writeFileSync(join(h,'procs.json'),JSON.stringify([{pid:702,ppid:1,args:'codex exec fork',cwd:f.child,files:[file],started:Math.floor(Date.now()/1000)}]));
const result={provider:'codex',file,touches:codexTouches(readFileSync(file,'utf8')),rows:format(collect({worktrees:[f.parent,f.child],main:f.main,env:{...process.env,OPS_PROCS:join(h,'procs.json'),OPS_CLAUDE_SESSIONS:h,OPS_CLAUDE_PROJECTS:h,OPS_CODEX_SESSIONS:h}})).trim().split('\n')};writeFileSync(join(base,'codex-holds.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
