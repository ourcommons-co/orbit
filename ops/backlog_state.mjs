#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { snapshot, projectForState, harnessSnapshot, planSnapshot } from '../lib/backlog-state.mjs';
import { isMain } from '../lib/is-main.mjs';
export async function main(args = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { json: { type: 'boolean' }, harness: { type: 'boolean' }, fresh: { type: 'boolean' }, watch: { type: 'boolean' }, task: { type: 'string' }, repo: { type: 'string' } } });
  const command = positionals[0] ?? 'snapshot';
  if (command === 'associations') {
    const { builtinBacklog } = await import('../lib/builtin-backlog.mjs');
    const p = projectForState(values.repo ?? process.cwd());
    if (!builtinBacklog(p.main, p.backlog)) { process.exitCode = 3; return; }
    const value = await snapshot(p.main, { fresh: values.fresh, reply: 'associations' });
    const clean = s => String(s ?? '').replace(/[\t\r\n]/g, ' ');
    for (const w of value.worktrees) if (w.path !== p.main) process.stdout.write(['WT', w.path, w.branch, w.tasks.join(' ')].map(clean).join('\t') + '\n');
    for (const b of value.branches) process.stdout.write(`BR\t${clean(b)}\n`);
    return;
  }
  if (command === 'plan') {
    // The shared durable-plan projection (lib/durable-plan-observations.mjs), one snapshot or a --watch stream.
    const show = value => process.stdout.write(values.json ? JSON.stringify(value) + '\n' :
      `${value.state} · generation ${value.generation ?? '?'}${value.error ? ` · ${value.error}` : ''}\n` +
      (value.plans ?? []).map(p => `${p.worktree} ${p.state}${p.plan ? ` r${p.plan.revision} ${p.plan.lifecycle} current ${p.plan.current_step ?? 'none'}` : ''}${p.error ? ` (${p.error})` : ''}\n`).join(''));
    const value = await planSnapshot(values.repo ?? process.cwd(), values.watch ? { onSnapshot: show } : {});
    if (!values.watch) show(value);
    return;
  }
  if (!['snapshot', 'watch', 'status', 'rebuild'].includes(command)) throw new Error('usage: orbit backlog-state snapshot|watch|status|rebuild|plan [--json] [--task ID] [--fresh] [--watch]');
  if (values.harness && command === 'watch') throw new Error('--harness is supported with snapshot or status; Ops and tab watchers subscribe directly');
  const print = value => process.stdout.write(values.json ? JSON.stringify(value) + '\n' :
    `${value.state} · generation ${value.generation} · base ${value.observedBaseSha ?? 'unavailable'}\n${value.monitoring ?? ''}\n` +
    (value.landed ?? []).map(r => `${r.id} ${r.status} ${r.title}\n`).join('') +
    (value.observations ?? []).map(o => `${o.task} ${o.delivery} ${o.worktree} (${o.state})\n`).join(''));
  const result = await snapshot(values.repo ?? process.cwd(), { command, task: values.task, fresh: values.fresh, ...(command === 'watch' ? { onSnapshot: print } : {}) });
  if (values.harness) { try { result.harness = await harnessSnapshot(values.repo ?? process.cwd()); } catch (error) { result.harness = { state: 'unavailable', error: error.message }; } }
  if (command !== 'watch') print(result);
}
if (isMain(import.meta.url)) main().catch(e => { if (process.argv.includes('--json')) console.log(JSON.stringify({ schemaVersion: 1, state: 'unavailable', error: e.message })); console.error(`backlog-state: ${e.message}`); process.exitCode = 1; });
