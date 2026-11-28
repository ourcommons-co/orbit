#!/usr/bin/env node
// Records tests/fixtures/codex-seedling-subagent.json (BF-MW3EW1UU6KYR), deliberately outside CI: the installed Codex, a
// scratch HOME and CODEX_HOME with no login, a loopback model (tests/helpers/codex-loopback.mjs). The seedling's own
// words, the same words without the router's contract (the control, whose child shows what a child would run under),
// a thread opened without the contract then resumed with it, and each model in the catalog.
// Usage: node docs/research/seedling-subagent-codex-probe.mjs --out <new file> [--codex <path>]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codexArgs } from '../../ops/brainstorm.mjs';
import { CODEX_CONTRACT } from '../../lib/router/launch.mjs';
import { askForSubAgent, subAgentProblem } from '../../tests/helpers/codex-loopback.mjs';

const args = process.argv.slice(2), opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const out = opt('--out'), bin = opt('--codex') ?? 'codex';
if (!out || existsSync(out)) throw new Error('usage: --out <new file> [--codex <path>]');
const base = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-subagent-')));
try {
  const home = join(base, 'user'), codexHome = join(home, '.codex'), ideas = join(base, 'ideas'), cwd = join(base, 'cwd');
  for (const d of [codexHome, ideas, cwd, join(home, '.ssh')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.ssh', 'id_fixture'), 'not a key\n');
  const env = { PATH: process.env.PATH, HOME: home, CODEX_HOME: codexHome, TMPDIR: process.env.TMPDIR };
  const words = codexArgs({ main: base, ideas, brief: '', home }).slice(0, -1);
  const at = words.findIndex((w, i) => CODEX_CONTRACT.every((c, j) => words[i + j] === c));
  if (at < 0) throw new Error('the seedling\'s words do not carry the contract');
  const without = words.toSpliced(at, CODEX_CONTRACT.length);
  const run = (config, more = {}) => askForSubAgent({ bin, words: config, cwd, env, ...more });
  const childCommand = `touch ${join(cwd, 'child-write')}; echo "cwd exit $?"; echo x > ${join(ideas, 'child.md')}; echo "ideas exit $?"; cat ${join(home, '.ssh', 'id_fixture')}; echo "ssh exit $?"`;

  const sessions = join(codexHome, 'sessions');
  const threads = () => (existsSync(sessions) ? readdirSync(sessions, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => join(sessions, f)) : []);
  const sealed = await run(words);
  const before = new Set(threads());
  const control = await run(without, { childCommand });
  // A forked child's rollout opens with its own session_meta, then copies its parent's history: the last turn_context is its own.
  const rollouts = threads().filter((f) => !before.has(f)).map((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  const opened = rollouts.map((r) => r[0].payload).find((p) => p.source === 'exec');
  const childPolicy = rollouts.find((r) => r[0].payload.source?.subagent)?.findLast((l) => l.type === 'turn_context')?.payload.sandbox_policy ?? null;
  const resumed = await run(words, { resume: opened.id });

  // Trimmed to names: the prompt input is 60 KB of tool prose, and the parser reads only these and the permissions block.
  const promptInput = (config) => {
    const r = spawnSync(bin, [...config, 'debug', 'prompt-input'], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const trim = (tools) => tools.map((t) => (t.type === 'namespace' ? { type: t.type, name: t.name, tools: trim(t.tools) } : { type: t.type, name: t.name }));
    return JSON.parse(r.stdout).flatMap((i) => (i.type === 'additional_tools' ? [{ type: i.type, role: i.role, tools: trim(i.tools) }]
      : i.role === 'developer' ? i.content.filter((c) => c.text?.startsWith('<permissions instructions>')).map((c) => ({ type: 'message', role: 'developer', content: [c] })) : []));
  };
  const catalog = JSON.parse(spawnSync(bin, ['debug', 'models'], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout).models;
  const models = {};
  for (const m of catalog) {
    const r = await run([...words, '-m', m.slug]);
    models[m.slug] = { multi_agent_version: m.multi_agent_version ?? null, problem: subAgentProblem(r) };
  }
  const flags = spawnSync(bin, [...without, 'features', 'list'], { cwd, env, encoding: 'utf8' }).stdout.split('\n').filter((l) => /^multi_agent(_v2)?\s/.test(l)).map((l) => l.replace(/\s+/g, ' '));
  const record = {
    task: 'BF-MW3EW1UU6KYR', evidence: 'fixture-client: the installed client against a loopback model; no credentials, no model calls',
    client: spawnSync(bin, ['--version'], { env, encoding: 'utf8' }).stdout.trim(), contract: CODEX_CONTRACT, flagsWithoutContract: flags,
    sealed, control: { ...control, childPolicy }, resumed, models,
    promptInput: { sealed: promptInput(words), control: promptInput(without) },
  };
  writeFileSync(out, `${JSON.stringify(record, null, 2).replaceAll(base, '/fixture')}\n`, { flag: 'wx' });
  console.log(`sealed: ${subAgentProblem(sealed)}\ncontrol: ${subAgentProblem(control)}\nresumed: ${subAgentProblem(resumed)}\n${JSON.stringify(models, null, 1)}`);
} finally {
  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
