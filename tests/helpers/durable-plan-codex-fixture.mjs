// Sanitized 0.166.0 stdin and app-server process responses; module under test is never stubbed.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { claudeFixture } from './durable-plan-claude-fixture.mjs';
import { hookCommand } from '../../lib/durable-plan-codex-capability.mjs';
import { spawnExited } from './child-status.mjs';
import { actor, task } from './durable-plan-fixture.mjs';

export function discoveryResponses(cwd) {
  const name = { type: 'project', dotCodexFolder: join(cwd, '.codex') }, version = 'sha256:fixture';
  return {
    config: { config: { features: { hooks: true } }, origins: { 'tools.update_plan.enabled': { name, version } },
      layers: [{ name, version, config: { tools: { update_plan: { enabled: true } } } }] },
    hooks: { data: [{ cwd, warnings: [], errors: [], hooks: ['sessionStart', 'userPromptSubmit', 'postToolUse'].map(eventName => ({
      source: 'project', eventName, handlerType: 'command', command: hookCommand(), enabled: true, trustStatus: 'trusted', currentHash: 'sha256:fixture',
    })) }] },
  };
}
export function codexFixture(t) {
  const f = claudeFixture(t);
  const bin = join(f.root, 'bin'); mkdirSync(bin);
  const responses = join(f.root, 'discovery.json');
  writeFileSync(responses, JSON.stringify(discoveryResponses(f.worktree)));
  const fake = join(bin, 'codex'), server = join(bin, 'server.cjs');
  writeFileSync(fake, `#!/bin/sh
if [ "$1" = "--version" ]; then
  printf '%s\\n' "\${FIXTURE_VERSION:-codex-cli 0.166.0}"
  exit 0
fi
exec '${process.execPath.replaceAll("'", "'\\''")}' '${server.replaceAll("'", "'\\''")}'
`, { mode: 0o755 });
  writeFileSync(server, `
const fs=require('fs'),rl=require('readline');
rl.createInterface({input:process.stdin}).on('line',l=>{
const m=JSON.parse(l);if(!m.id)return;
if(!['initialize','config/read','hooks/list'].includes(m.method))process.exit(7);
const data=JSON.parse(fs.readFileSync(process.env.FIXTURE_DISCOVERY));
const result=m.method==='initialize'?{}:m.method==='config/read'?data.config:data.hooks;
process.stdout.write(JSON.stringify({id:m.id,result})+'\\n');
});
`, { mode: 0o755 });
  const env = { ...f.env, PATH: bin + ':' + f.env.PATH, CODEX_HOME: join(f.home, '.codex'), FIXTURE_DISCOVERY: responses };
  const hook = (payload, extra = {}) => spawnExited(process.execPath, [resolve('codex/hooks/durable-plan.mjs')], {
    cwd: f.worktree, env: { ...env, ...extra }, input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', timeout: 15000,
  });
  let uses = 0;
  const post = (plan, extra = {}) => ({ session_id: 'S1', cwd: f.worktree, transcript_path: '/tmp/sanitized-rollout.jsonl',
    hook_event_name: 'PostToolUse', tool_name: 'update_plan', tool_use_id: 'call_' + ++uses,
    tool_input: { plan }, tool_response: 'Plan updated', model: 'fixture-model', permission_mode: 'default', ...extra });
  const context = r => f.ok(r)?.hookSpecificOutput?.additionalContext ?? '';
  const setDiscovery = fn => { const d = JSON.parse(readFileSync(responses)); fn(d); writeFileSync(responses, JSON.stringify(d)); };
  const seed = options => {
    f.seed({ writer: { provider: 'codex', session_id: 'S1' }, ...options });
    f.mutate('attach', { writer: actor, binding: task, reason: 'Explicit external fixture writer' });
    const restored = f.ok(hook(f.start('startup', 'S1')));
    if (!restored?.hookSpecificOutput?.additionalContext?.includes('ORBIT PLAN')) throw new Error('fixture startup did not restore: ' + JSON.stringify(restored));
    return f.show();
  };
  const item = (id, text, status) => ({ step: id ? `[orbit-step:${id}] ${text}` : text, status });
  return { ...f, env, hook, post, context, setDiscovery, seed, item };
}
