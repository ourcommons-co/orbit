#!/usr/bin/env node
// RS-MVNHYCNVVTMR: freeze the task sample. Input: `gh pr list --state merged --limit 500 --json
// number,body,headRefName,mergeCommit` saved to a file. Output: sample.json, holding only PR numbers, commits, task
// ids and the recorded codes with their verdicts (no reasons, no PR text).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

export const SEED = 20261027;
export const SIZE = 24;
const sha = value => createHash('sha256').update(value).digest('hex');

/** The PR body's `## Design map` record: code lines with an applied or not-applicable verdict. */
export function recordOf(body) {
  const section = String(body).match(/^## Design map[ \t]*\r?\n([\s\S]*?)(?=\r?\n## |(?![\s\S]))/m);
  if (!section) return null;
  return [...section[1].matchAll(/^\s*- ([A-Za-z0-9][A-Za-z0-9_.:-]+): (applied|not applicable)\b/mg)]
    .map(([, code, verdict]) => ({ code, verdict: verdict === 'applied' ? 'applied' : 'not-applicable' }));
}
export const taskOf = branch => (String(branch).match(/(?:^|\/)([a-z]{1,3}-[a-z0-9]{12})(?:-|$)/) ?? [])[1]?.toUpperCase() ?? null;
export const seededOrder = (ids, seed = SEED) =>
  [...ids].sort((a, b) => sha(JSON.stringify([seed, a])).localeCompare(sha(JSON.stringify([seed, b]))) || a.localeCompare(b));

function exists(rev, path) {
  try { execFileSync('git', ['cat-file', '-e', `${rev}:${path}`], { stdio: 'ignore' }); return true; } catch { return false; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [input, output] = process.argv.slice(2);
  const prs = JSON.parse(readFileSync(input, 'utf8'));
  const byTask = new Map(), excluded = [];
  for (const pr of [...prs].sort((a, b) => a.number - b.number)) {
    const record = recordOf(pr.body);
    if (!record?.length) continue;
    const id = taskOf(pr.headRefName);
    if (!id) { excluded.push({ pr: pr.number, reason: 'no task id in branch' }); continue; }
    // The task as dispatched: its file on main just before this PR merged, so no edit of the agent's is read.
    const base = execFileSync('git', ['rev-parse', `${pr.mergeCommit.oid}^1`], { encoding: 'utf8' }).trim();
    const file = `backlog/${id.toLowerCase()}.md`;
    if (!exists(base, file)) { excluded.push({ pr: pr.number, id, reason: 'task file absent before merge' }); continue; }
    // A task landed over several PRs: its earliest recorded PR fixes the text, every PR's record counts.
    const prior = byTask.get(id);
    if (prior) { prior.prs.push(pr.number); for (const r of record) if (!prior.record.some(p => p.code === r.code && p.verdict === r.verdict)) prior.record.push(r); }
    else byTask.set(id, { id, prs: [pr.number], base, file, record });
  }
  const order = seededOrder([...byTask.keys()]);
  writeFileSync(output, JSON.stringify({ seed: SEED, size: SIZE, eligible: order.length, excluded,
    tasks: order.slice(0, SIZE).map(id => byTask.get(id)) }, null, 2) + '\n');
  console.log(`eligible ${order.length}, sampled ${Math.min(SIZE, order.length)}, excluded ${excluded.length}`);
}
