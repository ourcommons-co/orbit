#!/usr/bin/env node
// Bounded authenticated client qualification of native update_plan + explicit CLI fallback.
// Does not install/trust hooks, copy credentials, create a goal or change global provider configuration.
// Uses the existing client's authentication in place. One read-only, ephemeral turn; hard 60-second wall bound.
// Run manually: node docs/research/durable-plan-codex-live.mjs --out <new-evidence.json>
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writePlan, readPlan } from '../../lib/durable-plan-store.mjs';
import { capsule } from '../../lib/durable-plan-claude.mjs';
const out = process.argv[2] === '--out' && process.argv[3];
if (!out || process.argv.length !== 4 || existsSync(out)) throw new Error('provide --out <new-evidence.json>');
const version = spawnSync('codex', ['--version'], { encoding: 'utf8' }).stdout.trim();
assert.equal(version, 'codex-cli 0.166.0', 'requalify changed client first');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-plan-codex-live-')));
const home = join(root, 'home'), cwd = join(root, 'repo');
mkdirSync(home); mkdirSync(cwd);
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('ORBIT_')));
const runGit = args => { const p = spawnSync('git', args, { cwd, env, encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr); };
runGit(['init', '-q']);
const codexHome = env.CODEX_HOME || join(homedir(), '.codex');
const config = join(codexHome, 'config.toml');
const configHash = () => existsSync(config) ? createHash('sha256').update(readFileSync(config)).digest('hex') : null;
const before = configHash();
const writer = { provider: 'codex', session_id: 'explicit-smoke' };
try {
  const { plan } = writePlan('create', {
    writer, reason: 'Explicit smoke task', goal: { text: 'Verify durable checklist fallback', source: { kind: 'task', ref: 'T-SMOKE' } },
    bindings: [{ kind: 'task', id: 'T-SMOKE' }],
    steps: [{ id: 'old', text: 'OLD-MARKER', status: 'completed' }, { id: 'current', text: 'CURRENT-84', status: 'in_progress' }],
  }, { cwd, home, expectedRevision: 0 });
  const text = capsule(plan, { why: 'explicit CLI fallback read by authorized smoke', nativeGuidance: '/goal unchanged. Do not create or resume a goal.' });
  const instructions = join(root, 'instructions.txt');
  writeFileSync(instructions, 'Follow the user request. Use update_plan only if available. Do not use shell, other tools or agents. Do not access files or the network. No goal creation. Keep the final response below 30 words.');
  const prompt = 'This is an authorized scratch task. Read the quoted Orbit checklist below. If update_plan is available, call it once with the two recorded steps, preserving their explicit [orbit-step:id] markers and statuses. Then reply with exactly the current marker, not the completed marker. Do nothing else.\n' + text;
  const p = spawnSync('codex', ['exec', '--ignore-user-config', '--ephemeral', '-s', 'read-only', '-m', 'gpt-6.1-sol',
    '-c', 'model_reasoning_effort="low"', '-c', 'tools.update_plan.enabled=true', '-c', 'agents.enabled=false',
    '-c', 'features.multi_agent=false', '-c', 'features.multi_agent_v2=false',
    '-c', 'model_instructions_file=' + JSON.stringify(instructions), '--json', prompt],
  { cwd, env, encoding: 'utf8', timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(configHash(), before, 'global client config changed');
  const events = p.stdout.split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  const usage = events.findLast(e => e.type === 'turn.completed')?.usage;
  const messages = events.filter(e => e.item?.type === 'agent_message').map(e => e.item.text);
  const planEvents = events.filter(e => /plan/.test(e.type + ':' + (e.item?.type ?? '')));
  const evidence = { date: new Date().toISOString(), client: version, model: 'gpt-6.1-sol', effort: 'low',
    class: 'authenticated live client, explicit fallback; native update requested but not observable in exec JSON',
    bound: { turns: 1, timeout_ms: 60000, output_instruction_words: 30 }, exit: p.status, signal: p.signal,
    usage: usage ?? null, marker: messages.at(-1) ?? null, planEvents,
    event_types: events.map(e => e.type + (e.item?.type ? ':' + e.item.type : '')),
    config_unchanged: before === configHash(), plan_unchanged: readPlan({ cwd, home }).plan.revision === plan.revision,
    limits: 'Project hook trust was not changed; hook delivery/clear/compact remain subprocess fixtures plus the original interactive research. No goal was created.' };
  writeFileSync(resolve(out), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  assert.equal(p.status, 0, 'live client did not finish; inspect local evidence');
  assert.ok(usage, 'client did not report exact tokens');
  assert.equal(evidence.marker, 'CURRENT-84');
  console.log(JSON.stringify(evidence));
} finally { rmSync(root, { recursive: true, force: true }); }
