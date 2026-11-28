// The Einstein v2 scanners (docs/EINSTEIN.md, "Scanners"; docs/plans/target-architecture.md §8): what recurred, computed from
// the records Orbit already leaves, with no model. scan() is pure over gathered records; the shell around it reads them and
// writes one file, <state>/einstein/candidates.json, whole. It mints nothing and writes no brief, pack or memory: a
// candidate is a lead for a pull request whose gate is a later task's, judged on the next window's numbers.
import { reason } from '../lib/child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { appendsAtTail } from '../lib/durable-plan-fence.mjs';
import { planIdentity, planPaths } from '../lib/durable-plan-store.mjs';
import { ciState } from '../lib/status.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';

const decisionsFile = (env = process.env) => join(env.XDG_CONFIG_HOME || join(env.HOME || homedir(), '.config'), 'orbit', 'gates', 'decisions.jsonl');
const repeatRate = (causes) => {
  if (!Array.isArray(causes) || !causes.length) return 0;
  return (causes.length - new Set(causes).size) / causes.length;
};

export const RULE = Object.freeze({ occurrences: 3, tasks: 2, days: 30 });
// The causes `## CI attempts` lines carry (tests/helpers/ci-evidence.mjs reads the same seven; a test holds them equal).
export const CAUSES = Object.freeze(['first', 'fix round', 'flaky retry', 'flaky republication', 'main integration', 'conflict', 'evidence']);
const LONGEST_FIRST = [...CAUSES].sort((a, b) => b.length - a.length);
export const ORCHESTRATOR_EVENTS = Object.freeze(['catch-up-merge', 'appended-plan-revision', 'gate-escalation', 'replan-required', 'plan-blocked', 'lander-eviction']);
const VERDICT_CHECK = 'ci-ok';
export const PULL_LIMIT = 1000;   // GitHub's search returns no more, whatever --limit asks: a list this long may be cut short
const DAY_MS = 86_400_000;
const slug = (text) => String(text).trim().toLowerCase().replace(/\s+/g, '-');
const time = (at) => (typeof at === 'string' ? Date.parse(at) : NaN);

