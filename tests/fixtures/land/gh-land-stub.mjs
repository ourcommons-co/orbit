#!/usr/bin/env node
// The landing path's stand-in for `gh`, over files in $LAND_STUB. prs.json: the pull requests; like GitHub, one whose head has
// reached the base on $LAND_STUB_ORIGIN is merged and no longer listed. runs.json: { <branch>: [run, newest first] }, each
// run with databaseId, headSha, status, conclusion, attempt, jobs and log. Every write is appended to writes.jsonl,
// and each `pr list` too (op list), so a test can see how often the queue was read.
// <dir>/fail-<op> (list, comment, edit, delete, rerun, cancel, merge) makes that operation fail, once. `pr merge` is a fake of
// GitHub's: it refuses a --match-head-commit that is not the head origin holds, and otherwise merges the head onto the base
// on origin with a merge commit; <dir>/crash-after-merge kills the lander that called it once the merge is done, as a crash
// would. `pr view` reads state, headRefOid and mergeCommit from origin and that merge.
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from '../../helpers/child-status.mjs';

const dir = process.env.LAND_STUB, origin = process.env.LAND_STUB_ORIGIN, argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
const readJson = (name, fallback) => { try { return JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { return fallback; } };
const write = (row) => appendFileSync(join(dir, 'writes.jsonl'), `${JSON.stringify(row)}\n`);
const failOnce = (op) => {
  const file = join(dir, `fail-${op}`);
  if (!existsSync(file)) return;
  rmSync(file);
  console.error(`gh stub: ${op} failed`);
  process.exit(1);
};
const git = (...args) => spawnExited('git', ['-C', origin, ...args], { encoding: 'utf8' });
const runs = () => Object.values(readJson('runs.json', {})).flat();
const [noun, verb] = argv;

if (noun === 'pr' && verb === 'list') {
  write({ op: 'list' });
  failOnce('list');
  const rows = readJson('prs.json', []).filter((r) => r.labels.includes(opt('--label')) && r.baseRefName === opt('--base'));
  console.log(JSON.stringify(rows.filter((r) => git('merge-base', '--is-ancestor', r.headRefOid, `refs/heads/${opt('--base')}`).status !== 0)));
} else if (noun === 'pr' && verb === 'comment') {
  failOnce('comment');
  write({ op: 'comment', number: Number(argv[2]), body: opt('--body') });
} else if (noun === 'pr' && verb === 'edit') {
  failOnce('edit');
  const rows = readJson('prs.json', []);
  const row = rows.find((r) => r.number === Number(argv[2]));
  row.labels = row.labels.filter((l) => l !== opt('--remove-label'));
  writeFileSync(join(dir, 'prs.json'), JSON.stringify(rows));
  write({ op: 'unlabel', number: row.number });
} else if (noun === 'api' && opt('-X') === 'DELETE') {
  failOnce('delete');
  const ref = argv.at(-1).replace(/^repos\/\{owner\}\/\{repo\}\/git\//, '');
  if (git('rev-parse', '-q', '--verify', ref).status !== 0) { console.error('gh: Reference does not exist (HTTP 422)'); process.exit(1); }
  git('update-ref', '-d', ref);
  write({ op: 'delete', ref });
} else if (noun === 'pr' && verb === 'merge') {
  write({ op: 'merge', number: Number(argv[2]), argv: argv.slice(2) });
  failOnce('merge');
  const rows = readJson('prs.json', []);
  const row = rows.find((r) => r.number === Number(argv[2]));
  const head = git('rev-parse', `refs/pull/${row.number}/head`).stdout.trim();
  if (opt('--match-head-commit') !== head) { console.error(`GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)`); process.exit(1); }
  const base = `refs/heads/${row.baseRefName}`;
  const baseSha = git('rev-parse', base).stdout.trim();
  const merged = git('merge-tree', '--write-tree', baseSha, head);
  if (merged.status !== 0) { console.error('GraphQL: Pull Request is not mergeable (mergePullRequest)'); process.exit(1); }
  const tip = spawnExited('git', ['-C', origin, '-c', 'user.name=GitHub', '-c', 'user.email=noreply@github.invalid', 'commit-tree', merged.stdout.trim().split('\n')[0], '-p', baseSha, '-p', head, '-m', `Merge pull request #${row.number}`], { encoding: 'utf8' }).stdout.trim();
  git('update-ref', base, tip, baseSha);
  row.mergeCommit = { oid: tip };
  writeFileSync(join(dir, 'prs.json'), JSON.stringify(rows));
  if (existsSync(join(dir, 'crash-after-merge'))) { rmSync(join(dir, 'crash-after-merge')); process.kill(process.ppid, 'SIGKILL'); }
} else if (noun === 'pr' && verb === 'view') {
  const row = readJson('prs.json', []).find((r) => r.number === Number(argv[2]));
  if (!row) { console.error('gh: no pull request'); process.exit(1); }
  const head = git('rev-parse', `refs/pull/${row.number}/head`).stdout.trim();
  const merged = git('merge-base', '--is-ancestor', head, `refs/heads/${row.baseRefName}`).status === 0;
  console.log(JSON.stringify({ state: row.closed ? 'CLOSED' : merged ? 'MERGED' : 'OPEN', headRefOid: head, mergeCommit: merged ? row.mergeCommit ?? null : null }));
} else if (noun === 'run' && verb === 'list') {
  console.log(JSON.stringify(readJson('runs.json', {})[opt('--branch')] ?? []));
} else if (noun === 'run' && verb === 'view') {
  const run = runs().find((r) => r.databaseId === Number(argv[2]));
  if (!run) { console.error('gh: run not found'); process.exit(1); }
  console.log(argv.includes('--log-failed') ? run.log ?? '' : JSON.stringify({ jobs: run.jobs ?? [], url: `https://github.invalid/actions/runs/${run.databaseId}` }));
} else if (noun === 'run' && verb === 'rerun') {
  failOnce('rerun');
  const all = readJson('runs.json', {});
  const run = Object.values(all).flat().find((r) => r.databaseId === Number(argv[2]));
  Object.assign(run, { status: 'in_progress', conclusion: null, attempt: (run.attempt ?? 1) + 1 });
  writeFileSync(join(dir, 'runs.json'), JSON.stringify(all));
  write({ op: 'rerun', run: run.databaseId });
} else if (noun === 'run' && verb === 'cancel') {
  failOnce('cancel');
  const all = readJson('runs.json', {});
  const run = Object.values(all).flat().find((r) => r.databaseId === Number(argv[2]));
  if (!run) { console.error('gh: run not found'); process.exit(1); }
  if (run.status === 'completed') { console.error('gh: Cannot cancel a workflow run that is completed. (HTTP 409)'); process.exit(1); }
  Object.assign(run, { status: 'completed', conclusion: 'cancelled' });
  writeFileSync(join(dir, 'runs.json'), JSON.stringify(all));
  write({ op: 'cancel', run: run.databaseId });
} else {
  write({ op: 'unsupported', argv });
  console.error(`gh stub: unsupported: ${argv.join(' ')}`);
  process.exit(1);
}
