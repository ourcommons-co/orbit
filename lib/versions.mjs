// Orbit's versions: YYYY.MM.DD-N names CI gives a green main commit, and whether one is eligible to move a machine to
// (docs/OPS-MENU.md, "Orbit's versions"). Pure: ops/version.mjs reads the facts from git and hands them in here.
// Eligibility is a statement about three recorded signals. It observes nothing about how the code behaves.

const VERSION = /^(\d{4})\.(\d{2})\.(\d{2})-([1-9]\d*)$/;
/** { date, n } for a version name, or null for anything else, including a date no calendar has. */
export function parseVersion(name) {
  const match = typeof name === 'string' ? name.match(VERSION) : null;
  if (!match) return null;
  const [, year, month, day, n] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return null;
  return { date: `${year}.${month}.${day}`, n: Number(n) };
}

/** Negative, zero or positive as version a is older than, the same as or newer than version b. */
export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  return x.date === y.date ? x.n - y.n : (x.date < y.date ? -1 : 1);
}

/** The newest version among these names, ignoring every other name; null when there is none. */
export function newestVersion(names) {
  return names.filter(parseVersion).sort(compareVersions).at(-1) ?? null;
}

/** Why no version is eligible, from the rejected versions, newest first. */
export function whyNoVersion(rejected) {
  if (!rejected.length) return 'origin has no version yet';
  const [{ version, reasons }, ...older] = rejected;
  return `the newest, ${version}, is not eligible: ${reasons.join('; ')}${older.length ? ` (nor are ${older.length} older)` : ''}`;
}

/** The name the next version takes at this time: the UTC date, and one more than that date's highest counter. */
export function nextVersion(now, names) {
  const date = new Date(now).toISOString().slice(0, 10).replaceAll('-', '.');
  const today = names.map(parseVersion).filter(v => v?.date === date).map(v => v.n);
  return `${date}-${Math.max(0, ...today) + 1}`;
}

/** The three sharded full macOS job names in .github/workflows/test.yml. */
export const MACOS_FULL_SHARDS = Object.freeze([
  'test-macos-full (1)',
  'test-macos-full (2)',
  'test-macos-full (3)',
]);
const MACOS_FULL_SHARD_RE = /^test-macos-full \(.+\)$/;

/** Whether a full run's macOS suite jobs were intentionally skipped (legacy single job or all 3 sharded jobs). */
export function isMacosFullSkipped(jobs) {
  if (!Array.isArray(jobs)) return false;
  const legacy = jobs.filter(j => j?.name === 'test-macos-full');
  const sharded = jobs.filter(j => MACOS_FULL_SHARD_RE.test(j?.name ?? ''));
  if (legacy.length > 0 && sharded.length > 0) return false;
  if (legacy.length === 1) return legacy[0].conclusion === 'skipped';
  if (sharded.length === MACOS_FULL_SHARDS.length) {
    return MACOS_FULL_SHARDS.every(name => {
      const matched = sharded.filter(j => j.name === name);
      return matched.length === 1 && matched[0].conclusion === 'skipped';
    });
  }
  return false;
}

/**
 * Whether a commit's runs of the test workflow prove it green with the full macOS suite, from their jobs as GitHub's API
 * lists them: the scheduled or requested run passed ci-ok with all three test-macos-full shards (or the legacy single
 * test-macos-full job), and the commit's own push run passed ci-ok, which holds Linux. A push run's Darwin subset is no
 * proof either: a defect outside its list must not reach a machine.
 */
export function checksFromJobs(jobs, pushJobs, pushStatus) {
  if (!Array.isArray(jobs) || !Array.isArray(pushJobs)) return { green: false, reason: 'unreadable job list' };
  const conclusion = (list, name) => {
    const named = list.filter(job => job?.name === name);
    return named.length === 1 ? named[0].conclusion : null;
  };
  if (conclusion(jobs, 'ci-ok') !== 'success') return { green: false, reason: `ci-ok is ${conclusion(jobs, 'ci-ok') ?? 'unreadable'}` };
  const sharded = jobs.filter(job => MACOS_FULL_SHARD_RE.test(job?.name ?? ''));
  const legacy = jobs.filter(job => job?.name === 'test-macos-full');
  if (sharded.length > 0 && legacy.length > 0) return { green: false, reason: 'ambiguous full macOS suite job list' };
  if (sharded.length > 0) {
    const unknown = sharded.some(job => !MACOS_FULL_SHARDS.includes(job.name));
    const allGreen = !unknown && MACOS_FULL_SHARDS.every(name => conclusion(jobs, name) === 'success');
    if (!allGreen) return { green: false, reason: 'the full macOS suite did not run all 3 shards successfully on this commit' };
  } else if (conclusion(jobs, 'test-macos-full') !== 'success') {
    return { green: false, reason: 'the full macOS suite did not run on this commit' };
  }
  if ((pushStatus && pushStatus !== 'completed') || pushJobs.some(j => j?.name === 'ci-ok' && j.status && j.status !== 'completed'))
    return { green: false, reason: 'its push run has not finished' };
  if (conclusion(pushJobs, 'ci-ok') !== 'success') return { green: false, reason: `its push run's ci-ok is ${conclusion(pushJobs, 'ci-ok') ?? 'unreadable'}` };
  return { green: true, macos: 'full' };
}

