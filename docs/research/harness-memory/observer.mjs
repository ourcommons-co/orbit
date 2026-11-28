#!/usr/bin/env node
// Probe for docs/research/harness-memory.md (F6): this checkout's backlog observer and one BACKLOG subscriber under a
// scratch HOME (their own database, socket and lock, so the user's observer is untouched), sampled with footprint(1).
// Both are ended at the close; the scratch folders are removed.
//   node docs/research/harness-memory/observer.mjs [--minutes 3]
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const repo = resolve(import.meta.dirname, '../../..');
const { values } = parseArgs({ options: { minutes: { type: 'string', default: '3' } } });
const home = mkdtempSync(join(tmpdir(), 'harness-memory-home-')), cache = mkdtempSync(join(tmpdir(), 'harness-memory-cache-'));
process.env.HOME = home;
const { statePaths } = await import('../../../lib/backlog-state.mjs');
const paths = statePaths(), sleep = ms => new Promise(r => setTimeout(r, ms));
const footprint = pid => { try { return execFileSync('footprint', ['-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/Footprint: ([\d.]+ [KMG]B)/)?.[1] ?? null; } catch { return null; } };
const observerPid = () => { try { return JSON.parse(execFileSync('cat', [join(paths.lock, 'owner.json')], { encoding: 'utf8' })).pid; } catch { return null; } };
const subscriber = spawn(process.execPath, [join(repo, 'ops/backlog_view.mjs'), 'subscribe', '--repo', repo, '--cache', join(cache, 'backlog'), '--count-file', join(cache, 'count'), '--pane-file', join(cache, 'pane')],
  { env: { ...process.env, HOME: home }, stdio: 'ignore' });
for (let minute = 1; minute <= Number(values.minutes); minute++) {
  await sleep(60000);
  const size = file => { try { return statSync(file).size; } catch { return null; } };
  console.log(JSON.stringify({ minute, subscriber: footprint(subscriber.pid), observer: footprint(observerPid()),
    ledger_json_bytes: size(join(cache, 'backlog', 'ledger.json')), database_bytes: size(paths.database) }));
}
const observer = observerPid();
subscriber.kill('SIGTERM');
if (observer) try { process.kill(observer, 'SIGTERM'); } catch { /* already gone */ }
await sleep(3000);
for (const dir of [home, cache, dirname(paths.socket)]) rmSync(dir, { recursive: true, force: true });
