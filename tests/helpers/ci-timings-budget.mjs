// Deterministic refresh gate, a deliberately non-gating view of live shard timings, and the refresh itself.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { spawnExited } from './child-status.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const text = value => typeof value === 'string' && value.trim().length > 0;
const sum = values => values.reduce((a, b) => a + b, 0);
const sameNumber = (a, b) => Math.abs(a - b) < 0.000001;
const ratio = c => (c.observed_max_total_ms - c.observed_min_total_ms) / c.observed_min_total_ms;
const sourceValid = s => object(s) && Number.isSafeInteger(s.run_id) && s.run_id > 0 &&
  /^[a-f0-9]{40}$/.test(s.commit) && /^[a-f0-9]{40}$/.test(s.tested_merge_commit) &&
  /^\d{4}-\d{2}-\d{2}$/.test(s.date) && s.platform === 'ubuntu-latest' && s.unit === 'milliseconds';

export const SNAPSHOT = 'tests/fixtures/ci-timings.json';
export const REFRESH_COMMAND = 'node tests/helpers/ci-timings-budget.mjs refresh';
// Ubuntu shard 1 runs these files as named steps that emit no CI_TIMING row; their rows come from step timestamps.
export const NAMED_STEPS = {
  'scan for project-specific names and secrets': 'tests/scan.test.mjs',
  'adopt a scratch repository': 'tests/adopt.test.mjs',
  'a change reaches every adopted project': 'tests/propagation.test.mjs',
};
const SHARD_JOB = /^test \(ubuntu-latest, ([1-9]\d*)\)$/;
const SHARDS = 3;

export function validateBudget(snapshot, previous) {
  const errors = [];
  const durations = snapshot?.duration_ms;
  if (!object(durations) || !Object.keys(durations).length) return ['snapshot duration_ms must be a nonempty object'];
  for (const [file, ms] of Object.entries(durations)) {
    if (!positive(ms)) errors.push(`${file}: duration must be finite positive milliseconds`);
  }
  const b = snapshot.ceilings;
  if (!object(b)) return [...errors, 'missing or malformed ceilings block'];
  if (b.version !== 1) errors.push('unsupported ceilings version');
  if (!text(b.reason)) errors.push('ceilings require a recorded reason');
  if (!sourceValid(b.measured_source)) errors.push('ceilings require a valid measured_source');
  const c = b.calibration;
  if (!object(c) || !positive(c.observed_min_total_ms) || !positive(c.observed_max_total_ms) || c.observed_max_total_ms < c.observed_min_total_ms) {
    errors.push('ceiling calibration requires a valid observed total range');
  }
  if (!text(c?.derivation)) errors.push('ceiling margin derivation is required');
  if (!object(b.per_file)) return [...errors, 'missing or malformed per-file ceilings block'];
  const check = (label, record, actual) => {
    if (!object(record) || !positive(record.snapshot_ms) || !positive(record.ceiling_ms) ||
      typeof record.margin_ms !== 'number' || !Number.isFinite(record.margin_ms) || record.margin_ms < 0) {
      errors.push(`${label}: missing or malformed ceiling record`); return;
    }
    if (object(c) && !sameNumber(record.margin_ms, Math.ceil(record.snapshot_ms * ratio(c)))) errors.push(`${label}: margin must derive from observed spread`);
    if (!sameNumber(record.ceiling_ms, record.snapshot_ms + record.margin_ms)) errors.push(`${label}: ceiling must equal measured snapshot plus margin`);
    if (actual > record.ceiling_ms) errors.push(`${label}: ${actual} ms exceeds ceiling ${record.ceiling_ms} ms`);
  };
  check('serial total', b.serial_total, sum(Object.values(durations)));
  for (const [file, ms] of Object.entries(durations)) check(file, b.per_file[file], ms);
  for (const file of Object.keys(b.per_file)) if (!Object.hasOwn(durations, file)) errors.push(`${file}: ceiling has no snapshot measurement`);
  if (b.serial_total && !sameNumber(b.serial_total.snapshot_ms, sum(Object.values(b.per_file).map(r => r?.snapshot_ms)))) errors.push('serial total ceiling measurement must sum per-file measurements');

  const old = previous?.ceilings;
  // A nonempty old reason is not approval for a new value. Compare the entire record
  // (including calibration and measured source), not only the top-level total.
  const record = ({ reason, ...rest }) => rest;
  if (object(old) && !isDeepStrictEqual(record(b), record(old))) {
    if (!text(b.reason) || b.reason.trim() === old.reason?.trim()) errors.push('changed ceilings require a new recorded reason');
    if (!isDeepStrictEqual(b.measured_source, snapshot.source)) errors.push('changed ceilings must record this snapshot measured_source');
    for (const [file, ms] of Object.entries(durations)) if (b.per_file[file]?.snapshot_ms !== ms) errors.push(`${file}: changed ceiling must record the measured snapshot`);
  }
  return errors;
}

