#!/usr/bin/env node
// Rebuild the Morse impact replay's pairs: one (change, live agent) for each change that reached main while another
// agent worked, from git and one machine's headless run records, each side as it was known at that moment
// (docs/superpowers/plans/2026-11-24-morse-alignment-checks.md, Task 3). Reads only; writes the file --out names.
// Usage: node experiments/jev/impact/pairs.mjs --dispatch <dir> --plans <dir> --out <file.json>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { parseTask } from '../../../lib/backlog-source.mjs';
import { globsOverlap } from '../../../ops/plan_compile.mjs';
import { changeText, firstParagraph, workText } from './request.mjs';

const TASK_ID = /(?:^|[-/])([a-z]{1,3}-[0-9a-z]{12})(?:-|$)/i;
const BOOKKEEPING = /^(?:backlog|changelog\.d)\//;
/** Files many changes share without depending on each other: prose and fixtures. */
export const DOCS = /^(?:docs\/|tests\/fixtures\/|CHANGELOG|README)/;
/** The task fields whose change on main is a plan change for an agent already working on it. */
const PLAN_FIELDS = ['acceptance_criteria', 'writes', 'depends_on'];
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const jsonOf = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const lines = (text) => text.split('\n').filter(Boolean);
const taskPath = (id) => `backlog/${id.toLowerCase()}.md`;

/** Headless runs that ended, reduced to ids and times, with the drain notices each was sent. */
export function readRuns(dispatchDir) {
  return readdirSync(dispatchDir).sort().flatMap((name) => {
    const dir = join(dispatchDir, name), run = jsonOf(join(dir, 'run.json')), exit = jsonOf(join(dir, 'exit.json'));
    const start = Date.parse(run?.started), end = Date.parse(exit?.ended);
    if (!run?.task || !Number.isFinite(start) || !Number.isFinite(end)) return [];
    const inbox = existsSync(join(dir, 'inbox.jsonl')) ? lines(readFileSync(join(dir, 'inbox.jsonl'), 'utf8')) : [];
    const notices = inbox.flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } })
      .filter((m) => String(m.messageId).startsWith('main-'))
      .map((m) => ({ at: Date.parse(m.ts), text: (m.parts ?? []).filter((p) => p.kind === 'text').map((p) => p.text).join(' ') }));
    return [{ id: run.id, task: run.task, provider: run.provider ?? 'claude', start, end, notices }];
  });
}

/** The commits a merge brought in: [{ sha, at, files }], bookkeeping files left out. */
export function commitsOf(git, merge) {
  return git('log', '--no-merges', '--format=%x01%H %ct', '--name-only', `${merge}^1..${merge}^2`).split('\x01').filter(Boolean).map((block) => {
    const [head, ...files] = lines(block), [sha, ct] = head.split(' ');
    return { sha, at: Number(ct) * 1000, files: files.filter((f) => !BOOKKEEPING.test(f)) };
  });
}

/** Merges on `ref` since `since`: [{ sha, at, branch, subject, task, files, commits }]. */
export function landings(git, { since = '2026-10-01', ref = 'origin/main' } = {}) {
  return lines(git('log', ref, '--first-parent', '--merges', `--since=${since}`, '--format=%H%x09%ct%x09%s')).map((row) => {
    const [sha, ct, subject] = row.split('\t'), branch = subject.match(/from [^\s/]+\/(\S+)/)?.[1] ?? '';
    const commits = commitsOf(git, sha);
    return { kind: 'landed', sha, at: Number(ct) * 1000, branch, subject, task: branch.match(TASK_ID)?.[1].toUpperCase() ?? null, commits,
      files: lines(git('diff', '--name-only', `${sha}^1`, sha)).filter((f) => !BOOKKEEPING.test(f)) };
  }).reverse();
}

/** Every headless run, and every task branch with no run and at least two commits, as someone who could have been told. */
export function receivers(runs, events) {
  const own = (task, from) => events.find((e) => e.task === task && e.at > from) ?? null;
  const ran = new Set(runs.map((r) => r.task));
  return [
    ...runs.map((r) => {
      const landed = own(r.task, r.start);
      return { ...r, source: 'run', own: landed, end: landed ? Math.min(r.end, landed.at) : r.end, outcome: landed ? 'landed' : 'ended' };
    }),
    ...events.filter((e) => e.task && !ran.has(e.task) && e.commits.length >= 2).map((e) => ({ id: `branch:${e.task}@${e.sha.slice(0, 12)}`, task: e.task,
      provider: 'unknown', source: 'branch', start: Math.min(...e.commits.map((c) => c.at)), end: e.at, own: e, outcome: 'landed', notices: [] })),
  ];
}

