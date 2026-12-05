// Worktrees share refs with the drain's main checkout. Readers such as status can also refresh the index.
// Retry only lock contention; callers still receive the last failure and its original diagnostics.
import { setTimeout as sleep } from 'node:timers/promises';
import { spawnExited } from '../../helpers/child-status.mjs';

export async function gitRetry(args, options = {}) {
  let result;
  for (let i = 0; i < 20; i++) {
    result = spawnExited('git', args, { encoding: 'utf8', ...options });
    if (result.status === 0 || !/cannot lock ref|unable to update local ref|\.lock['":]?.*: File exists/i.test(result.stderr) || i === 19) return result;
    await sleep(50 * (i + 1));
  }
}
