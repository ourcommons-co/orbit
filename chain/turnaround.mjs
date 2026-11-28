#!/usr/bin/env node
// Read turnaround without changing run state or the installed program report/status runtime.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runPath } from '../plugin/lib/paths.mjs';
import { mainCheckout, programsDir, programDir } from './program-paths.mjs';

const unknown = 'unknown';
const phases = { A: ['ci_ok', 'unit_end'], B: ['unit_end', 'agent_launched'],
  C: ['agent_launched', 'agent_start'], D: ['agent_start', 'unit_start'], total: ['ci_ok', 'unit_start'] };
const submarks = { end_to_handover: ['unit_end', 'handover_ready'], handover_to_usage: ['handover_ready', 'agent_usage'],
  usage_to_accepted: ['agent_usage', 'unit_accepted'], accepted_to_launch: ['unit_accepted', 'agent_launched'],
  start_to_ack: ['agent_start', 'handover_complete'], ack_to_backlog: ['handover_complete', 'backlog_refreshed'],
  backlog_to_unit: ['backlog_refreshed', 'unit_start'], end_to_run_ended: ['unit_end', 'run_ended'] };
const columns = { ...phases, ...submarks };
const stamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)
  && Number.isFinite(Date.parse(value)) ? value : unknown;
// The recorded baseline subtracts whole-second marks, including program events with milliseconds.
const second = value => Math.floor(Date.parse(value) / 1000);
const seconds = (a, b) => stamp(a) !== unknown && stamp(b) !== unknown && Date.parse(b) >= Date.parse(a)
  ? second(b) - second(a) : unknown;
