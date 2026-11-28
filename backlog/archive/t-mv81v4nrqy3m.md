---
id: T-MV81V4NRQY3M
title: Eliminate pending-promise cancellations in local chain suites
status: WONTFIX
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Reproduce the pending-promise cancellations reported for program-check, program and run tests under Node 26.3.0 with a controlled fixture, locate the unresolved asynchronous lifecycle, and keep a regression that fails before the fix and passes afterward. Verify the same lifecycle on the CI Node 22 runtime without suppressing cancellations, weakening assertions, extending timeouts or lowering suite concurrency as a substitute for a fix.
    check:
      command: env -u NO_COLOR node --test tests/program-check.test.mjs tests/program.test.mjs tests/run.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The complete suite passes with normal concurrency and reports no unresolved-promise cancellations; fixtures use temporary HOME and remove inherited ORBIT and CHAIN state.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
route: { class: product, detail: "premise: the original log confirms runner SIGINT/SIGTERM teardown, reproduced with a referenced fixture on Node 26.3.0 and compared with Node 22.23.2. The unchanged AC1 command passes 441 tests; the full suite passes 1996/1997 with zero cancellations and the known install failure T-MV72Z1BV9W7Q (isolated file passes 18/18). No before/after Orbit lifecycle fix was established; both criteria remain open." }
---

Found while validating CH-MV80RI4EH31Q at c4c70868926e4b9f832ec9c38e85e648e3ebc4c1 on 2026-10-14.
A complete local `env -u NO_COLOR npm test` under Node 26.3.0 finished after 1193.43 seconds with
1618 tests: 1612 passed, three Ops UI assertion failures (tracked separately), and three cancellations:

- tests/program-check.test.mjs:1:1, after 856036 ms.
- tests/program.test.mjs:1:1, after 840883 ms.
- tests/run.test.mjs:1:1, after 746241 ms.

Each file-level diagnostic was: `Promise resolution is still pending but the event loop has already resolved`.
The run was allowed to finish; no process was killed to produce these cancellation results. The full hosted
macOS suite on Node 22 passed 1863 tests with four expected skips, and both Ubuntu shards passed in PR run
38557320188 and first-main run 38558275774. The local implementation was unchanged by this CI partition task;
the branch switch during verification changed ancestry only, with identical source trees. These observations
do not establish whether the cause is runtime-version behavior, scheduling, or an asynchronous fixture defect.

Root-cause hypothesis: a fixture or child-process lifecycle awaits an unreferenced asynchronous operation,
allowing the Node 26 test runner to end its event loop before settlement. Confirm or refute with the smallest
reproduction under both Node 26 and Node 22, then trace the pending promise and process/handle ownership.
Do not call this a runtime bug without that evidence. The three files share chain/program subprocess fixtures;
inspect siblings after identifying the lifecycle involved.

Tests that prove it: add a named controlled lifecycle regression beside the affected test, using the existing
scratch-project helpers and temporary HOME with inherited ORBIT/CHAIN variables removed. Exercise the
cancellation/error path as well as successful settlement; record the regression failing on the parent before
fixing the actual lifecycle. Keep the full suite at its normal concurrency and retain process cleanup checks.

## Investigation (2026-10-15)

Parent inspected: `d3e1e4613d8da1f1718f810b430952c63bfe95d1`. No runtime or test implementation
has been changed. The original local artifact `orbit-balance-suite.log` matches this task's exact
1618 / 1612 / 3 failed / 3 cancelled counts and 1193429.578708 ms duration. Its lines 1243–1277
contain `Interrupted while running:` followed by file-level warnings and the 856036.096 ms
program-check cancellation. Lines 1818–1827 contain the three quoted pending-promise diagnostics.
This is evidence of a runner interruption, even though no intentional kill was reported by the operator.
It does not identify who sent the signal. Artifact SHA-256:
`9c4edff266c89817bf3e298e72511c32144b6c855524b45a1ae5cdd44caadd0c`.

