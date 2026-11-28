// Real view functions and shared style, with only fzf and the system viewer stubbed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticEnv } from './hermetic-env.mjs';
import { spawnExited, exited } from './child-status.mjs';

const helpers = new URL('./', import.meta.url).pathname;
const ops = new URL('../../ops/', import.meta.url).pathname;
const quote = s => `'${s.replaceAll("'", "'\\''")}'`;
export function checkOpenBinding(binding) {
  assert.match(binding, /^--bind=(ctrl-)?o:transform-header:/);
  // Match fzf actions, not words inside the opener's checkout path.
  assert.doesNotMatch(binding, /(?:^--bind=[^:]+:|\+)(?:accept(?:-[a-z-]+)?|abort|become)(?=[^a-z-]|$)/);
}
export function openViewFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-open-view-')));
  const sessions = join(base, 'pty-sessions');
  t.after(() => {
    const cleanup = spawnExited('python3', [join(helpers, 'open_view_processes.py'), sessions], {
      encoding: 'utf8', timeout: 10000,
    });
    assert.equal(cleanup.status, 0, cleanup.error?.message || cleanup.stderr);
    rmSync(base, { recursive: true, force: true });
  });
  const main = join(base, 'main'), ideas = join(base, 'ideas'), memory = join(base, 'memory'), cache = join(base, 'cache'), bin = join(base, 'bin');
  for (const d of [main, ideas, memory, cache, bin]) mkdirSync(d);
  const file = join(main, "task ' $literal.md"), note = join(ideas, "idea ' $literal.md"), summary = join(memory, 'MEMORY.proposed.summary.md');
  for (const p of [file, note, summary, join(memory, 'MEMORY.proposed.md'), join(memory, 'MEMORY.md')]) writeFileSync(p, '# fixture\n');
  writeFileSync(join(cache, 'ledger.json'), JSON.stringify({ rows: [{ id: 'T-1', title: 'Task', file: file.slice(main.length + 1), summary: 'Fixture', acceptance_criteria: [] }], actionable: [], blockers: [], unblockers: [] }));
  const log = join(base, 'calls.jsonl'), opened = join(base, 'opened.jsonl');
  const viewer = join(bin, 'viewer');
  writeFileSync(viewer, `#!/bin/sh\n[ "$#" -eq 1 ] || exit 7\nprintf '%s\\n' "$1" >> "$OPENED"\n`); chmodSync(viewer, 0o755);
  writeFileSync(join(bin, 'fzf'), `#!${process.execPath}\nconst fs=require('fs'), cp=require('child_process');
const argv=process.argv.slice(2), input=fs.readFileSync(0,'utf8');
const bind=argv.find(a=>/^--bind=(ctrl-)?o:transform-header:/.test(a));
if(!bind) { fs.appendFileSync(process.env.CALLS, JSON.stringify({argv,input,error:'no open binding'})+'\\n'); process.exit(130); }
let cmd=bind.replace(/^--bind=(ctrl-)?o:transform-header:/,'');
const fields=(process.env.SELECT_ROW||input.split('\\n')[0]).split('\\t');
cmd=cmd.replace(/\\{(\\d+)\\}/g, (_,n)=>"'"+(fields[Number(n)-1]||'').replaceAll("'", "'\\\\''")+"'");
const r=cp.spawnSync('zsh',['-f','-c',cmd],{encoding:'utf8',env:process.env}); // env-allow: the stand-in fzf forwards the environment the fixture built
fs.appendFileSync(process.env.CALLS, JSON.stringify({argv,input,bar:r.stdout,error:r.stderr,status:r.status})+'\\n');
process.exit(130);\n`); chmodSync(join(bin, 'fzf'), 0o755);
  const env = hermeticEnv({ HOME: base, OPEN_VIEW_SESSIONS: sessions, ORBIT_MAIN: main, ORBIT_BASE: 'main', ORBIT_WT: join(base, 'wt'), ORBIT_IDEAS: ideas, ORBIT_BRAINSTORM: join(base, 'brainstorm'), ORBIT_OPENER: viewer, OPS_MEMORY_DIR: memory, CALLS: log, OPENED: opened, PATH: `${bin}:${process.env.PATH}` }); // path-allow: zsh, git and fzf exercise the scratch terminal view with stubbed external services
  const run = (body, row = '') => {
    const shell = `source ${quote(join(ops, 'agents.zsh'))}\n${body}\nprint STILL_OPEN\n`;
    // PTY makes the actual interactive guards choose the picker on macOS and Linux with zsh.
    return spawnSync('python3', ['-c', `import os,sys\nsys.path.insert(0,sys.argv[2])\nfrom open_view_processes import fork\npid,fd=fork()\nif pid==0: os.execvp('zsh',['zsh','-f','-c',sys.argv[1]])\nwhile True:\n try: data=os.read(fd,65536)\n except OSError: break\n if not data: break\n sys.stdout.buffer.write(data)\n_,status=os.waitpid(pid,0)\nsys.exit(os.waitstatus_to_exitcode(status))`, shell, helpers], { env: { ...env, SELECT_ROW: row }, cwd: main, encoding: 'utf8', timeout: 15000 });
  };
  const calls = () => readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  const paths = () => existsSync(opened) ? readFileSync(opened, 'utf8').trim().split('\n').filter(Boolean).map(file => [file]) : [];
  const waitOpened = async expected => {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (JSON.stringify(paths()) === JSON.stringify(expected)) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.deepEqual(paths(), expected, 'the detached fixture must publish before cleanup');
  };
  const check = (r, expected) => {
    exited(r);
    assert.equal(r.status, 0, r.stderr + r.stdout); assert.match(r.stdout, /STILL_OPEN/);
    const c = calls().at(-1); assert.equal(c.status, 0, JSON.stringify(c)); assert.match(c.bar, expected);
    assert.ok(c.argv.some(a => a.startsWith('--footer=') && a.includes('o open file')));
    checkOpenBinding(c.argv.find(a => /^--bind=(ctrl-)?o:/.test(a)));
  };
  return { base, main, ideas, memory, cache, file, note, summary, env, run, calls, paths, waitOpened, check, quote };
}