/** { rows: [{ run, head, result, cause }], malformed: [line] } from a body's `## CI attempts`, or null when it has none. */
export function parseCiAttempts(body) {
  const lines = String(body ?? '').split('\n');
  const start = lines.findIndex((l) => /^#{2,6}\s+CI attempts\s*$/i.test(l.trim()));
  if (start < 0) return null;
  const rows = [], malformed = [];
  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    if (/^#{1,6}\s/.test(line)) break;
    if (!line.startsWith('- ')) continue;   // a section may close with prose: only a bullet claims to be a run
    const m = /^-\s+run\s+(\d+)(?:,?\s+attempt\s+\d+)?,\s+head\s+([0-9a-f]{7,40}),\s+(success|failure|cancelled),\s+(.+)$/i.exec(line); // safety-allow: regular-expression match, no child process
    // Authors annotate a cause ("conflict (merged origin/main)", "fix round: the lint"): the cause is what the entry starts with.
    const cause = m && LONGEST_FIRST.find((c) => new RegExp(`^${c}(?![\\w-])`, 'i').test(m[4]));
    if (cause) rows.push({ run: m[1], head: m[2], result: m[3].toLowerCase(), cause });
    else malformed.push(line);
  }
  return { rows, malformed };
}

/** The task a pull request says it is for: its title, else its branch; null when it names none. */
export function taskOfPull({ title, headRefName } = {}) {
  const named = /\b[A-Z]{1,3}-[A-Z0-9]{8,}\b/.exec(String(title ?? '')); // safety-allow: regular-expression match, no child process
  if (named) return named[0];
  const branch = /^[^/]+\/([a-z]{1,3}-[a-z0-9]{8,})(?:-|$)/.exec(String(headRefName ?? '')); // safety-allow: regular-expression match, no child process
  return branch ? branch[1].toUpperCase() : null;
}

/**
 * The strongest evidence a landing has: `customer`, a person other than its author approved it; `tool`, the verdict check
 * passed on it; `agent`, only its own body says so; `none`. Only tool and customer count as evidence (target-architecture §6).
 * The verdict check is read as `ciState` reads it, from its newest run: GitHub keeps a superseded run's pass on the head.
 */
export function verificationStrength(pr) {
  const human = (pr.latestReviews ?? []).some(({ state, author }) => state === 'APPROVED' && author?.login && author.login !== pr.author?.login && !author.is_bot && !/^app\/|\[bot\]$/.test(author.login));
  if (human) return 'customer';
  if (ciState(pr.statusCheckRollup ?? []) === 'success') return 'tool';
  if (parseCiAttempts(pr.body)?.rows.at(-1)?.result === 'success') return 'agent';
  return 'none';
}

/** The revisions of one plan record that only add steps at the tail: { plan_id, revision, at, task }. */
export function appendedRevisions({ revisions = [] } = {}) {
  return revisions.flatMap((plan, i) => (i > 0 && appendsAtTail(revisions[i - 1], plan)
    ? [{ plan_id: plan.plan_id, revision: plan.revision, at: plan.updated_at, task: plan.bindings?.find((b) => b.kind === 'task')?.id ?? null }]
    : []));
}

/**
 * The pattern keys of the last RULE.days, oldest evidence first. Retries of one task are one attempt family in every count:
 * `occurrences` counts families and `raw` the rows they left. `tasks` counts the tasks those families name, so a family
 * with no task (a pull request naming none, a plan bound elsewhere) counts as an occurrence and not as a task.
 */
export function recurrences(occurrences, now) {
  const to = now.getTime(), from = to - RULE.days * DAY_MS;
  const byKey = new Map();
  for (const o of occurrences) {
    const at = time(o.at);
    if (!(at >= from && at <= to)) continue;
    if (!byKey.has(o.pattern_key)) byKey.set(o.pattern_key, []);
    byKey.get(o.pattern_key).push(o);
  }
  return [...byKey.keys()].sort().map((pattern_key) => {
    const rows = byKey.get(pattern_key).sort((a, b) => time(a.at) - time(b.at) || a.family.localeCompare(b.family));
    const families = new Set(rows.map((r) => r.family)).size;
    const tasks = new Set(rows.map((r) => r.task).filter(Boolean)).size;
    const { kind, signature } = rows[0];
    return { pattern_key, kind, ...(signature ? { signature } : {}), occurrences: families, tasks, raw: rows.length,
      first_seen: rows[0].at, last_seen: rows.at(-1).at, candidate: families >= RULE.occurrences && tasks >= RULE.tasks,
      evidence: rows.map(({ family, task, at, ref }) => ({ family, task, at, ref })) };
  });
}

// What a failed CI run was, read from why the next run happened: only a fix round says the change itself needed changing.
const CI_CAUSE_MEANS = {
  'fix round': [true, 'change-needed'],
  'flaky retry': [false, 'flake'],
  'flaky republication': [false, 'flake'],
  'main integration': [false, 'behind-base'],
  conflict: [false, 'conflict'],
};
const NOT_AGENT_HOLDS = new Set(['pre-existing', 'quarantined']);
const causal = (agent) => (agent === true ? 'agent' : agent === false ? 'not-agent' : 'unknown');
function signed(verifier, cause, agent_causal, mechanism) {
  return { pattern_key: `signature:${verifier}/${slug(cause)}/${causal(agent_causal)}/${slug(mechanism)}`, kind: 'signature', signature: { verifier, cause, agent_causal, mechanism } };
}

function pullFindings(pulls, cutoff, now, malformed) {
  const found = [], rrr = [], verification = [];
  let without = 0;
  for (const pr of pulls) {
    const at = time(pr.mergedAt);
    if (!Number.isFinite(at)) { malformed.push({ source: 'pull_requests', ref: `pr#${pr.number}`, reason: 'no readable merge time' }); continue; }
    if (at < cutoff || at > now) continue;
    const task = taskOfPull(pr), family = task ?? `pr:${pr.number}`, ref = `pr#${pr.number}`;
    const add = (fields) => found.push({ family, task, at: pr.mergedAt, ref, ...fields });
    verification.push({ pr: pr.number, task, at: pr.mergedAt, verified: verificationStrength(pr) });
    const parsed = parseCiAttempts(pr.body);
    if (!parsed) { without++; continue; }
    for (const line of parsed.malformed) malformed.push({ source: 'pull_requests', ref, reason: `unreadable CI attempts line: ${line}` });
    const { rows } = parsed;
    if (!rows.length) continue;
    const causes = rows.map((r) => r.cause);
    const rate = repeatRate(causes);
    rrr.push({ pr: pr.number, task, causes, rrr: rate, repeating: causes.length >= 2 && rate >= 0.5 });
    rows.forEach(({ cause, result }, i) => {
      if (cause === 'main integration') add({ pattern_key: 'orchestrator:catch-up-merge', kind: 'orchestrator', event: 'catch-up-merge' });
      else if (cause !== 'first') add({ pattern_key: `ci-cause:${slug(cause)}`, kind: 'ci-cause' });
      if (result !== 'failure') return;
      const next = rows[i + 1]?.cause;
      const [agent, mechanism] = next ? CI_CAUSE_MEANS[next] ?? [null, slug(next)] : [null, 'none'];
      add(signed(VERDICT_CHECK, next ?? 'unresolved', agent, mechanism));
    });
  }
  return { found, rrr, verification, without };
}

function planFindings(plans) {
  return plans.flatMap(appendedRevisions).map(({ plan_id, revision, at, task }) => ({ pattern_key: 'orchestrator:appended-plan-revision', kind: 'orchestrator', event: 'appended-plan-revision',
    family: task ?? `plan:${plan_id}`, task, at, ref: `plan ${plan_id} r${revision}` }));
}

// A decision row names no task. Its inputs stand in for one: the same inputs asked again are a retry, different inputs a new case.
function gateFindings(decisions, malformed) {
  return decisions.filter((d) => d.abstained === true).flatMap((d) => {
    if (!Number.isFinite(time(d.at))) { malformed.push({ source: 'gate_decisions', ref: String(d.gate), reason: 'no readable decision time' }); return []; }
    const family = `gate-input:${d.inputs_hash}`;
    return [{ pattern_key: `orchestrator:gate-escalation:${d.gate}`, kind: 'orchestrator', event: 'gate-escalation', family, task: family, at: d.at, ref: `gate ${d.gate}` }];
  });
}

function drainFindings(drains) {
  return drains.flatMap(({ id, attempts = [], log = [] }) => {
    const ref = `drain ${id}`;
    const event = (name, e) => ({ pattern_key: `orchestrator:${name}`, kind: 'orchestrator', event: name, family: e.task, task: e.task, at: e.at, ref });
    return [
      ...log.filter((e) => e.event === 'launched' && e.replan?.length).map((e) => event('replan-required', e)),
      ...log.filter((e) => e.event === 'prelaunch' && e.reasons?.some((r) => r.code === 'plan_validate' && /: blocked\b/.test(r.detail ?? ''))).map((e) => event('plan-blocked', e)),
      ...attempts.filter((a) => a.outcome === 'ended').map((a) => ({ family: a.task, task: a.task, at: a.ended ?? a.at, ref: `${ref} run ${a.run}`, ...signed('drain', 'ended', null, `exit-${a.exit_code ?? 'unknown'}`) })),
    ];
  });
}

function landFindings(records, taskOfNumber) {
  return records.filter((r) => r.mode === 'land').flatMap((r) => {
    const ref = `batch ${r.id}`, at = r.created;
    const evictions = (r.evicted ?? []).flatMap((e) => {
      const task = taskOfNumber.get(e.number) ?? null, fields = { family: task ?? `pr:${e.number}`, task, at, ref: `${ref} pr#${e.number}` };
      return [{ ...fields, pattern_key: 'orchestrator:lander-eviction', kind: 'orchestrator', event: 'lander-eviction' },
        { ...fields, ...signed('lander', 'red-at-landing', true, e.signature ?? 'unknown') }];
    });
    if (r.state !== 'held' || !r.hold_reason) return evictions;
    return [...evictions, { family: `batch:${r.id}`, task: null, at, ref, ...signed('lander', r.hold_reason, NOT_AGENT_HOLDS.has(r.hold_reason) ? false : null, 'held') }];
  });
}

/**
 * The whole record from gathered records. Every list is optional, and `sources` carries what only the gatherer knows
 * (`missing`, `truncated`): a source that was not there reads as missing, never as zero.
 */
export function scan({ pulls = [], plans = [], decisions = [], drains = [], land = [], malformed: read = [], sources = {} } = {}, { now = new Date() } = {}) {
  const malformed = [...read];
  const to = now.getTime(), cutoff = to - RULE.days * DAY_MS;
  const fromPulls = pullFindings(pulls, cutoff, to, malformed);
  const taskOfNumber = new Map(pulls.map((p) => [p.number, taskOfPull(p)]));
  const occurrences = [...fromPulls.found, ...planFindings(plans), ...gateFindings(decisions, malformed), ...drainFindings(drains), ...landFindings(land, taskOfNumber)];
  const rows = recurrences(occurrences, now);
  const orchestrator = Object.fromEntries(ORCHESTRATOR_EVENTS.map((name) => {
    const seen = occurrences.filter((o) => o.event === name && time(o.at) >= cutoff && time(o.at) <= to);
    return [name, { occurrences: new Set(seen.map((o) => o.family)).size, raw: seen.length }];
  }));
  const counted = { pull_requests: pulls.length, plans: plans.length, gate_decisions: decisions.length, drains: drains.length, land_records: land.length };
  const coverage = {
    sources: Object.fromEntries(Object.entries(counted).map(([name, n]) => [name, { rows: n, missing: false, ...sources[name],
      ...(name === 'pull_requests' ? { without_ci_attempts: fromPulls.without } : {}) }])),
    malformed,
  };
  return { v: 1, scanned_at: now.toISOString(), rule: { ...RULE }, coverage, orchestrator, rrr: fromPulls.rrr, verification: fromPulls.verification,
    candidates: rows.filter((r) => r.candidate), recurrences: rows };
}

// ---- The shell: reading the records from where their writers leave them ------------------------------------------------

function readJsonl(file, source, malformed) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  return text.split('\n').flatMap((line, i) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; }
    catch { malformed.push({ source, ref: file, reason: `unreadable JSON on line ${i + 1}` }); return []; }
  });
}
function readJson(file, source, malformed) {
  try { return [JSON.parse(readFileSync(file, 'utf8'))]; }
  catch (e) {
    if (e.code === 'ENOENT') return [];
    malformed.push({ source, ref: file, reason: `unreadable JSON: ${e.message}` });
    return [];
  }
}
const entries = (dir) => { try { return readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

function mergedPulls(main, now, env) {
  const since = new Date(now.getTime() - RULE.days * DAY_MS).toISOString().slice(0, 10);
  const r = spawnSync('gh', ['pr', 'list', '--state', 'merged', '--search', `merged:>=${since}`, '--limit', String(PULL_LIMIT),
    '--json', 'number,title,headRefName,mergedAt,body,author,statusCheckRollup,latestReviews'], { cwd: main, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(`gh pr list failed: ${reason({ ...r, stdout: '' })}`);
  let pulls;
  try { pulls = JSON.parse(r.stdout); } catch { pulls = null; }
  if (!Array.isArray(pulls)) throw new Error('gh pr list returned no list of pull requests');
  return pulls;
}

function planRecords(main, home, malformed) {
  try {
    const { directory } = planPaths(planIdentity(main).identity, { home });
    const repository = dirname(directory), worktrees = entries(repository);
    if (!worktrees) return null;
    return worktrees.filter((w) => w.isDirectory()).flatMap((w) => readJson(join(repository, w.name, 'record.json'), 'plans', malformed));
  } catch (e) {
    malformed.push({ source: 'plans', ref: 'plan records', reason: e.message });
    return [];
  }
}

/** Every record the scanners read. A failed gh throws: a scan short of its pull requests would report a false quiet. */
export function gather({ main, state, env = process.env, now = new Date() }) {
  const malformed = [];
  const pulls = mergedPulls(main, now, env);
  const decisions = readJsonl(decisionsFile(env), 'gate_decisions', malformed);
  const drainDirs = entries(join(state, 'drain'));
  const drains = (drainDirs ?? []).filter((d) => d.isDirectory()).map((d) => {
    const read = (name) => readJsonl(join(state, 'drain', d.name, name), 'drains', malformed) ?? [];
    return { id: d.name, attempts: read('attempts.jsonl'), log: read('log.jsonl') };
  });
  const landDir = entries(join(state, 'land'));
  const land = (landDir ?? []).filter((f) => /^b-.*\.json$/.test(f.name)).flatMap((f) => readJson(join(state, 'land', f.name), 'land_records', malformed));
  const plans = planRecords(main, env.HOME || homedir(), malformed);
  return { pulls, decisions: decisions ?? [], drains, land, plans: plans ?? [], malformed, sources: {
    pull_requests: { truncated: pulls.length >= PULL_LIMIT },
    gate_decisions: { missing: decisions === null },
    drains: { missing: drainDirs === null },
    land_records: { missing: landDir === null },
    plans: { missing: plans === null },
  } };
}

/** `orbit einstein scan [--json]`: 0 wrote the candidate file, 1 could not read a required source, 64 invalid arguments. */
export function scanMain(argv, { env = process.env } = {}) {
  const json = argv.includes('--json');
  const unknown = argv.find((a) => a !== '--json');
  if (unknown) { console.error(`einstein scan: invalid argument ${unknown}`); return 64; }
  try {
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd());
    if (!main) throw new Error('not in a git repository');
    const dir = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein'), file = join(dir, 'candidates.json');
    const now = new Date();
    const record = scan(gather({ main, state: dirname(dir), env, now }), { now });
    mkdirSync(dir, { recursive: true });
    writeAtomic(file, `${JSON.stringify(record, null, 2)}\n`);
    if (json) { console.log(JSON.stringify(record, null, 2)); return 0; }
    const n = record.candidates.length, m = record.recurrences.length;
    console.log(`${n} candidate${n === 1 ? '' : 's'} from ${m} recurring pattern${m === 1 ? '' : 's'}: ${file}`);
    for (const c of record.candidates) console.log(`  ${c.pattern_key}: ${c.occurrences} occurrences in ${c.tasks} tasks, last ${c.last_seen}`);
    if (record.coverage.malformed.length) console.log(`  ${record.coverage.malformed.length} record(s) could not be read: see coverage.malformed`);
    return 0;
  } catch (e) {
    console.error(`einstein scan: ${e.message}`);
    return 1;
  }
}
