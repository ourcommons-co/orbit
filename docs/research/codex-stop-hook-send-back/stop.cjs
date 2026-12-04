const fs=require('node:fs');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
fs.appendFileSync(__dirname+'/inputs.jsonl',JSON.stringify(input)+'\n');
if(!input.stop_hook_active){const out={decision:'block',reason:'Reply with exactly DONE-2 now.'};fs.appendFileSync(__dirname+'/outputs.jsonl',JSON.stringify(out)+'\n');console.log(JSON.stringify(out));}
