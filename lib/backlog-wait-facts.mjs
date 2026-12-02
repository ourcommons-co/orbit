// Read each distinct GitHub target once per ledger read. Only positive evidence releases a wait.
import { spawnSync } from 'node:child_process';
import { validWait, waitLabel } from '../ops/hand_out.mjs';

function readGh(args, cwd) {
  const r = spawnSync('gh', args, { cwd, encoding: 'utf8', timeout: 4000 });
  return r.status === 0 ? r.stdout : '';
}

export function githubWaitFacts(rows, cwd, gh = readGh) {
  const facts = {};
  for (const row of rows) {
    if (!Array.isArray(row?.waits_for) || ['DONE', 'WONTFIX'].includes(row.status)) continue;
    for (const wait of row.waits_for) {
      if (!validWait(wait) || !['pr', 'ci-run'].includes(wait.kind)) continue;
      const key = waitLabel(wait);
      if (Object.hasOwn(facts, key)) continue;
      const pr = wait.kind === 'pr';
      const args = [pr ? 'pr' : 'run', 'view', String(wait.ref), '--json', pr ? 'state' : 'status,conclusion'];
      if (wait.repo) args.push('--repo', wait.repo);
      try {
        const answer = JSON.parse(gh(args, cwd));
        facts[key] = pr ? answer?.state === 'MERGED' : answer?.status === 'completed' && answer?.conclusion === 'success';
      } catch { facts[key] = false; }
    }
  }
  return facts;
}
