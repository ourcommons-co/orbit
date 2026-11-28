#!/usr/bin/env node
// Probe for docs/research/harness-memory.md (F3, F4): the backlog read a long-lived process repeats each tick, at a
// chosen cadence, with footprint(1) of this process sampled as it goes. Read-only.
//   node docs/research/harness-memory/backlog-ticks.mjs --reader drain|morse [--ticks 68] [--nap 60] [--every 4]
// drain: ledger(backlogOf(main)), as ops/drain.mjs gather reads it. morse: scheduleInputs, as ops/morse.mjs reads it.
// With --expose-gc each sample also reports heapUsed after a forced collection (what the process truly retains).
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { backlogOf, ledger } from '../../../ops/backlog_cli.mjs';
import { scheduleInputs } from '../../../lib/morse/schedule.mjs';

const repo = resolve(import.meta.dirname, '../../..');
const { values } = parseArgs({ options: { reader: { type: 'string', default: 'drain' }, ticks: { type: 'string', default: '68' }, nap: { type: 'string', default: '60' }, every: { type: 'string', default: '4' } } });
const MB = n => Math.round(n / 1048576), started = Date.now();
const footprint = () => { try { return execFileSync('footprint', ['-p', String(process.pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/Footprint: ([\d.]+ [KMG]B)/)?.[1] ?? null; } catch { return null; } };
let held;
for (let tick = 1; tick <= Number(values.ticks); tick++) {
  const cpu = process.cpuUsage();
  held = values.reader === 'morse' ? await scheduleInputs({ main: repo }, process.env) : ledger(backlogOf(repo, process.env));
  const used = process.cpuUsage(cpu);
  if (tick === 1 || tick % Number(values.every) === 0) {
    const m = process.memoryUsage(), row = { tick, minutes: Number(((Date.now() - started) / 60000).toFixed(1)), tasks: held.all.length,
      cpu_ms: Math.round((used.user + used.system) / 1000), heapUsed: MB(m.heapUsed), heapTotal: MB(m.heapTotal), footprint: footprint() };
    if (globalThis.gc) { gc(); gc(); row.heapUsedAfterGc = MB(process.memoryUsage().heapUsed); }
    console.log(JSON.stringify(row));
  }
  if (Number(values.nap)) await new Promise(r => setTimeout(r, Number(values.nap) * 1000));
}