export function checkSnapshot(cwd, path = SNAPSHOT) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  if (git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('ceiling reason check requires full Git history (fetch-depth: 0)');
  const current = JSON.parse(readFileSync(resolve(cwd, path), 'utf8'));
  let introduced = current, previous;
  // Find where this ceiling record was introduced, not merely the last timing
  // refresh. A source/duration-only commit cannot hide an unreasoned increase.
  // Validate that historical measurement separately, so ordinary later refreshes
  // can keep the existing ceilings and their original measured source.
  for (const revision of git('log', '--format=%H', '--', path).split('\n').filter(Boolean)) {
    const snapshot = JSON.parse(git('show', `${revision}:${path}`));
    if (!isDeepStrictEqual(current.ceilings, snapshot.ceilings)) { previous = snapshot; break; }
    introduced = snapshot;
  }
  return [...new Set([...validateBudget(current), ...validateBudget(introduced, previous)])];
}

/** The current suite: every tests/*.test.mjs under cwd, in order; none when the folder is absent. */
export function currentTestFiles(cwd) {
  const dir = join(cwd, 'tests');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.test.mjs')).map(f => `tests/${f}`).sort();
}

// A shard log as CI tees it has bare lines; `gh run view --log` prefixes each with job, step and a timestamp.
const PREFIX = /^(?:[^\t\n]*\t[^\t\n]*\t)?(?:\d{4}-\d{2}-\d{2}T[\d:.]+Z )?/;
/** One shard's CI_SHARD selection and its complete, successful CI_TIMING rows, or an error naming what is wrong. */
export function shardRows(log, index) {
  const shards = [], rows = [];
  for (const raw of log.split(/\r?\n/)) {
    const line = raw.replace(PREFIX, '');
    if (line.startsWith('# CI_SHARD ')) shards.push(JSON.parse(line.slice(11)));
    if (line.startsWith('CI_TIMING ')) rows.push(JSON.parse(line.slice(10)));
  }
  const shard = shards[0];
  if (shards.length !== 1 || !Number.isSafeInteger(shard?.index) || shard.index !== index ||
    !Number.isSafeInteger(shard.total) || shard.total < shard.index || !Array.isArray(shard.files) || !shard.files.length ||
    shard.files.some(f => typeof f !== 'string') || new Set(shard.files).size !== shard.files.length) throw new Error('missing or malformed CI_SHARD selection');
  const measured = new Map();
  for (const row of rows) {
    if (!shard.files.includes(row.file) || measured.has(row.file) || !positive(row.duration_ms) || row.success !== true) throw new Error('invalid, duplicate, unexpected or failed CI_TIMING row');
    measured.set(row.file, row.duration_ms);
  }
  if (measured.size !== shard.files.length) throw new Error('incomplete CI_TIMING rows for selected shard');
  return { shard, measured };
}

const seconds = ms => (ms / 1000).toFixed(1);
/**
 * The refreshed snapshot from one main-side run: every Ubuntu shard's rows, the named-only rows from shard 1's step
 * timestamps, rows for deleted files dropped, every ceiling recomputed with the unchanged calibration, and
 * shard1_overhead carried over. Throws rather than returning a snapshot that would not validate.
 */