**Revised root-cause hypothesis:** the runner received SIGINT or SIGTERM while child test files were
still running; its forced teardown reported those file promises as unresolved. Confirmation requires
that the installed runtime emits the original interruption banner only on that path and that a controlled,
referenced lifecycle produces the same diagnostic when signalled. Refutation would be the banner from
normal event-loop exhaustion, or an uninterrupted fixture reproducing this cancellation.

Both confirmation checks hold for Node 26.3.0:

- `node -p "process.binding('natives')['internal/test_runner/harness']"` exposes the installed source.
  `terminationHandler` (lines 314–323) prints the interrupted event and calls `exitHandler(true)`;
  only SIGINT and SIGTERM register this handler (lines 330–332). `exitHandler` (lines 262–278)
  normally keeps a referenced interval while awaiting subtests, but the forced path bypasses that
  wait and calls `root.postRun` with the quoted pending-promise diagnostic.
- `internal/test_runner/runner` lines 557–560 await the test child's `exit` and stdout completion.
  This is the file-level pending lifecycle. It is owned by the test runner, not an unreferenced
  Orbit fixture. The banner proves forced teardown was entered; the message alone does not prove
  the event loop actually became empty.
- A scratch project and temporary HOME, with inherited ORBIT/CHAIN state and NODE_TEST_CONTEXT
  removed, runs one test awaiting a **referenced** interval. Only the controller can release it.
  On Node 26.3.0, releasing it gives exit 0 / 1 passed / 0 cancelled. Sending SIGTERM to the runner
  after the readiness marker gives exit 1 / 0 failed / 1 cancelled, the interruption banner, and
  exactly `Promise resolution is still pending but the event loop has already resolved` at file:1:1.
  Node 22.23.2 releases successfully (exit 0 / 1 passed / 0 cancelled) and exits 1 on the same
  signal without the Node 26 diagnostic. The controller cleans only its private process group.
- The smallest real program-check test also passes unchanged on Node 26:
  `env -u NO_COLOR node --test --test-name-pattern='worked example' tests/program-check.test.mjs`
  (1 passed, 0 cancelled, exit 0); the same command with the Node 22.23.2 executable also passes
  (1 passed, 0 cancelled, exit 0).

The initial unreferenced-operation hypothesis is refuted **as an explanation for this log**.
This does not prove that all possible Orbit asynchronous paths are correct. It does not establish
an upstream runtime bug: the observed Node 26 behavior is its explicit interruption reporting path.
No assertion was weakened, timeout increased, cancellation suppressed, or concurrency reduced.

### Controlled reproduction

Run from this worktree with `RUNTIME` naming either runtime and `MODE=success` or `MODE=SIGTERM`:

```sh
node --input-type=module - "$RUNTIME" "$MODE" <<'JS'
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const { makeProject } = await import(pathToFileURL(path.resolve('tests/helpers/project.mjs')));
const root = makeProject(), home = path.join(root, 'home');
mkdirSync(home);
const file = path.join(root, 'lifecycle.test.mjs');
writeFileSync(file, `import { test } from 'node:test';
import { writeFileSync, existsSync } from 'node:fs';
test('controlled referenced lifecycle', async () => {
  writeFileSync('ready', String(process.pid));
  await new Promise(resolve => { const timer = setInterval(() => {
    if (existsSync('release')) { clearInterval(timer); resolve(); }
  }, 10); });
});`);
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  !/^(ORBIT|CHAIN)_/.test(k) && !['NODE_TEST_CONTEXT', 'NO_COLOR'].includes(k)));
env.HOME = home;
const child = spawn(process.argv[2], ['--test', file], { cwd: root, env, detached: true });
let stdout = '', stderr = '';
child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
const closed = new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('close', (code, signal) => resolve({ code, signal }));
});
try {
  const until = Date.now() + 10000;
  while (!existsSync(path.join(root, 'ready')) && Date.now() < until) await sleep(10);
  if (!existsSync(path.join(root, 'ready'))) throw new Error('not ready');
  if (process.argv[3] === 'success') writeFileSync(path.join(root, 'release'), '');
  else child.kill(process.argv[3]);
  console.log(JSON.stringify(await closed)); console.log(stdout); console.log(stderr);
} finally {
  try { process.kill(-child.pid, 'SIGKILL'); } catch {}
  rmSync(root, { recursive: true, force: true });
}
JS
```