// Until November a task's own landing moved it to backlog/archive/.
export const taskAt = (git, rev, id) => {
  for (const path of [taskPath(id), taskPath(id).replace('backlog/', 'backlog/archive/')]) {
    try { const { fm, body } = parseTask(git('show', `${rev}:${path}`)); if (fm) return { fm, body }; } catch { /* not there at that revision */ }
  }
  return null;
};
export const writesOf = (fm) => (Array.isArray(fm?.spec?.effects?.writes) ? fm.spec.effects.writes.map(String).filter((f) => !BOOKKEEPING.test(f)) : []);
/** The fields another agent's plan rests on; a criterion's `done` mark is progress, not plan. */
const planOf = (fm) => ({ acceptance_criteria: (fm?.acceptance_criteria ?? []).map((c) => [c.id, c.text]), writes: fm?.spec?.effects?.writes ?? [], depends_on: fm?.depends_on ?? [] });

/** What the receiver declared or had committed when the event happened. Uncommitted edits cannot be known now. */
export function pathsAt(git, receiver, event) {
  const task = taskAt(git, `${event.sha}^1`, receiver.task);
  return [...new Set([...writesOf(task?.fm), ...(receiver.own?.commits ?? []).filter((c) => c.at <= event.at).flatMap((c) => c.files)])];
}

/** Edits another branch landed to a live receiver's own task: its criteria, writes or dependencies. */
function planEvents(git, ref, receiver) {
  const rows = lines(git('log', ref, '--first-parent', '--merges', `--since=${new Date(receiver.start - 1000).toISOString()}`, '--format=%H%x09%ct%x09%s', '--', taskPath(receiver.task)));
  return rows.map((row) => row.split('\t')).map(([sha, ct, subject]) => ({ sha, at: Number(ct) * 1000, subject, branch: subject.match(/from [^\s/]+\/(\S+)/)?.[1] ?? '' }))
    .filter((e) => e.at > receiver.start && e.at < receiver.end)
    .flatMap((e) => {
      const before = taskAt(git, `${e.sha}^1`, receiver.task), after = taskAt(git, e.sha, receiver.task);
      if (!before || !after) return [];
      const a = planOf(before.fm), b = planOf(after.fm), changed = PLAN_FIELDS.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      return changed.length ? [{ ...e, kind: 'plan', task: e.branch.match(TASK_ID)?.[1].toUpperCase() ?? null, files: [taskPath(receiver.task)], commits: commitsOf(git, e.sha), changed }] : [];
    });
}

/** Every (receiver, event) pair, with its stratum, the file rule's answer at the event and whether the agent was told. */
export function pairsOf(all, events, { git, ref = 'origin/main' }) {
  return all.flatMap((receiver) => {
    // A branch stacked on the receiver's carries the receiver's own commits: its landing is the receiver's work, not news.
    const mine = new Set(receiver.own ? lines(git('rev-list', '--first-parent', '-n', '200', `${receiver.own.sha}^2`)) : []);
    const others = [...events.filter((e) => e.files.length), ...planEvents(git, ref, receiver)]
      .filter((e) => e.at > receiver.start && e.at < receiver.end && e.sha !== receiver.own?.sha && e.task !== receiver.task && !e.commits.some((c) => mine.has(c.sha)));
    const touched = new Set(receiver.own ? [...receiver.own.files, ...receiver.own.commits.flatMap((c) => c.files)] : []);
    const caughtUp = receiver.own ? lines(git('log', '--first-parent', '--merges', '--format=%ct', `${receiver.own.sha}^1..${receiver.own.sha}^2`)).map((ct) => Number(ct) * 1000) : [];
    return others.map((event) => {
      const at = pathsAt(git, receiver, event), code = event.files.filter((f) => !DOCS.test(f));
      const shared = receiver.own ? event.files.filter((f) => touched.has(f)) : event.files.filter((f) => at.some((p) => globsOverlap(p, f)));
      return {
        id: `${receiver.id}@${event.sha.slice(0, 12)}${event.kind === 'plan' ? '#plan' : ''}`, receiver, event, paths: at,
        stratum: event.kind === 'plan' ? 'plan' : shared.some((f) => !DOCS.test(f)) ? 'code' : shared.length ? 'docs' : 'none',
        fileRule: event.kind !== 'plan' && code.some((f) => at.some((p) => globsOverlap(p, f))),
        told: receiver.notices.some((n) => n.at >= event.at && event.files.some((f) => n.text.includes(f))) || caughtUp.some((t) => t > event.at),
      };
    });
  });
}

/** Both sides of one pair as they were then, or why they cannot be rebuilt. `plans`: task to [{ at, step }], oldest first. */
export function rebuild(pair, { git, plans }) {
  const { receiver, event } = pair;
  const task = taskAt(git, `${event.sha}^1`, receiver.task);
  if (!task) return { excluded: 'task-unreadable' };
  const of = (t) => (t ? { title: String(t.fm.title ?? ''), summary: firstParagraph(t.body) } : null);
  const step = (plans.get(receiver.task) ?? []).filter((r) => r.at <= event.at).at(-1)?.step ?? null;
  const about = event.kind === 'plan' ? taskAt(git, event.sha, receiver.task) : event.task && taskAt(git, event.sha, event.task);
  return {
    change: changeText({ kind: event.kind === 'plan' ? `edited the receiving agent's own task: ${event.changed.join(', ')}` : 'landed on main', subject: subjectOf(event.subject), task: of(about), files: event.files }),
    work: workText({ task: of(task), step, files: pair.paths }),
  };
}