export function refreshSnapshot(previous, { run, jobs, logs, files }) {
  if (!object(previous?.ceilings?.calibration) || !positive(ratio(previous.ceilings.calibration))) throw new Error('the current snapshot must carry a ceilings calibration to keep');
  if (!object(run) || !Number.isSafeInteger(run.id)) throw new Error('run is missing or malformed');
  if (run.conclusion !== 'success') throw new Error(`run ${run.id} concluded ${run.conclusion ?? 'nothing yet'}; refresh takes a run whose conclusion is success`);
  if (!['push', 'merge_group'].includes(run.event)) throw new Error(`run ${run.id} is a ${run.event} run; refresh takes a main-side run (push or merge_group), whose head is the tested commit`);
  const started = run.run_started_at ?? run.created_at;
  if (!/^[a-f0-9]{40}$/.test(run.head_sha ?? '') || !/^\d{4}-\d{2}-\d{2}T/.test(started ?? '')) throw new Error(`run ${run.id} lacks a head commit or start time`);
  const shardJobs = new Map();
  for (const job of Array.isArray(jobs) ? jobs : []) { const m = SHARD_JOB.exec(job?.name ?? ''); if (m) shardJobs.set(Number(m[1]), job); }
  const indices = Array.from({ length: SHARDS }, (_, i) => i + 1);
  if (shardJobs.size !== SHARDS || !indices.every(i => shardJobs.has(i))) throw new Error(`run ${run.id} has ${shardJobs.size} Ubuntu shard jobs; refresh takes all ${SHARDS}`);
  const duration_ms = {};
  for (const index of indices) {
    const job = shardJobs.get(index);
    if (job.conclusion !== 'success') throw new Error(`Ubuntu shard ${index} (job ${job.id}) concluded ${job.conclusion}`);
    let rows;
    try { rows = shardRows(logs?.[job.id] ?? '', index); } catch (error) { throw new Error(`Ubuntu shard ${index} (job ${job.id}) log: ${error.message}`); }
    if (rows.shard.total !== SHARDS) throw new Error(`Ubuntu shard ${index} ran as ${index}/${rows.shard.total}, not of ${SHARDS}`);
    for (const [file, ms] of rows.measured) {
      if (Object.hasOwn(duration_ms, file)) throw new Error(`${file} has CI_TIMING rows on two shards`);
      duration_ms[file] = ms;
    }
  }
  const named = {};
  const steps = shardJobs.get(1).steps ?? [];
  for (const [name, file] of Object.entries(NAMED_STEPS)) {
    const step = steps.find(s => s?.name === name);
    if (step?.conclusion !== 'success') throw new Error(`named step "${name}" (${file}) ${step ? `concluded ${step.conclusion}` : 'is missing'} on Ubuntu shard 1`);
    const ms = Date.parse(step.completed_at) - Date.parse(step.started_at);
    if (!Number.isFinite(ms) || ms < 0) throw new Error(`named step "${name}" (${file}) has no usable timestamps`);
    if (Object.hasOwn(duration_ms, file)) throw new Error(`${file} has both a CI_TIMING row and a named step`);
    // Step timestamps have one-second resolution; a step inside it counts as one second, never zero.
    named[file] = duration_ms[file] = Math.max(ms, 1000);
  }
  const dropped = Object.keys(duration_ms).filter(f => !files.includes(f)).sort();
  for (const file of dropped) delete duration_ms[file];
  const unmeasured = files.filter(f => !Object.hasOwn(duration_ms, f));
  const sorted = Object.fromEntries(Object.keys(duration_ms).sort().map(f => [f, duration_ms[f]]));
  const count = Object.keys(sorted).length;
  if (!count) throw new Error(`run ${run.id} measured no current test file`);
  const source = { run_id: run.id, commit: run.head_sha, tested_merge_commit: run.head_sha, date: started.slice(0, 10), platform: 'ubuntu-latest', unit: 'milliseconds' };
  const { calibration } = previous.ceilings;
  const growth = ratio(calibration);
  const ceil = ms => ({ snapshot_ms: ms, margin_ms: Math.ceil(ms * growth), ceiling_ms: ms + Math.ceil(ms * growth) });
  const total = sum(Object.values(sorted));
  const previousDurations = object(previous.duration_ms) ? previous.duration_ms : {};
  const over = Object.entries(sorted).filter(([f, ms]) => positive(previous.ceilings.per_file?.[f]?.ceiling_ms) && ms > previous.ceilings.per_file[f].ceiling_ms).map(([f]) => f);
  const reason = `Refresh by \`${REFRESH_COMMAND}\` from ${run.event} run ${run.id} (attempt ${run.run_attempt ?? 1}, head ${run.head_sha}), all ${SHARDS} Ubuntu shards: ` +
    `${count} files, ${seconds(total)} s serial sum (previous snapshot: run ${previous.source?.run_id ?? 'unknown'}, ${Object.keys(previousDurations).length} files, ${seconds(sum(Object.values(previousDurations).filter(positive)))} s). ` +
    `Named-only scan, adopt and propagation rows from the same run's step timestamps (${Object.values(NAMED_STEPS).map(f => `${seconds(named[f])} s`).join(', ')}; one-second resolution). ` +
    `Dropped deleted files: ${dropped.join(', ') || 'none'}. Current files this run did not measure: ${unmeasured.length}. ` +
    `Every ceiling recomputed from this snapshot with the unchanged calibration; files over their previous ceiling: ${over.join(', ') || 'none'}; ` +
    `serial sum ${total > (previous.ceilings.serial_total?.ceiling_ms ?? Infinity) ? 'over' : 'within'} the previous ceiling. shard1_overhead unchanged.`;
  const snapshot = { source, duration_ms: sorted, ceilings: { version: 1, reason, measured_source: source, calibration, serial_total: ceil(total),
    per_file: Object.fromEntries(Object.entries(sorted).map(([f, ms]) => [f, ceil(ms)])) } };
  if (previous.shard1_overhead !== undefined) snapshot.shard1_overhead = previous.shard1_overhead;
  const errors = validateBudget(snapshot, previous);
  if (errors.length) throw new Error(`refreshed snapshot would not validate:\n${errors.join('\n')}`);
  return { snapshot, dropped, unmeasured, named, over, total };
}