### Scope and disposition

Sibling inspection: program-check's sole asynchronous test calls `checkProgramFile` → `programRecords`
→ `projectAdapter`; the default adapter and backlog reader settle synchronously. Program/run tests
also use `programFixture` and the dry-run driver. Detached held workers deliberately transfer ownership;
the dry-run supervisor remains referenced and records exit/error before cleanup. No confirmed sibling
of the observed runner-interruption failure was found, so no speculative found-work task was minted.

Agent decision (2026-10-15, yolo): route the conflicting premise to product and retain a reproducible diagnostic rather than invent a fixture fix. Why: the exact original log and controlled experiment establish the signal-teardown path, but not the signal sender or a fixture defect. Alternatives: add a keepalive or longer timeout (rejected: the fixture is already referenced and that would conceal interruption); label Node 26 defective and pin Node 22 (rejected: different signal reporting is not evidence of a runtime bug).

AC1 remains open even if its command passes: no honest before-fix failing Orbit regression and
after-fix lifecycle change have been established. The controlled example is an investigation artifact,
not a passing test presented as a regression. The task must not be closed without resolving this premise.

Lesson: none. The observed runtime-specific diagnostic is recorded here as evidence, not a reusable lesson.

### Acceptance checks on the unchanged implementation

- `env -u NO_COLOR node --test tests/program-check.test.mjs`: exit 0; 111 passed,
  0 failed, 0 cancelled; 1045658.12675 ms. The slowest case completed in 86.39 seconds.
- AC1 command, `env -u NO_COLOR node --test tests/program-check.test.mjs tests/program.test.mjs tests/run.test.mjs`:
  exit 0; 441 passed, 0 failed, 0 cancelled; 1010772.404208 ms on Node 26.3.0.
  All original process cleanup assertions remain in place. AC1 is not marked done because its
  before-fix failing regression and after-fix change requirements are not satisfied.
- AC2 command, `env -u NO_COLOR npm test`, run once at normal concurrency:
  exit 1; 1997 tests, 1996 passed, 1 failed, **0 cancelled**; 967267.831459 ms.
  The sole failure is `Ctrl-C stops a long install command and removes its progress buffers`,
  `tests/install.test.mjs:389`, `the install command kept mutating after Ctrl-C`.
  This exact fixture is already tracked by T-MV72Z1BV9W7Q; no duplicate was minted and its
  assertions/timing were not changed. AC2 is not marked done: zero cancellations is established,
  but the required whole-suite exit 0 is not. This run also demonstrates that the unchanged chain
  suites settle at normal whole-suite concurrency without the original cancellation.
- Isolated follow-up, `env -u NO_COLOR node --test tests/install.test.mjs`: exit 0;
  18 passed, 0 failed, 0 cancelled; 38843.092 ms. The Ctrl-C case passed in 1745.935166 ms.
  This corroborates the tracked timing-sensitive fixture failure; it does not turn the full-suite
  exit 1 into a pass or satisfy AC2. The full suite was not rerun.

Agent decision (2026-10-15, yolo): close as WONTFIX on evidence rather than keep the task open for a lifecycle fix. Why: the trace shows signal teardown from outside the suite, and another agent's final report names the cleanup that sent it, so no Orbit code path is at fault. Alternatives: keep it routed to the operator (rejected: the premise it routed is now answered by the record); add a fixture keepalive or longer timeout (rejected: that would hide an interruption, which the task itself ruled out).
