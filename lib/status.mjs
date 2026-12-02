// Pure projections of GitHub, chain status and stranded scan responses.
import { lanesText } from '../ops/lane_status.mjs';
import { POLICY_VERSION } from './router/profiles.mjs';

const RUN_ID = /\/actions\/runs\/(\d+)(?:[/?#]|$)/;

/**
 * GitHub keeps the check runs of every workflow run on a head in the rollup, so a re-run that passes sits beside the
 * superseded run's failure for as long as the head lives. Only each workflow's newest run is judged: grouped by the run
 * id in detailsUrl (or by startedAt when there is no run id), newest by start time, then by run id. A workflow is told
 * by workflowName, else by the check's context or name. An entry with neither run id nor start, such as a
 * StatusContext, belongs to no run and is always judged.
 */
export function newestRuns(entries) {
  const workflows = new Map(), unplaced = [];
  for (const c of entries) {
    const id = String(c?.detailsUrl ?? '').match(RUN_ID)?.[1] ?? null;
    const started = Date.parse(c?.startedAt);
    const key = id ?? (Number.isFinite(started) ? `at:${started}` : null);
    if (key == null) { unplaced.push(c); continue; }
    const flow = String(c.workflowName ?? c.context ?? c.name ?? '');
    const runs = workflows.get(flow) ?? new Map();
    const run = runs.get(key) ?? { id: Number(id ?? 0), started: -Infinity, entries: [] };
    if (started > run.started) run.started = started;
    run.entries.push(c);
    runs.set(key, run);
    workflows.set(flow, runs);
  }
  const newest = [...workflows.values()].flatMap(runs => [...runs.values()].sort((a, b) => (b.started - a.started) || (b.id - a.id))[0].entries);
  return [...unplaced, ...newest];
}

export function ciState(checks) {
  if (checks == null) return 'missing';
  if (!Array.isArray(checks)) throw new Error('invalid pull request checks');
  const states = newestRuns(checks.filter(c => c?.name === 'ci-ok' || c?.context === 'ci-ok')).map(c => {
    if (c.name === 'ci-ok' && c.status !== 'COMPLETED') return 'pending';
    const value = (c.conclusion || c.state || 'unknown').toLowerCase();
    return ['error', 'timed_out', 'action_required', 'startup_failure', 'stale'].includes(value) ? 'failure' : value;
  });
  if (!states.length) return 'missing';
  // Within that run, one successful duplicate must not hide a failure or outstanding job.
  return ['failure', 'cancelled', 'pending', 'unknown', 'skipped', 'neutral'].find(s => states.includes(s))
    ?? (states.every(s => s === 'success') ? 'success' : 'unknown');
}

export function pullRequests(rows) {
  if (!Array.isArray(rows)) throw new Error('invalid pull request list');
  return rows.map(p => {
    if (!Number.isInteger(p?.number) || typeof p.title !== 'string' || typeof p.headRefName !== 'string')
      throw new Error('invalid pull request record');
    return { number: p.number, title: p.title, branch: p.headRefName, ci: ciState(p.statusCheckRollup) };
  });
}

export function liveRuns(batches, programs) {
  return [
    ...batches.filter(s => s.unavailable || s.live).map(s => s.unavailable ? s :
      { kind: 'batch', id: s.run_id, state: 'live', batch: s.batch, units_done: s.units_done }),
    ...programs.filter(s => s.unavailable || !s.terminal).map(s => s.unavailable ? s :
      { kind: 'program', id: s.program, title: s.title, state: s.state }),
  ];
}

export function strandedTasks(scan) {
  const missing = [];
  if (!scan.checked.origin) missing.push('origin could not be reached; pushed state uses local tracking refs');
  if (!scan.checked.prs) missing.push('gh could not list pull requests; PR numbers are unavailable');
  return missing.length ? { unavailable: missing.join('; '), tasks: scan.tasks } : scan.tasks;
}

// Keep terminal control characters and long external titles out of the compact tables.
const clean = value => String(value ?? '-').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const cell = value => clean(value).slice(0, 80);
function table(headers, rows) {
  const data = [headers, ...rows].map(row => row.map(cell));
  const widths = headers.map((_, i) => Math.max(...data.map(row => row[i].length)));
  return data.map(row => row.map((v, i) => v.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
}

/** The lander line: what `orbit land` reads from this machine, and how many pull requests wait on it. */
export function landerLine(l) {
  const waiting = typeof l.waiting === 'number' ? `${l.waiting} pull request${l.waiting === 1 ? '' : 's'} labelled ready-to-land wait on it`
    : l.waiting?.unavailable ? `ready-to-land pull requests could not be counted (${cell(l.waiting.unavailable)})` : null;
  const lease = l.remote_lease === 'held' ? 'a lease on the remote is held, so one may be running on another machine' : null;
  const rest = [waiting, lease, l.start && `start it with \`${l.start}\``].filter(Boolean);
  const head = { running: 'running', stopped: `stopped${l.since ? ` since ${cell(l.since)}` : ''}`,
    absent: 'no lander has run here', unavailable: `unavailable (${cell(l.detail)})` }[l.state] ?? 'unavailable';
  return `lander: ${head}${rest.length ? `; ${rest.join('; ')}` : ''}`;
}

/** Project mode and the machine's diagnostic activation record; never grants routing authority. */
export function routerStatus(mode, activation, { now = Date.now() } = {}) {
  if (mode !== 'automatic') return undefined;
  const renew = `orbit router activate --policy ${POLICY_VERSION} --settings /path/to/activation.json --days <n>`;
  if (activation?.unavailable) return { state: 'unavailable', detail: activation.unavailable, renew };
  // A record written under a policy the current one supersedes never routes: renewing under the current one restores it.
  if (activation?.superseded) return { state: 'superseded', detail: `recorded under ${activation.superseded}, which ${POLICY_VERSION} supersedes; `
    + `set each verification entry's policy in the settings file to ${POLICY_VERSION} and activate again`, renew };
  if (!activation) return { state: 'none', renew };
  const remaining = Date.parse(activation.expires_at) - now;
  if (!Number.isFinite(remaining)) return { state: 'unavailable', detail: 'invalid activation expiry', renew };
  return { state: remaining <= 0 ? 'expired' : remaining <= 3 * 86400000 ? 'expiring' : 'current',
    expires_at: activation.expires_at, renew };
}

export function routerLine(r) {
  const head = ['unavailable', 'superseded'].includes(r.state) ? `${r.state} (${cell(r.detail)})`
    : r.state === 'expiring' ? 'warning: activation expires within three days' : r.state;
  return `router: ${head}${r.expires_at ? `; expires ${cell(r.expires_at)}` : ''}; renew with \`${r.renew}\``;
}

/** Concise 1-line BAU health scorecard rollup from <state>/health/scorecard.json (strictly read-only). */
export function healthLine(h, { now = Date.now() } = {}) {
  if (h?.unavailable) return `health: unavailable (${cell(h.unavailable)})`;
  const pct = h?.telemetry?.completeness_pct;
  const dup = h?.telemetry?.shared_session_duplicates ?? 0;
  const telemetry = `${pct != null ? `${pct}%` : 'n/a'}${dup > 0 ? ` (${dup} dup)` : ''}`;
  const esc = h?.drain?.human_escalations ?? 0;
  const quar = h?.drain?.quarantined_tasks ?? 0;
  const dateMs = h?.date ? Date.parse(`${h.date}T00:00:00Z`) : NaN;
  const stale = Number.isFinite(dateMs) && now - dateMs > 2 * 86_400_000;
  return `health: ${cell(h?.status ?? 'ok')} · telemetry ${telemetry} · escalations ${esc}/7d · quarantined ${quar} · as of ${cell(h?.date)}${stale ? ' (stale)' : ''}`;
}

/** Concise 1-line summary of cached 3rd-party tool drift or blocked versions (strictly read-only). */
export function toolsLine(t) {
  const parts = [];
  if (t.blockedCount > 0) parts.push(`${t.blockedCount} blocked`);
  if (t.outdatedCount > 0) parts.push(`${t.outdatedCount} outdated`);
  if (t.nonOrbitOutdatedBrew > 0) parts.push(`${t.nonOrbitOutdatedBrew} non-Orbit brew outdated`);
  return `tools: ${parts.join(' · ') || 'current'}${t.stale ? ' (stale cache)' : ''}; run \`orbit tools check\` or \`orbit update\``;
}

export function renderStatus(summary) {
  const section = (title, source, headers, row) => {
    const lines = [title];
    if (source.unavailable) lines.push(`Unavailable: ${cell(source.unavailable)}`);
    const rows = Array.isArray(source) ? source : source.tasks ?? [];
    if (rows.length) lines.push(table(headers, rows.map(row)));
    else if (!source.unavailable) lines.push('None.');
    return lines.join('\n');
  };
  return [
    section('My open PRs', summary.prs, ['PR', 'ci-ok', 'Branch', 'Title'], p => [`#${p.number}`, p.ci, p.branch, p.title]),
    section('Runs (live BATCH / unfinished programs)', summary.runs, ['Kind', 'Run', 'State'], r =>
      [r.kind, r.id ?? '-', r.unavailable ? `unavailable: ${r.unavailable}` : r.state]),
    section('Not landed', summary.stranded, ['Task', 'Status', 'Title'], t => [t.id, t.status, t.title]),
    ...(summary.lanes ? [lanesText(summary.lanes)] : []),
    ...(summary.lander ? [landerLine(summary.lander)] : []),
    ...(summary.router ? [routerLine(summary.router)] : []),
    ...(summary.versions?.unavailable ? [`versions: unavailable (${cell(summary.versions.unavailable)})`] : []),
    ...(summary.versions?.hold ? [`versions: ${clean(summary.versions.hold.text)}`] : []),
    ...(summary.health ? [healthLine(summary.health)] : []),
    ...(summary.tools ? [toolsLine(summary.tools)] : []),
  ].join('\n\n');
}