function gh(args) {
  const r = spawnExited('gh', args, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 });
  if (r.status !== 0) throw new Error(`gh ${args.join(' ')}: ${r.stderr.trim()}`);
  return r.stdout;
}
/** Fetch one run's facts through gh and rewrite the snapshot at path; returns the refresh for the caller to report. */
export function refreshFromRun(runId, { cwd = process.cwd(), path = SNAPSHOT } = {}) {
  const previous = JSON.parse(readFileSync(resolve(cwd, path), 'utf8'));
  const repo = gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
  if (!/^[\w-]+\/[\w.-]+$/.test(repo) || ['.', '..'].includes(repo.split('/')[1])) throw new Error(`gh repo view returned an invalid repository: ${repo}`);
  const root = `repos/${repo}/actions/runs/${runId}`;
  const run = JSON.parse(gh(['api', root]));
  const page = JSON.parse(gh(['api', `${root}/jobs?per_page=100`]));
  if (!Array.isArray(page?.jobs) || page.jobs.length < page.total_count) throw new Error(`run ${runId} lists ${page?.total_count} jobs; only ${page?.jobs?.length ?? 0} were read`);
  // `gh run view --log` rather than the jobs/<id>/logs endpoint: `gh api` refuses a log that holds terminal escape
  // sequences (the runner's group markers) unless told to allow them, and the view prefixes lines PREFIX strips.
  const logs = {};
  for (const job of page.jobs) if (SHARD_JOB.test(job?.name ?? '')) logs[job.id] = gh(['run', 'view', String(runId), '--repo', repo, '--log', '--job', String(job.id)]);
  const result = refreshSnapshot(previous, { run, jobs: page.jobs, logs, files: currentTestFiles(cwd) });
  writeFileSync(resolve(cwd, path), JSON.stringify(result.snapshot, null, 2) + '\n');
  return { ...result, previous, path };
}

const heading = '## Suite timing advisory (Ubuntu shard 1)\n\n';
const unavailable = error => `${heading}Timing evidence unavailable: ${error}. This advisory never gates CI.\n`;
/**
 * The non-gating advisory for shard 1's live rows against the snapshot plus margin. With `files` (the current suite)
 * it also says when a refresh is due: the snapshot's prediction for this shard's measured files more than 25% under
 * the observed total, or more than 10% of the current files without a row. `runId` names the run to refresh from.
 */