/** A failed gate alone is not a test verdict. Only timed-out/cancelled test jobs permit one recovery attempt. */
export function pushRunState(run, jobs) {
  const waiting = run.status !== 'completed';
  const bad = jobs.filter(j => !['success', 'skipped'].includes(j.conclusion) && j.name !== 'ci-ok');
  const gates = jobs.filter(j => j.name === 'ci-ok');
  const timeout = !waiting && gates.length === 1 && gates[0].conclusion === 'failure' && bad.length > 0
    && bad.every(j => /^test(?:$|[ (\-])/.test(j.name) && ['cancelled', 'timed_out'].includes(j.conclusion));
  return { waiting, timeout, failedJobs: bad.map(j => j.name) };
}

/** The commits these commit messages say they revert, as git revert and GitHub's revert button write it. */
export function revertedCommits(messages) {
  return [...new Set(messages.flatMap(message => [...message.matchAll(/This reverts commit ([0-9a-f]{7,40})\b/g)].map(found => found[1])))];
}

/**
 * Whether a version is eligible, with every reason it is not. The record's facts come from ops/version.mjs:
 * { version, checks: 'green'|'red', revoked: boolean, reverted: boolean }. Any fact outside those shapes, null
 * included, is unreadable, and an unreadable fact means not eligible. A version is eligible the moment CI tags it.
 */
export function eligibility(record) {
  const reasons = [];
  const unreadable = fact => reasons.push(`unreadable: ${fact}`);
  const flag = (fact, value) => { if (value === true) reasons.push(fact); else if (value !== false) unreadable(fact); };
  if (!parseVersion(record?.version)) unreadable('version name');
  if (record?.checks === 'red') reasons.push('checks were not green');
  else if (record?.checks !== 'green') unreadable('checks');
  flag('revoked', record?.revoked);
  flag('reverted', record?.reverted);
  return { eligible: reasons.length === 0, reasons };
}

/**
 * The slots of a daily schedule, as minutes past UTC midnight, from cron lines of the `M H * * *`, `M * * * *`, or
 * `M *\/K * * *` (K dividing 24) shape test.yml uses; null when any line has another shape, since the watch cannot tell
 * when such a slot falls.
 */
export function dailySlots(crons) {
  if (!Array.isArray(crons) || !crons.length) return null;
  const slots = new Set();
  for (const cron of crons) {
    const match = typeof cron === 'string' ? cron.trim().match(/^(\d{1,2}) (\*|\*\/\d{1,2}|\d{1,2}) \* \* \*$/) : null;
    if (!match) return null;
    const min = Number(match[1]);
    if (min > 59) return null;
    const hourSpec = match[2];
    if (hourSpec === '*') {
      for (let h = 0; h < 24; h++) slots.add(h * 60 + min);
    } else if (hourSpec.startsWith('*/')) {
      const step = Number(hourSpec.slice(2));
      if (!Number.isInteger(step) || step < 1 || step > 23 || 24 % step !== 0) return null;
      for (let h = 0; h < 24; h += step) slots.add(h * 60 + min);
    } else {
      const hour = Number(hourSpec);
      if (hour > 23) return null;
      slots.add(hour * 60 + min);
    }
  }
  return [...slots].sort((a, b) => a - b);
}

/** The newest slot at or before now, in milliseconds. */
export function lastSlot(now, slots) {
  const midnight = Math.floor(now / 86_400_000) * 86_400_000;
  const today = slots.map(m => midnight + m * 60_000).filter(at => at <= now);
  return today.length ? today.at(-1) : midnight - 86_400_000 + slots.at(-1) * 60_000;
}

/** How long past its slot the watch lets GitHub start the scheduled run before it requests one. */
export const FULL_RUN_GRACE_MS = 20 * 60_000;

/**
 * Whether the watch (ops/full_run_watch.mjs) requests a full run now, and why. runs: the test workflow's schedule and
 * workflow_dispatch runs on main as GitHub lists them ({ id, event, status, conclusion, head_sha, created_at }); tip is
 * main's head and tagged the commit of the newest version (null when there is none). A slot is served by any full run
 * created after it, green or red, so the watch requests at most one run per slot; a run still going, or one green on the
 * tip, is never duplicated. Unreadable facts request nothing.
 */
export function fullRunNeed({ now, slots, graceMs = FULL_RUN_GRACE_MS, tip, tagged, runs }) {
  const no = reason => ({ dispatch: false, reason });
  if (!slots?.length) return no('the test workflow has no daily schedule to watch');
  const slot = lastSlot(now, slots), at = new Date(slot).toISOString();
  if (now < slot + graceMs) return { ...no(`the ${at} slot is under ${graceMs / 60_000} minutes old`), slot: at };
  if (!/^[0-9a-f]{40}$/.test(tip ?? '')) return no('main\'s head is unreadable');
  if (tip === tagged) return { ...no(`main ${tip.slice(0, 7)} already has a version`), slot: at };
  if (!Array.isArray(runs)) return no('the test workflow\'s runs are unreadable');
  const going = runs.find(r => r.status !== 'completed');
  if (going) return { ...no(`full run ${going.id} is ${going.status}`), slot: at };
  const green = runs.find(r => r.head_sha === tip && r.conclusion === 'success');
  if (green) return { ...no(`full run ${green.id} is green on main ${tip.slice(0, 7)}`), slot: at };
  const served = runs.find(r => Date.parse(r.created_at) >= slot);
  if (served) return { ...no(`full run ${served.id} (${served.event}) already served the ${at} slot and ended ${served.conclusion}`), slot: at };
  const late = Math.floor((now - slot) / 60_000);
  return { dispatch: true, slot: at, reason: `no full run started in the ${late} minutes since the ${at} slot, and main ${tip.slice(0, 7)} has no version` };
}

/**
 * The failing tests a test job's log names, from the TAP reporter's `not ok` lines and their `location:`, as
 * { name, file, line }, each once. A log line may carry gh's `<job>\t<step>\t` prefix and a timestamp; a runner's
 * checkout path is cut, so a file reads as it does in the repository. Pure.
 */
export function failingTests(log) {
  const found = new Map();
  let pending = null;
  for (const raw of String(log ?? '').split('\n')) {
    const text = raw.split('\t').pop().replace(/^\S*\d{2}Z\s/, '');
    const failed = text.match(/^\s*not ok \d+ - (.*?)(?:\s+#\s.*)?$/);
    if (failed) { pending = failed[1]; continue; }
    const at = pending !== null && text.match(/^\s*location: '([^']+):(\d+):\d+'/);
    if (!at) continue;
    const file = at[1].replace(/^file:\/\//, '').replace(/^.*\/_?work\/[^/]+\/[^/]+\//, '');
    if (!file.startsWith('/') && !file.split('/').includes('..')) found.set(`${file}:${at[2]}`, { name: pending, file, line: Number(at[2]) });
    pending = null;
  }
  return [...found.values()];
}

/**
 * Why a failed full run left main without a version: which tests failed in which run, and which of them the runs show
 * as flaky. A test is flaky when another full run passed on the same commit, or when an earlier green full run passed
 * it and its file is unchanged since (unchanged(file) true; false or null claims nothing). Pure.
 */
export function holdReport({ run, failing, failedJobs = [], sameCommitGreen = null, priorGreen = null, unchanged = () => null, push = null }) {
  const short = sha => String(sha ?? '').slice(0, 7);
  if (push) {
    const why = push.waiting ? 'has not finished; the version waits for its ci-ok'
      : push.timeout ? `timed out in ${push.failedJobs.join(', ')}`
        : `ended ${run.conclusion ?? 'unreadable'} (failed: ${push.failedJobs.join(', ') || 'ci-ok unreadable'})`;
    return { run: run.id, commit: run.head_sha, url: run.html_url ?? null, flaky: false, tests: [],
      text: `no version since push run ${run.id} on ${short(run.head_sha)} ${why}` };
  }
  const tests = (failing ?? []).map(t => {
    const evidence = sameCommitGreen ? `run ${sameCommitGreen.id} passed on the same commit`
      : priorGreen && unchanged(t.file) === true ? `passed in run ${priorGreen.id} on ${short(priorGreen.head_sha)}, file unchanged since` : null;
    return { ...t, flaky: Boolean(evidence), ...(evidence ? { evidence } : {}) };
  });
  const named = tests.map(t => `${t.file}:${t.line} "${t.name}"${t.flaky ? ` (flaky: ${t.evidence})` : ''}`);
  const flaky = tests.length > 0 && tests.every(t => t.flaky);
  const what = named.length ? named.join('; ')
    : `no failing test could be read from its log${failedJobs.length ? ` (failed: ${failedJobs.join(', ')})` : ''}`;
  return { run: run.id, commit: run.head_sha, url: run.html_url ?? null, flaky, tests,
    text: `no version since full run ${run.id} on ${short(run.head_sha)} ended ${run.conclusion ?? 'red'}${flaky ? ', on a flake' : ''}: ${what}` };
}
