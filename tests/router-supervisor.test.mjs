// Router S6 (T41, T42): the operator failure packet, and the supervisor as its own process over a real controller.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { failurePacket } from '../lib/router/supervisor.mjs';

const SUPERVISOR = fileURLToPath(new URL('../lib/router/supervisor.mjs', import.meta.url));
const scope = { work: 'T-ROUTED00001', step: 'build', attempt: 'a1', boundary: 'headless' };

test('T41: a crashed scorer still yields a local packet with executable choices and no hidden reasoning', () => {
  const p = failurePacket({ work: 'T-ROUTED00001', step: 'build', status: 'held', scope: 'headless', failure: { code: 'predictor-error', detail: 'scorer crashed' },
    evidence: ['predictor exited 17'], alternatives: ['use the qualified fallback fb-opus (covers implement/high)'], exclusions: ['gpt-6-astra: unqualified-role'],
    recommendation: 'use the qualified fallback', missing: null });
  assert.equal(p.applied, 'unknown');
  assert.equal(p.launch_grant, false, 'a recommendation is not a launch grant');
  assert.match(p.text, /HELD: T-ROUTED00001 step build/);
  assert.match(p.text, /alternative: use the qualified fallback/);
  assert.match(p.text, /excluded: gpt-6-astra/);
  const none = failurePacket({ work: 'T-X', status: 'held', scope: 'child', failure: { code: 'no-eligible', detail: 'nothing qualified' }, recommendation: 'qualify a configuration' });
  assert.match(none.text, /alternative: none supported/);
});

async function supervise(t, { controller, events = [], evidence = '{}', deadlineMs = 4000 }) {
  const dir = mkdtempSync(join(tmpdir(), 'router-supervisor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const holds = join(dir, 'holds'), eventsFile = join(dir, 'events.jsonl'), evidenceFile = join(dir, 'evidence.json');
  mkdirSync(holds);
  writeFileSync(eventsFile, events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : ''));
  writeFileSync(evidenceFile, evidence);
  const ctl = spawn(process.execPath, ['-e', controller], { stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(() => { try { ctl.kill('SIGKILL'); } catch { /* gone */ } });
  const sup = spawn(process.execPath, [SUPERVISOR, '--controller-pid', String(ctl.pid), '--events', eventsFile, '--expect', 'guard-loaded', '--deadline-ms', String(deadlineMs),
    '--evidence', evidenceFile, '--holds', holds, '--scope', JSON.stringify(scope), '--applied', JSON.stringify({ harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null }), '--poll-ms', '50'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; sup.stdout.on('data', (d) => { out += d; });
  const timer = setTimeout(() => sup.kill('SIGKILL'), 15_000);
  const code = await new Promise((done) => sup.on('close', done)); clearTimeout(timer);
  const files = readdirSync(holds);
  return { code, out, hold: files.length ? JSON.parse(readFileSync(join(holds, files[0]), 'utf8')) : null };
}

test('T42: a controller that exits without completing leaves a durable hold written by the supervisor', async (t) => {
  const r = await supervise(t, { controller: 'process.exit(17)', events: [{ event: 'guard-loaded' }] });
  assert.equal(r.code, 0);
  assert.equal(r.hold.failure.code, 'controller-exited');
  assert.deepEqual(r.hold.applied, { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null });
  assert.equal(r.hold.scope, 'headless');
  assert.match(r.hold.recommendation, /reconcile/);
});

test('T42: a missing interception event and an unreadable evidence store each hold, the controller still running', async (t) => {
  const missing = await supervise(t, { controller: 'process.stdin.resume()', deadlineMs: 400 });
  assert.equal(missing.hold.failure.code, 'interception-missing');
  assert.match(missing.hold.missing, /guard loaded/);
  const corrupt = await supervise(t, { controller: 'process.stdin.resume()', events: [{ event: 'guard-loaded' }], evidence: '{not json' });
  assert.equal(corrupt.hold.failure.code, 'evidence-store-failed');
});

test('a completed launch leaves no hold', async (t) => {
  const r = await supervise(t, { controller: 'process.exit(0)', events: [{ event: 'guard-loaded' }, { event: 'completed' }] });
  assert.equal(r.hold, null);
  assert.equal(existsSync(SUPERVISOR), true);
});
