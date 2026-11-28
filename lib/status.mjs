// Pure projections of GitHub, chain status, stranded scan and Morse journal responses.
import { POLICY_VERSION } from './router/profiles.mjs';
import { capability, PROBED } from './morse/capabilities.mjs';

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
  if (!activation) return { state: 'none', renew };
  const remaining = Date.parse(activation.expires_at) - now;
  if (!Number.isFinite(remaining)) return { state: 'unavailable', detail: 'invalid activation expiry', renew };
  return { state: remaining <= 0 ? 'expired' : remaining <= 3 * 86400000 ? 'expiring' : 'current',
    expires_at: activation.expires_at, renew };
}

export function routerLine(r) {
  const head = r.state === 'unavailable' ? `unavailable (${cell(r.detail)})`
    : r.state === 'expiring' ? 'warning: activation expires within three days' : r.state;
  return `router: ${head}${r.expires_at ? `; expires ${cell(r.expires_at)}` : ''}; renew with \`${r.renew}\``;
}

/**
 * The documented capabilities each Morse stage stops using when the installed client has no probe for them: answering
 * from the answer stage on (coordinate launches only add to it), and pausing a session for a transfer.
 */
export const STAGE_NEEDS = Object.freeze({ observe: [], answer: ['answer'], coordinate: ['answer'], transfer: ['answer', 'pause'] });

/** The harness launch modes a probe drives that this project uses: Codex's app-server only with `morse.codex: app-server`. */
const probedModes = (harness, codex) => (harness === 'codex' && codex !== 'app-server' ? [] : PROBED[harness]?.modes ?? []);

/** The harnesses whose installed version decides what the project's stage has unprobed. */
export const morseHarnesses = (codex = 'exec') => Object.keys(PROBED).filter(h => probedModes(h, codex).length);

/**
 * What `stage` needs that the installed clients have no probe for: [{ harness, mode, capability, version, probe }].
 * `versions` maps a harness to its installed client's version; a harness whose version is null is not installed and
 * needs nothing.
 */
export function unprobedFor(stage, { versions = {}, probes = [], codex = 'exec' } = {}) {
  return Object.entries(versions).filter(([, version]) => version).flatMap(([harness, version]) => probedModes(harness, codex)
    .flatMap(mode => (STAGE_NEEDS[stage] ?? []).map(name => ({ mode, row: capability(harness, mode, name, { version, probes }) }))
      .filter(({ row }) => row.status === 'unprobed')
      .map(({ mode, row }) => ({ harness, mode, capability: row.capability, version, probe: row.probe }))));
}

/**
 * Morse's state for one project, from its journal: the host (live or not), the stage it runs or would run at, the grant
 * and its expiry, the questions waiting, and what the stage needs unprobed. `live` is hostLive's verdict, `grantProblem`
 * the grant's (lib/morse/grant.mjs). An unreadable journal is `unavailable`, never a stopped host.
 */
export function morseStatus({ state = null, error = null, live = false, processAlive = false, stage = 'observe', grantProblem = null, versions = {}, probes = [], codex = 'exec' }) {
  if (error) return { unavailable: error };
  const h = state?.host ?? {};
  const running = live ? h.stage ?? stage : stage;
  const questions = Object.values(state?.questions ?? {}).filter(q => ['open', 'proposed', 'escalated'].includes(q.state));
  const g = state?.grant ?? null;
  return {
    host: { live, processAlive, state: h.state ?? 'stopped', generation: h.generation ?? 0, pid: h.pid ?? null, started: h.started ?? null,
      ...(h.exitCode === 'version' ? { reason: h.reason } : {}) },
    stage: running,
    grant: g ? { id: g.id, revision: g.revision, objective: g.objective, expires_at: g.valid_until ?? null, problem: grantProblem } : null,
    waiting: { total: questions.length, operator: questions.filter(q => q.state === 'escalated' || q.question?.authority === 'operator').length },
    unprobed: unprobedFor(running, { versions, probes, codex }),
  };
}

