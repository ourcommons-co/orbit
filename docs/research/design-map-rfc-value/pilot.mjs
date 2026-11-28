// A serial, fresh-session pilot. It deliberately never starts the conditional paired evaluation.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { codexDenyProfile } from '../../../ops/brainstorm.mjs';
import { sha, judge, pilotGate } from './evaluate.mjs';
import { snapshot } from './freeze.mjs';

const disabled = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'remote_plugin', 'skill_search',
  'multi_agent', 'multi_agent_v2', 'computer_use', 'browser_use', 'browser_use_external',
  'in_app_browser', 'in_app_local_automation', 'image_generation', 'view_image', 'code_mode_host'];
export function pilotArgs(cwd, schema, denyRead) {
  return ['exec', '--json', '--ephemeral', '--ignore-user-config', '--ignore-rules',
    '--skip-git-repo-check', '-C', cwd, '-m', 'gpt-6.1-sol', '--output-schema', schema,
    '-c', 'approval_policy="never"', '-c', 'model_reasoning_effort="low"',
    '-c', 'project_doc_max_bytes=0', '-c', 'web_search="disabled"', '-c', 'mcp_servers={}',
    '-c', 'skills.bundled.enabled=false', '--enable', 'skip_host_skill_discovery',
    ...disabled.flatMap(name => ['--disable', name]), ...codexDenyProfile('rfc_eval', denyRead), '-'];
}

export function parseAnswer(stdout) {
  const events = stdout.split('\n').filter(Boolean).map(line => JSON.parse(line));
  assert.ok(!events.some(e => e.type === 'turn.failed' || e.type === 'error'), 'Codex turn failed');
  let started = false;
  const calls = events.filter(e => {
    if (e.type === 'turn.started') started = true;
    if (!e.type?.startsWith('item.') || !e.item) return false;
    if (e.item.type === 'error' && !started) return false; // CLI startup diagnostics, not tools.
    return !['reasoning', 'agent_message'].includes(e.item.type);
  });
  assert.equal(calls.length, 0, 'closed-book condition attempted a tool');
  const thread_id = events.find(e => e.type === 'thread.started')?.thread_id;
  assert.ok(thread_id, 'fresh thread ID required');
  const final = events.filter(e => e.type === 'item.completed' && e.item?.type === 'agent_message').at(-1)?.item.text;
  assert.equal(typeof final, 'string', 'missing final answer');
  const answer = JSON.parse(final).answer;
  assert.equal(typeof answer, 'string', 'answer must be a string');
  const usage = events.findLast(e => e.type === 'turn.completed')?.usage;
  assert.ok(usage, 'completed turn usage required');
  return { thread_id, answer, tool_calls: calls.length, usage, events };
}

