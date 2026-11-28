// R3 (docs/research/test-reliability.md): every process group a test starts is owned, and reaped before its folder
// goes. A test spawns its child detached (its own process group, or under setsid) and hands the pid to track; the
// teardown ends every tracked group, waits for init to reap them, and only then removes the folder. A background job
// such a child starts can outlive it, reparented to init, and keep writing there; removing the folder first raced it
// (ENOTEMPTY on macOS, BF-MVHBIAXJUL0X). tests/static-safety.test.mjs fails a test file that starts a group and
// removes a folder without this helper. A lone pid a test reads from a pid file goes through endPids the same way.
import { rmSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

// endTargets <targets>: SIGKILL each target (a pid, or a group as -pgid), then wait (2s at most) until every one is
// reaped: an orphan by init, a leader the test spawned with spawn() by this process's own event loop, which the wait
// leaves free to run. A target already gone (ESRCH) is fine. macOS briefly answers EPERM for a group whose members
// are being reaped, so EPERM counts as still going until the deadline, and the removal's own retries cover what
// remains (BF-MVHJ9V8FTU6P). Any other error is the test's failure.
async function endTargets(targets, kill) {
  const signal = (target, sig) => {
    try { kill(target, sig); return true; } catch (e) { if (e.code === 'ESRCH') return false; if (e.code === 'EPERM') return true; throw e; }
  };
  const live = targets.filter((target) => signal(target, 'SIGKILL'));
  for (const until = Date.now() + 2000; live.some((target) => signal(target, 0)) && Date.now() < until;) await sleep(20);
}

// endGroups <pgids>: end each process group and wait for its members' reaping, as endTargets says.
export async function endGroups(pgids, kill = process.kill) {
  await endTargets(pgids.map((pgid) => -pgid), kill);
}

// endPids <pids>: end each lone process (a grandchild read from a pid file, which no ChildProcess exit can be awaited
// for) and wait until it is gone, as endTargets says. A hook that signals a pid with process.kill and removes the
// folder in the same turn raced a process still writing or exiting (tests/static-safety.test.mjs, 'a teardown waits
// for a signalled pid before it removes the folder'); this wait is what it checks for. A pid that is not a positive
// integer (an empty or half-written pid file) is refused: kill(0) or kill(-n) would signal a whole group.
export async function endPids(pids, kill = process.kill) {
  const bad = pids.find((pid) => !Number.isInteger(pid) || pid <= 0);
  if (bad !== undefined) throw new RangeError(`endPids: not a pid: ${bad}`);
  await endTargets(pids, kill);
}

// ownedProcesses <t> <folder> [remove]: registers the teardown, which ends every tracked group, then removes folder
// (by remove, when the fixture has its own wait). It returns track(pid): a child the test spawned detached registers
// its group with it; a spawn that never started (no pid) is skipped. node:test runs after hooks in the order they were
// registered, so a fixture calls this in place of its own removal hook, and a hook registered later runs after it.
export function ownedProcesses(t, folder, { remove = (dir) => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) } = {}) {
  const groups = [];
  t.after(async () => { await endGroups(groups); remove(folder); });
  return (pid) => { if (pid) groups.push(pid); };
}