const jsonFile = file => JSON.parse(readFileSync(file, 'utf8'));
function log(file) {
  try { return readFileSync(file, 'utf8').split('\n').filter(line => line.trim()).map(line => JSON.parse(line)); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}

function gh(args, json = true) {
  const r = spawnSync('gh', args, { encoding: 'utf8', timeout: 30_000, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(r.stderr?.trim() || r.error?.message || `gh exited ${r.status}`);
  return json ? JSON.parse(r.stdout) : r.stdout.trim();
}

function githubCI(pr, branch, endedAt, repository) {
  try {
    const head = gh(['pr', 'view', String(pr), '--json', 'headRefOid,mergeCommit']).headRefOid;
    if (!head) throw new Error('pull request final head unavailable');
    const runs = gh(['run', 'list', '--branch', branch, '--json', 'databaseId,headSha,conclusion,event,attempt', '--limit', '100']);
    const matching = runs.filter(r => r.headSha === head && r.event === 'pull_request')
      .sort((a, b) => a.databaseId - b.databaseId);
    if (!matching.length) throw new Error('no successful pull_request run on final head');
    for (const run of matching) {
      if (!Number.isSafeInteger(run.databaseId) || !Number.isSafeInteger(run.attempt) || run.attempt < 1) continue;
      for (let attempt = run.attempt; attempt >= 1; attempt--) {
        // A post-close rerun may replace the run list's conclusion. Earlier attempts keep
        // their own verdict; never infer it from the latest attempt or from a lone job.
        if (attempt === run.attempt) {
          if (run.conclusion !== 'success') continue;
        } else {
          const metadata = gh(['api', `repos/${repository()}/actions/runs/${run.databaseId}/attempts/${attempt}`]);
          if (metadata.id !== run.databaseId || metadata.head_sha !== head || metadata.event !== 'pull_request'
            || metadata.run_attempt !== attempt || metadata.status !== 'completed' || metadata.conclusion !== 'success') continue;
        }
        const jobs = [];
        for (let page = 1; ; page++) {
          const result = gh(['api', `repos/${repository()}/actions/runs/${run.databaseId}/attempts/${attempt}/jobs?per_page=100&page=${page}`]);
          if (!Array.isArray(result.jobs)) throw new Error('unreadable jobs response');
          jobs.push(...result.jobs);
          if (result.jobs.length < 100) break;
        }
        const job = jobs.find(j => j.name === 'ci-ok' && j.conclusion === 'success' && stamp(j.completed_at) !== unknown
          && Date.parse(j.completed_at) <= Date.parse(endedAt));
        if (job) return { completed_at: job.completed_at, run_id: run.databaseId, attempt, head_sha: head };
      }
    }
    throw new Error('no successful ci-ok job before unit-end in the final head successful attempt');
  } catch (e) { return { completed_at: unknown, reason: `ci-ok: ${e.message}` }; }
}

function reading(runId, { ciFile, baselineFile }) {
  const root = process.env.CHAIN_REPO_ROOT ?? path.resolve(import.meta.dirname, '..');
  const runs = process.env.CHAIN_RUNS_DIR ?? path.join(mainCheckout(root), '.orbit/chain');
  const dir = runPath(runs, runId), run = jsonFile(path.join(dir, 'run.json'));
  const entries = log(path.join(dir, 'log.jsonl'));
  const programEntries = run.program ? log(path.join(programDir(run.program, programsDir(root)), 'log.jsonl'))
    .filter(e => e.run_id === runId) : [];
  const offline = ciFile ? jsonFile(ciFile) : null;
  if (ciFile && (!offline || typeof offline !== 'object' || Array.isArray(offline))) {
    throw new Error('ci-ok-file must contain a JSON map of unit numbers to UTC completion times');
  }
  const baseline = baselineFile ? jsonFile(baselineFile) : null;
  let repo;
  const repository = () => repo ??= gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], false);
  // Match program acceptance: a rejected execution must not count alongside its repair.
  const ended = new Map(entries.filter(e => e.event === 'unit-end').map(e => [e.unit, e]));
  const units = [];
  for (const end of ended.values()) {
    const pr = end.pr ?? entries.findLast(e => e.unit === end.unit && e.event === 'pr-landed')?.pr;
    if (!pr) continue;
    const later = entries.filter(e => e.unit > end.unit && ['agent-launched', 'agent-start', 'unit-start'].includes(e.event));
    const nextUnit = later.length ? Math.min(...later.map(e => e.unit)) : null;
    const incoming = entries.filter(e => e.unit === nextUnit);
    // A recovery launch for the outgoing unit is never its successor. For the incoming unit,
    // use the launch that owns its unit-start, excluding abandoned boots of that same unit.
    const unitStart = incoming.find(e => e.event === 'unit-start');
    const launch = incoming.findLast(e => e.event === 'agent-launched' && (!unitStart || e.session_id === unitStart.session_id));
    const session = unitStart?.session_id ?? launch?.session_id;
    const fromIncoming = event => incoming.find(e => e.event === event && (!session
      || (e.agent_session_id ?? e.session_id) === session));
    // Monitors label usage with the session's launch unit, even if it continued into later units.
    const outgoing = event => entries.find(e => e.event === event && (e.unit === end.unit || event === 'agent-usage' && end.session_id)
      && (!end.session_id || e.session_id === end.session_id) && Date.parse(e.ts) >= Date.parse(end.ts));
    const branch = run.plan_snapshot?.workspace?.branch?.replaceAll('{unit}', String(end.unit));
    const ci = offline !== null ? { completed_at: stamp(offline[end.unit]),
      ...(stamp(offline[end.unit]) === unknown ? { reason: 'ci-ok: missing or invalid offline completion time' } : {}) }
      : branch ? githubCI(pr, branch, end.ts, repository) : { completed_at: unknown, reason: 'ci-ok: missing plan snapshot branch' };
    const marks = { ci_ok: ci.completed_at, unit_end: stamp(end.ts),
      agent_launched: stamp(launch?.ts), agent_start: stamp(fromIncoming('agent-start')?.ts), unit_start: stamp(unitStart?.ts),
      handover_ready: stamp(outgoing('handover-ready')?.ts), agent_usage: stamp(outgoing('agent-usage')?.ts),
      unit_accepted: stamp(programEntries.find(e => e.event === 'unit-accepted' && e.unit === end.unit && e.pr === pr)?.ts),
      handover_complete: stamp(fromIncoming('handover-complete')?.ts), backlog_refreshed: stamp(fromIncoming('backlog-refreshed')?.ts),
      run_ended: nextUnit === null ? stamp(programEntries.find(e => e.event === 'run-ended')?.ts) : unknown };
    const durations = Object.fromEntries(Object.entries(columns).map(([key, [a, b]]) => [key, seconds(marks[a], marks[b])]));
    const reasons = ci.reason ? [ci.reason] : [];
    for (const [key, [a, b]] of Object.entries(columns)) {
      if (durations[key] === unknown) reasons.push(`${key}: missing, invalid or out-of-order ${a}/${b}`);
    }
    const row = { unit: end.unit, next_unit: nextUnit, pr, marks, seconds: durations, ci, reasons };
    if (baseline) row.comparison = Object.fromEntries(Object.keys(columns).map(key => [key, {
      baseline: typeof baseline.means?.[key] === 'number' ? baseline.means[key] : unknown,
      difference: typeof durations[key] === 'number' && typeof baseline.means?.[key] === 'number'
        ? durations[key] - baseline.means[key] : unknown,
    }]));
    units.push(row);
  }
  const transitions = units.filter(row => row.next_unit !== null);
  const samples = {}, means = {};
  for (const key of Object.keys(columns)) {
    const rows = key === 'end_to_run_ended' ? units.filter(row => row.next_unit === null) : transitions;
    const values = rows.map(row => row.seconds[key]).filter(value => typeof value === 'number');
    samples[key] = values.length;
    means[key] = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : unknown;
  }
  return { run_id: runId, program: run.program ?? null, units, means, samples, transitions: transitions.length,
    ...(baseline ? { baseline: { run_id: baseline.run_id, means: baseline.means } } : {}) };
}

const cell = value => String(value).replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');
function markdown(report) {
  const label = row => row.next_unit === null ? `${row.unit}, last` : `${row.unit} to ${row.next_unit}`;
  const table = (marks, keys) => {
    const header = ['Transition', 'PR', ...marks, ...keys.flatMap(key => report.baseline ? [key, `${key} baseline`, `${key} difference`] : [key])];
    const metricCells = (values, comparison) => keys.flatMap(key => report.baseline
      ? [values[key], comparison[key].baseline, comparison[key].difference] : [values[key]]);
    const rows = report.units.map(row => [label(row), `#${row.pr}`, ...marks.map(key => row.marks[key]), ...metricCells(row.seconds, row.comparison)]);
    const comparison = Object.fromEntries(keys.map(key => [key, { baseline: report.baseline?.means[key] ?? unknown,
      difference: typeof report.means[key] === 'number' && typeof report.baseline?.means[key] === 'number'
        ? report.means[key] - report.baseline.means[key] : unknown }]));
    rows.push([`Mean of ${report.transitions} transitions`, '', ...marks.map(() => ''), ...metricCells(report.means, comparison)]);
    return [header, header.map(() => '---'), ...rows].map(row => `| ${row.map(cell).join(' | ')} |`).join('\n');
  };
  return [`Turnaround for ${report.run_id} (seconds; means exclude unknown values and the last row).`,
    'A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.',
    table(['ci_ok', 'unit_end', 'agent_launched', 'agent_start', 'unit_start'], Object.keys(phases)),
    table(['handover_ready', 'agent_usage', 'unit_accepted', 'handover_complete', 'backlog_refreshed', 'run_ended'], Object.keys(submarks)),
    'end_to_run_ended has its own last-row mean. Each phase is an observation, not a measured effect.',
    ...report.units.filter(row => row.reasons.length).map(row => `${label(row)}: ${row.reasons.map(cell).join('; ')}.`)].join('\n\n');
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    json: { type: 'boolean' }, baseline: { type: 'string' }, 'ci-ok-file': { type: 'string' },
  } });
  if (positionals.length !== 1) throw new Error('usage: node chain/turnaround.mjs <run-id> [--json] [--baseline <file>] [--ci-ok-file <file>]');
  const report = reading(positionals[0], { ciFile: values['ci-ok-file'], baselineFile: values.baseline });
  console.log(values.json ? JSON.stringify(report, null, 2) : markdown(report));
} catch (e) { console.error(e.message); process.exitCode = 1; }