export function morseLine(m) {
  if (m.unavailable) return `morse: unavailable (${clean(m.unavailable)})`;
  const host = m.host.live ? `host running (generation ${m.host.generation}, pid ${m.host.pid})`
    : m.host.state === 'running' && m.host.processAlive === null
      ? `host state unknown (generation ${m.host.generation}, pid ${m.host.pid}): its process could not be checked`
    : m.host.state === 'running' ? 'host not running (it ended without recording its stop); start it with `orbit morse start`'
      : m.host.reason ? `host stopped (${clean(m.host.reason)})` : 'host not running; start it with `orbit morse start`';
  const grant = !m.grant ? 'no grant' : m.grant.problem ? `grant: ${clean(m.grant.problem)}`
    : `grant revision ${m.grant.revision}, ${m.grant.expires_at ? `expires ${cell(m.grant.expires_at)}` : 'no expiry'}`;
  const waiting = `${m.waiting.total} question${m.waiting.total === 1 ? '' : 's'} waiting${m.waiting.operator ? ` (${m.waiting.operator} for the operator)` : ''}`;
  const unprobed = m.unprobed.map(u => `${u.capability} unprobed for ${u.harness} ${u.mode} ${cell(u.version)}: run \`${u.probe ?? 'orbit morse qualify'}\``);
  return `morse: ${[host, `stage ${m.stage}`, grant, waiting, ...unprobed].join('; ')}`;
}

/**
 * Qualifications recorded for a client version that is no longer the installed one: [{ harness, mode, capability,
 * recorded, installed, probe }]. A capability probed for the installed version, or now qualified on every version, has
 * not lapsed; a harness that is not installed (version null) is left alone.
 */
export function lapsedQualifications(probes, versions) {
  const groups = new Map();
  for (const p of probes) {
    const key = `${p.harness}\0${p.mode}\0${p.capability}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()].flatMap(rows => {
    const { harness, mode, capability: name } = rows[0], installed = versions[harness];
    if (!installed) return [];
    const row = capability(harness, mode, name, { version: installed, probes });
    return row.status === 'unprobed' ? [{ harness, mode, capability: name, recorded: [...new Set(rows.map(r => r.version))], installed, probe: row.probe }] : [];
  });
}

/**
 * What `orbit update` ends with for Morse: in check mode name every running host process; after a move name those
 * started before the update (they still run the old code), and any running journal host whose process is unknown.
 * Then name each lapsed qualification. `projects` is
 * [{ project, morse }] for the projects with Morse enabled; `began` is when the update started.
 */
export function morseUpdateSteps({ projects, moved, check, began, lapsed }) {
  if (!projects.length) return [];
  const steps = projects.flatMap(({ project, morse }) => {
    if (morse.unavailable) return [{ status: 'warn', step: 'morse', detail: `${project}: Morse's state is unavailable (${clean(morse.unavailable)})` }];
    const h = morse.host;
    if (h.state === 'running' && h.processAlive === null) {
      return check || moved
        ? [{ status: 'warn', step: 'morse', detail: `${project}: the Morse host (generation ${h.generation}, pid ${h.pid}) process could not be checked: restart it after the update if it is running (\`orbit morse stop\`, then \`orbit morse start\`)` }]
        : [];
    }
    if (!h.processAlive) return [];
    if (check) return [{ status: 'warn', step: 'morse', detail: `${project}: would update under the Morse host (generation ${h.generation}, pid ${h.pid}): restart it after the update (orbit morse stop, then orbit morse start)` }];
    return moved && Date.parse(h.started) < began
      ? [{ status: 'warn', step: 'morse', detail: `${project}: the Morse host (generation ${h.generation}, pid ${h.pid}) started before this update and runs the old code: restart it (\`orbit morse stop\`, then \`orbit morse start\`)` }]
      : [];
  });
  for (const l of lapsed) {
    steps.push({ status: 'warn', step: 'morse', detail: `${l.harness} ${l.mode} ${l.capability} was qualified for ${l.recorded.join(', ')}, not the installed ${l.installed}: Morse stops relying on it until \`${l.probe ?? 'orbit morse qualify'}\` qualifies it again` });
  }
  return steps;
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
    ...(summary.lander ? [landerLine(summary.lander)] : []),
    ...(summary.router ? [routerLine(summary.router)] : []),
    ...(summary.morse ? [morseLine(summary.morse)] : []),
    ...(summary.versions?.unavailable ? [`versions: unavailable (${cell(summary.versions.unavailable)})`] : []),
    ...(summary.versions?.hold ? [`versions: ${clean(summary.versions.hold.text)}`] : []),
  ].join('\n\n');
}