/** Durable plan steps by task, oldest first: what was in progress at each revision. */
export function readPlans(dir) {
  const plans = new Map();
  for (const repo of readdirSync(dir)) for (const worktree of readdirSync(join(dir, repo))) {
    for (const r of jsonOf(join(dir, repo, worktree, 'record.json'))?.revisions ?? []) {
      const task = (r.bindings ?? []).find((b) => b.kind === 'task')?.id, at = Date.parse(r.updated_at);
      if (!task || !Number.isFinite(at)) continue;
      const step = (r.steps ?? []).find((s) => s.status === 'in_progress')?.text ?? null;
      plans.set(task, [...(plans.get(task) ?? []), { at, step }]);
    }
  }
  for (const rows of plans.values()) rows.sort((a, b) => a.at - b.at);
  return plans;
}

/**
 * The registered sample: every plan and code pair, then `docs` and `none` pairs in seeded order, half of each number from
 * each half. Halves are by time, cut at the median event; a receiver with pairs on both sides keeps only its `fit` ones,
 * so neither a receiver nor an event is in both. { rows, population, dropped, cut }.
 */
export function sample(pairs, { seed = 20261124, docs = 40, none = 60 } = {}) {
  const times = pairs.map((p) => p.event.at).sort((a, b) => a - b), cut = times[Math.floor(times.length / 2)] ?? 0;
  const fitting = new Set(pairs.filter((p) => p.event.at < cut).map((p) => p.receiver.id));
  const kept = pairs.map((p) => ({ ...p, half: p.event.at < cut ? 'fit' : 'held' })).filter((p) => p.half === 'fit' || !fitting.has(p.receiver.id));
  const size = { plan: Infinity, code: Infinity, docs: docs / 2, none: none / 2 }, population = {}, rows = [];
  for (const half of ['fit', 'held']) for (const stratum of Object.keys(size)) {
    const all = kept.filter((p) => p.half === half && p.stratum === stratum);
    if (!all.length) continue;
    population[`${half}/${stratum}`] = all.length;
    const order = (p) => sha256(`${seed}:${p.id}`);
    const chosen = all.sort((a, b) => (order(a) < order(b) ? -1 : 1)).slice(0, size[stratum]);
    rows.push(...chosen.map((p) => ({ ...p, weight: all.length / chosen.length })));
  }
  return { rows, population, dropped: pairs.length - kept.length, cut };
}

/** A merge's pull request and branch; the repository's owner says nothing about the change. */
const subjectOf = (text) => text.replace(/^Merge pull request (#\d+) from [^\s/]+\//, '$1 ');
const tally = (rows, key) => rows.reduce((out, r) => { const k = key(r); out[k] = (out[k] ?? 0) + 1; return out; }, {});

function main(argv) {
  const { values } = parseArgs({ args: argv, options: { dispatch: { type: 'string' }, plans: { type: 'string' }, out: { type: 'string' } } });
  if (!values.dispatch || !values.plans || !values.out) throw new Error('usage: --dispatch <dir> --plans <dir> --out <file.json>');
  const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=off', ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const plans = readPlans(values.plans), events = landings(git), all = pairsOf(receivers(readRuns(values.dispatch), events), events, { git });
  const built = all.map((p) => ({ ...p, ...rebuild(p, { git, plans }) })), excluded = built.filter((p) => p.excluded), usable = built.filter((p) => !p.excluded);
  const { rows, population, dropped, cut } = sample(usable);
  const of = (p) => ({ id: p.id, receiver: { id: p.receiver.id, task: p.receiver.task, provider: p.receiver.provider, source: p.receiver.source, start: p.receiver.start, end: p.receiver.end, outcome: p.receiver.outcome, own: p.receiver.own?.sha ?? null },
    event: { sha: p.event.sha, at: p.event.at, kind: p.event.kind, task: p.event.task }, stratum: p.stratum, fileRule: p.fileRule, told: p.told });
  const inSample = new Set(rows.map((p) => p.id));
  const out = { version: 1, base: git('rev-parse', 'origin/main'), question: 'impact', seed: 20261124, cut,
    counts: { pairs: all.length, excluded: excluded.length, dropped_by_split: dropped, sampled: rows.length, population,
      by_source: tally(usable, (p) => p.receiver.source), by_provider: tally(usable, (p) => p.receiver.provider), by_stratum: tally(usable, (p) => p.stratum),
      told: usable.filter((p) => p.told).length, file_rule: usable.filter((p) => p.fileRule).length,
      exclusions: tally(excluded, (p) => `${p.excluded}/${p.receiver.source}/${p.stratum}`),
      sample_by: tally(rows, (p) => `${p.half}/${p.stratum}/${p.receiver.provider}`) },
    sample: rows.map((p) => ({ ...of(p), half: p.half, weight: p.weight, change: p.change, work: p.work })),
    rest: usable.filter((p) => !inSample.has(p.id)).map(of) };
  writeFileSync(values.out, `${JSON.stringify(out, null, 1)}\n`);
  console.log(JSON.stringify(out.counts, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
