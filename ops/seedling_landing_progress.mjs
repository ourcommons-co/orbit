// Host views share one bounded GitHub read per PR. The publication journal belongs to the lander.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { acquireHeldLock, writeAtomic } from '../plugin/lib/state.mjs';

const MINUTE = 60_000;
const published = new Set(['merge-queued', 'lander-queued', 'merged', 'proposed']);
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const read = file => JSON.parse(readFileSync(file, 'utf8'));

export function ownerAlive(record) {
  const pid = record.pid || record.foregroundPid;
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function hasIdentity(r) {
  return r.version === 2 && typeof r.attempt === 'string' && r.attempt && typeof r.base === 'string' && r.base &&
    /^[\w.-]+\/[\w.-]+$/.test(r.repo) && URL.canParse(r.url) && Number.isSafeInteger(r.pr) && r.pr > 0 && sha(r.head) &&
    Array.isArray(r.files) && r.files.length > 0 && r.files.every(f => typeof f?.path === 'string' && (sha(f.blob) || f.blob === null));
}

// Read base blobs with PR identity in the same request. A matching head alone does not prove
// that conflict resolution preserved the task contents. A null object represents a deleted path.
function fetchEvidence(r) {
  const variables = r.files.map((_, i) => '$path' + i + ': String!');
  const objects = r.files.map((_, i) => 'file' + i + ': object(expression: $path' + i + ') { oid }');
  const query = `query($owner: String!, $name: String!, $pr: Int!, ${variables.join(', ')}) {
    repository(owner: $owner, name: $name) { nameWithOwner
      pullRequest(number: $pr) { url number state baseRefName headRefOid mergedAt mergeCommit { oid }
        autoMergeRequest { enabledAt } mergeQueueEntry { id }
        statusCheckRollup { state }
        labels(first: 100) { nodes { name } pageInfo { hasNextPage } }
      }
      ${objects.join('\n')}
    }
  }`;
  const [owner, name] = r.repo.split('/');
  const paths = r.files.flatMap((f, i) => ['-f', `path${i}=refs/heads/${r.base}:${f.path}`]);
  const result = spawnSync('gh', ['api', 'graphql', '--hostname', new URL(r.url).hostname, '-f', `query=${query}`, '-f', `owner=${owner}`, '-f', `name=${name}`,
    '-F', `pr=${r.pr}`, ...paths], { cwd: r.main, encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) return null;
  const response = JSON.parse(result.stdout);
  const repo = response.data?.repository;
  if (response.errors?.length || !repo?.pullRequest) return null;
  return { repo: repo.nameWithOwner, ...repo.pullRequest,
    files: Object.fromEntries(r.files.flatMap((f, i) => Object.hasOwn(repo, 'file' + i) ? [[f.path, repo['file' + i]?.oid ?? null]] : [])) };
}

/** Pure projection of one attempt and one observation. Every terminal state has an explicit reason. */
export function landingProgress(r, observation = null, alive = true) {
  const pr = r.pr ? ` · PR #${r.pr}` : '';
  const tasks = Array.isArray(r.taskIds) && r.taskIds.length ? ` · ${r.taskIds.join(', ')}` : '';
  const row = (state, label, terminal = false) => ({ state, terminal, text: label + pr + tasks });
  const retained = reason => row('notlanded', `${reason}. Inspect Ops → NOT LANDED and ${r.log}`, true);
  if (r.state === 'unchanged') return row('exited', 'Unchanged · nothing to land', true);
  if (r.state === 'declined') return retained('Consent declined · work retained');
  if (r.state === 'failed') return retained(`Failed during ${r.step} · ${r.error}`);
  if (r.state === 'landing') {
    if (!alive) return retained(`Landing interrupted during ${r.step} · work retained`);
    if (r.step === 'consent') return row('waiting', 'Awaiting consent');
    return row('notlanded', r.pid ? `Handoff accepted · landing · ${r.step}` : `Preparing handoff · ${r.step}`);
  }
  if (!published.has(r.state) || !hasIdentity(r)) return retained('Merge evidence unavailable for this attempt');
  const waiting = r.state === 'proposed' ? 'Awaiting review · no merge requested'
    : r.state === 'merged' ? 'Merge requested · verifying backlog' : 'Merge queued';
  if (!observation || observation.attempt !== r.attempt) return row('notlanded', waiting);
  const e = observation.evidence;
  if (!e) return row('notlanded', `${waiting} · GitHub status unknown, retrying`);
  if (!e.url || !e.repo || !e.number || !e.baseRefName || !e.headRefOid) return row('notlanded', 'GitHub evidence incomplete, retrying');
  if (e.url !== r.url || e.repo !== r.repo || e.number !== r.pr || e.baseRefName !== r.base || e.headRefOid !== r.head) {
    return retained('Repository, base, PR or task revision differs from the handoff');
  }
  if (e.state === 'MERGED') {
    if (!Number.isFinite(Date.parse(e.mergedAt)) || !sha(e.mergeCommit?.oid)) return row('notlanded', 'Merge evidence incomplete, retrying');
    if (!r.files.every(f => e.files?.[f.path] === f.blob)) return retained('Merged PR · expected task revision unverified on the base');
    const result = r.taskIds?.length && r.files.every(f => f.blob !== null) ? 'officially in the backlog' : 'backlog changes verified';
    return row('done', `Verified merged into ${r.repo}/${r.base} · ${result} at ${r.head.slice(0, 12)}`, true);
  }
  if (e.state === 'CLOSED') return retained('PR closed unmerged');
  if (e.state !== 'OPEN') return row('notlanded', 'GitHub status unknown, retrying');
  if (['FAILURE', 'ERROR'].includes(e.statusCheckRollup?.state)) return retained('Checks failed');
  if (r.state === 'lander-queued' && e.labels?.pageInfo?.hasNextPage === false &&
      !e.labels.nodes.some(label => label.name === 'ready-to-land')) return retained('Removed from the lander queue');
  if (r.state === 'merge-queued' && e.autoMergeRequest === null && e.mergeQueueEntry === null) return retained('Removed from the merge queue');
  return row('notlanded', waiting);
}

/** Cache the reservation before contacting GitHub, including unsuccessful reads or a killed viewer. */
export function observeLanding(r, { now = Date.now(), fetch = fetchEvidence,
  cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'orbit', 'seedling-pr') } = {}) {
  if (!published.has(r.state) || !hasIdentity(r)) return null;
  const key = createHash('sha256').update(new URL(r.url).hostname + '/' + r.repo.toLowerCase() + '#' + r.pr).digest('hex');
  const file = join(cache, key + '.json');
  const current = () => {
    let o;
    try { o = read(file); } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
    if (o && (now < o.at + MINUTE || landingProgress(r, o).state === 'done')) return o;
    return null;
  };
  let release;
  try {
    let o = current();
    if (o) return o;
    release = acquireHeldLock(file + '.lock', { waitMs: 0 });
    o = current();
    if (o) return o;
    o = { at: now, attempt: r.attempt, evidence: null };
    writeAtomic(file, JSON.stringify(o));
    o.evidence = fetch(r);
    writeAtomic(file, JSON.stringify(o));
    return o;
  } catch { return { at: now, attempt: r.attempt, evidence: null }; }
  finally { release?.(); }
}

export async function followLanding(file, { write = s => process.stdout.write(s), sleep = delay, observe = observeLanding } = {}) {
  let previous;
  for (;;) {
    const record = read(file);
    const observation = observe(record);
    if (observation && read(file).attempt !== record.attempt) continue;
    const view = landingProgress(record, observation, record.state !== 'landing' || ownerAlive(record));
    if (view.text !== previous) write(view.text + '\n');
    if (view.terminal) return;
    previous = view.text;
    // Re-read local progress and notice a superseding attempt even while GitHub is rate-limited.
    await sleep(2000);
  }
}