export function advisory(snapshot, log, { files, runId } = {}) {
  try {
    const errors = validateBudget(snapshot);
    if (errors.length) throw new Error(errors.join('; '));
    const { shard, measured } = shardRows(log, 1);
    const lines = [];
    const growth = ratio(snapshot.ceilings.calibration);
    let baseline = 0, observed = 0, allKnown = true;
    for (const [file, ms] of measured) {
      const base = snapshot.duration_ms[file];
      if (!Object.hasOwn(snapshot.duration_ms, file)) {
        lines.push(`- ${file}: new file; refresh the snapshot.`); allKnown = false; continue;
      }
      baseline += base; observed += ms;
      const limit = base + Math.ceil(base * growth);
      if (ms > limit) lines.push(`- ${file}: ${ms} ms > snapshot + margin ${limit} ms (snapshot ${base} ms).`);
    }
    if (allKnown) {
      const limit = baseline + Math.ceil(baseline * growth);
      if (observed > limit) lines.push(`- shard ${shard.index}/${shard.total}: ${observed} ms > snapshot + margin ${limit} ms (snapshot ${baseline} ms).`);
    } else lines.push('- Shard total comparison unavailable until new files have snapshot measurements.');
    const due = [];
    if (baseline > 0 && observed > baseline * 1.25) due.push(`- Snapshot prediction ${Math.round(baseline)} ms for this shard's measured files is more than 25% under the observed ${Math.round(observed)} ms.`);
    if (Array.isArray(files) && files.length) {
      const missing = files.filter(f => !Object.hasOwn(snapshot.duration_ms, f));
      if (missing.length * 10 > files.length) due.push(`- ${missing.length} of ${files.length} current test files have no snapshot row (more than 10%).`);
    }
    if (due.length) due.push(`- Refresh is due: \`${REFRESH_COMMAND} ${runId ?? '<run-id>'}\` on a successful main-side run, then open the pull request.`);
    return heading + (lines.length ? lines.join('\n') : 'No measured file or shard total is over its snapshot margin.') + due.map(line => '\n' + line).join('') +
      '\n\nCoverage: this shard only. Refresh when a refresh is named due above, after the same excess on two consecutive ordinary main-side runs, or on any added/removed test file. Live timings never gate CI.\n';
  } catch (error) { return unavailable(error.message); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, input, fixture] = process.argv.slice(2);
  try {
    if (mode === 'report') {
      const snapshot = JSON.parse(readFileSync(fixture ?? SNAPSHOT, 'utf8'));
      const { GITHUB_RUN_ID, GITHUB_EVENT_NAME } = process.env;
      const runId = ['push', 'merge_group'].includes(GITHUB_EVENT_NAME) && /^[1-9]\d*$/.test(GITHUB_RUN_ID ?? '') ? GITHUB_RUN_ID : undefined;
      console.log(advisory(snapshot, readFileSync(input, 'utf8'), { files: currentTestFiles(process.cwd()), runId }));
    } else if (mode === 'check') {
      const path = input ?? SNAPSHOT;
      const errors = checkSnapshot(process.cwd(), path);
      if (errors.length) throw new Error(errors.join('\n'));
      console.log('Timing ceilings pass.');
    } else if (mode === 'refresh') {
      if (!/^[1-9]\d*$/.test(input ?? '')) throw new Error('usage: ci-timings-budget.mjs refresh <run-id> [snapshot]');
      const r = refreshFromRun(Number(input), { path: fixture ?? SNAPSHOT });
      const count = Object.keys(r.snapshot.duration_ms).length;
      console.log([`Refreshed ${r.path} from run ${r.snapshot.source.run_id} (${r.snapshot.source.date}, head ${r.snapshot.source.commit}).`,
        `Files measured: ${count} (previous snapshot: ${Object.keys(r.previous.duration_ms ?? {}).length}); serial sum ${seconds(r.total)} s.`,
        `Named-only rows from step timestamps: ${Object.entries(r.named).map(([f, ms]) => `${f} ${seconds(ms)} s`).join(', ')}.`,
        `Dropped deleted files: ${r.dropped.join(', ') || 'none'}.`,
        `Current files this run did not measure (median fallback until the next refresh): ${r.unmeasured.join(', ') || 'none'}.`,
        `Files over their previous ceiling: ${r.over.join(', ') || 'none'}. shard1_overhead unchanged.`,
        'Review the diff, then commit the snapshot and open the pull request.'].join('\n'));
    } else throw new Error('usage: ci-timings-budget.mjs check [snapshot] | report <log> [snapshot] | refresh <run-id> [snapshot]');
  } catch (error) {
    if (mode === 'report') console.log(unavailable(error.message));
    else { console.error(error.message); process.exitCode = 1; }
  }
}
