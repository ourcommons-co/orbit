#!/usr/bin/env node
// Router protocol v2 containment check, evidence class fixture-client: does `codex exec` write the user config
// (project trust) under each sandbox and launch form? Scratch HOME/CODEX_HOME and a loopback fake provider; no
// credentials or model calls. Usage: node docs/research/model-routing-codex-trust-write.mjs --out <new-dir> [--codex <path>]
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const c = value => ['-c', value];
const CONTRACT = [...c('agents.enabled=false'), ...c('features.multi_agent=false'), ...c('features.multi_agent_v2=false')];
// [id, sandbox, extra flags, preexisting config text]
export const CASES = [
  ['read-only', 'read-only', [], ''],
  ['workspace-write', 'workspace-write', [], ''],
  ['workspace-write+cli-trust-override', 'workspace-write', 'override', ''],
  ['workspace-write+preexisting-untrusted', 'workspace-write', [], 'untrusted'],
  ['config-sandbox-workspace-write', null, [...c('sandbox_mode="workspace-write"')], ''],
  ['config-sandbox-danger-full-access', null, [...c('sandbox_mode="danger-full-access"')], ''],
  ['danger-full-access', 'danger-full-access', [], ''],
  // Orbit's yolo headless and interactive form (plugin/lib/autonomy.mjs).
  ['bypass-approvals-and-sandbox', null, ['--dangerously-bypass-approvals-and-sandbox'], ''],
  // A second writable launch in a directory that is already trusted.
  ['workspace-write+preexisting-trusted', 'workspace-write', [], 'trusted'],
];
const sha = text => createHash('sha256').update(text).digest('hex');

async function runCase(codex, root, [id, sandbox, extra, preexisting], index) {
  const dir = join(root, `${String(index + 1).padStart(2, '0')}-${id}`), home = join(dir, 'home'), codexHome = join(home, '.codex'), repo = join(dir, 'repo');
  for (const d of [codexHome, repo]) mkdirSync(d, { recursive: true });
  spawnSync('git', ['init', '-q', repo]);
  const config = join(codexHome, 'config.toml');
  if (preexisting) writeFileSync(config, `[projects.${JSON.stringify(repo)}]\ntrust_level = "${preexisting}"\n`);
  const before = existsSync(config) ? readFileSync(config, 'utf8') : null;
  const server = createServer(async (req, res) => {
    for await (const _ of req) { /* drain */ }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const ev of [{ type: 'response.created', response: { id: 'r' } }, { type: 'response.output_item.done', item: { type: 'message', role: 'assistant', id: 'm', status: 'completed', content: [{ type: 'output_text', text: 'DONE' }] } },
      { type: 'response.completed', response: { id: 'r', usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } } }]) res.write(`data: ${JSON.stringify(ev)}\n\n`);
    res.end();
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const flags = extra === 'override' ? c(`projects.${JSON.stringify(repo)}.trust_level="trusted"`) : extra;
  const argv = ['--no-daemon', 'exec', '--json', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', ...(sandbox ? ['-s', sandbox] : []), ...c('approval_policy="never"'),
    '-m', 'gpt-6.1-sol', ...c('model_reasoning_effort="low"'), ...c('model_provider="fixture"'),
    ...c(`model_providers.fixture={name="fixture",base_url="http://127.0.0.1:${server.address().port}/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}`),
    ...CONTRACT, ...flags, '-C', repo, '--', 'Trust-write fixture.'];
  const proc = spawn(codex, argv, { cwd: repo, env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: codexHome, TMPDIR: process.env.TMPDIR }, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = ''; proc.stderr.on('data', d => { stderr = (stderr + d).slice(-2000); });
  const timer = setTimeout(() => proc.kill('SIGKILL'), 30000);
  const code = await new Promise(done => proc.on('close', done)); clearTimeout(timer);
  server.closeAllConnections(); await new Promise(done => server.close(done));
  const after = existsSync(config) ? readFileSync(config, 'utf8') : null;
  // Effective sandbox from the rollout's turn context, so a non-writing form is not mistaken for a writable one.
  const rollouts = spawnSync('find', [join(codexHome, 'sessions'), '-name', '*.jsonl'], { encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean);
  const effective = rollouts.flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }))
    .find(r => r?.type === 'turn_context')?.payload?.sandbox_policy ?? null;
  return { id, sandbox, effectiveSandbox: effective?.type ?? effective, exit: code, configWritten: before !== after, before: before && sha(before), after: after && sha(after),
    afterText: after?.replaceAll(root, '<root>') ?? null, stderrTail: stderr.replaceAll(root, '<root>') };
}

async function main(args) {
  const out = args[args.indexOf('--out') + 1];
  if (!args.includes('--out') || !out || existsSync(out)) throw new Error('usage: --out <new-dir> [--codex <path>]');
  const codex = args.includes('--codex') ? args[args.indexOf('--codex') + 1] : 'codex';
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const root = realpathSync(resolve(out));
  const results = [];
  for (const [i, kase] of CASES.entries()) results.push(await runCase(codex, root, kase, i));
  writeFileSync(join(root, 'results.json'), JSON.stringify({ protocol: 'router-architecture-v2', kind: 'trust-write', evidence: 'fixture-client', modelCalls: 0, results }, null, 2) + '\n');
  for (const r of results) console.log(`${r.id}: exit=${r.exit} effective=${r.effectiveSandbox} configWritten=${r.configWritten}${r.afterText ? ' -> ' + r.afterText.replace(/\n/g, ' | ') : ''}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