export function pilot({ liveDir, sourceDir, originalDir, manifest, scratch, output, recover = false }) {
  assert.ok(!existsSync(output), 'refusing to overwrite pilot results');
  assert.ok(recover || !existsSync(scratch), 'scratch directory must be fresh');
  const bytes = readFileSync(manifest), set = JSON.parse(bytes);
  assert.equal(set.questions.length, 40, 'frozen forty-question set required');
  const inputs_before = snapshot({ live: liveDir, original: originalDir }, sourceDir);
  assert.deepEqual(inputs_before, set.inputs_before, 'frozen input hashes changed');
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const revision = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  assert.equal(revision.status, 0, revision.stderr);
  const registration = spawnSync('git', ['log', '-1', '--format=%H', '--', resolve(manifest)], { cwd: root, encoding: 'utf8' });
  assert.equal(registration.status, 0, registration.stderr);
  const timestamp = spawnSync('git', ['show', '-s', '--format=%cI', registration.stdout.trim()], { cwd: root, encoding: 'utf8' });
  assert.equal(timestamp.status, 0, timestamp.stderr);
  const registered_at = new Date(timestamp.stdout.trim()).toISOString();
  mkdirSync(scratch, { recursive: true });
  const cwd = join(scratch, 'empty'); mkdirSync(cwd, { recursive: true });
  const schema = join(scratch, 'answer-schema.json');
  writeFileSync(schema, JSON.stringify({ type: 'object', additionalProperties: false,
    required: ['answer'], properties: { answer: { type: 'string' } } }));
  const args = pilotArgs(cwd, schema, [root, liveDir, sourceDir, originalDir]);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(CHAIN_|ORBIT_|CODEX_THREAD_ID$)/.test(key)));
  const version = spawnSync('codex', ['--version'], { encoding: 'utf8', env });
  assert.equal(version.status, 0, version.stderr);
  const result = { registered_commit: registration.stdout.trim(), registered_at, tooling_commit: revision.stdout.trim(),
    questions_sha256: sha(bytes), started_at: new Date().toISOString(),
    cli_version: version.stdout.trim(), model: 'gpt-6.1-sol', reasoning_effort: 'low',
    args: args.map(a => a.replaceAll(root, '$WORKTREE').replaceAll(liveDir, '$LIVE_MAP')
      .replaceAll(sourceDir, '$RFC_SOURCES').replaceAll(originalDir, '$ORIGINAL_MAP')),
    inputs_before, pilot: [], paired: [], cost_usd: null };
  for (const q of set.questions.slice(0, 10)) {
    const prompt = `Answer this RFC requirement-strength question from your existing knowledge only. Do not invoke any tool, read a file, browse, or search. Do not explain. If uncertain, give your best answer.\n\n${q.question}`;
    const rawFile = join(scratch, `${q.id}-1.jsonl`);
    const recovered = recover && existsSync(rawFile);
    const started_at = recovered ? null : new Date().toISOString(), attempts = [];
    let parsed;
    if (recovered) {
      parsed = parseAnswer(readFileSync(rawFile, 'utf8'));
      attempts.push({ attempt: 1, status: 0, recovered: true,
        recorded_at: statSync(rawFile).mtime.toISOString(),
        note: 'Original successful response retained after startup-diagnostic parser repair; no new model call.' });
    }
    for (let attempt = 1; !parsed && attempt <= 2; attempt++) {
      const call = spawnSync('codex', args, { input: prompt, encoding: 'utf8', env,
        cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
      writeFileSync(join(scratch, `${q.id}-${attempt}.jsonl`), call.stdout ?? '');
      writeFileSync(join(scratch, `${q.id}-${attempt}.stderr`), call.stderr ?? '');
      // Fail closed on observed knowledge-tool use; only transport/schema failures may retry.
      try {
        assert.equal(call.status, 0, `Codex exit ${call.status}: ${call.error?.message ?? call.stderr}`);
        parsed = parseAnswer(call.stdout);
        attempts.push({ attempt, status: call.status, stderr: call.stderr });
        break;
      } catch (error) {
        attempts.push({ attempt, status: call.status, error: error.message });
        if (error.message.includes('attempted a tool') || attempt === 2) throw error;
      }
    }
    result.pilot.push({ id: q.id, model: result.model, started_at, ended_at: new Date().toISOString(), recovered,
      prompt, prompt_sha256: sha(prompt), ...parsed, attempts });
    writeFileSync(join(scratch, 'partial.json'), JSON.stringify(result, null, 2) + '\n');
    console.error(`${q.id}: recorded fresh closed-book response`);
  }
  const scores = result.pilot.map(row => judge({ id: row.id,
    expected: set.questions.find(q => q.id === row.id).expected, answer: row.answer }));
  result.gate = pilotGate(scores);
  result.decision = result.gate.proceed ? 'headroom-present-paired-pending' : 'no-headroom';
  result.inputs_after = snapshot({ live: liveDir, original: originalDir }, sourceDir);
  assert.deepEqual(result.inputs_after, inputs_before, 'read-only inputs changed');
  result.ended_at = new Date().toISOString();
  // No absolute private paths occur in the published record.
  const rendered = JSON.stringify(result, null, 2).replaceAll(root, '$WORKTREE')
    .replaceAll(liveDir, '$LIVE_MAP').replaceAll(sourceDir, '$RFC_SOURCES').replaceAll(originalDir, '$ORIGINAL_MAP')
    .replaceAll(homedir(), '$USER_HOME');
  writeFileSync(output, rendered + '\n');
  console.error(JSON.stringify({ decision: result.decision, gate: result.gate }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [liveDir, sourceDir, originalDir, manifest, scratch, output, recovery] = process.argv.slice(2);
  assert.ok(output, 'usage: pilot.mjs LIVE_MAP RFC_SOURCES ORIGINAL_MAP MANIFEST FRESH_SCRATCH OUTPUT');
  pilot({ liveDir, sourceDir, originalDir, manifest, scratch: resolve(scratch), output, recover: recovery === '--recover' });
}
