# BF-MV8253FXXRAX: file-opener exit observation fixture

The recorded suite failure is an exit-result fixture race, not a publication
wait failure. The later full-suite record in T-MV72Z1BV9W7Q.md captured `Opened`
in place of `exit 7`. At `ops/open_file.mjs:60`, the real 500 ms timer can finish
before the real child's exit is observed on a busy host. Production intentionally
returns while persistent viewers remain alive.

## Controlled regression

Parent: `309fc8040d7add8ed76723014625f2ccc20d9b7d`. A real child exits 7 after
750 ms. The named regression was added before the fixture change and exercised
the parent fixture unchanged. Command:

```sh
node --test --test-name-pattern='BF-MV8253FXXRAX' tests/ops-open-file.test.mjs
```

Observed red (exit 1):

```text
✖ BF-MV8253FXXRAX: a delayed exit 7 is observed before the controlled launch deadline (1445.523542ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1544.125459

✖ failing tests:

test at tests/ops-open-file.test.mjs:93:1
✖ BF-MV8253FXXRAX: a delayed exit 7 is observed before the controlled launch deadline (1445.523542ms)
  AssertionError [ERR_ASSERTION]: Opened <viewer-fixture>/main/-task '$() `literal`.md in the system viewer


  0 !== 1

      at TestContext.<anonymous> (file://<unit-worktree>/tests/ops-open-file.test.mjs:100:10)
      at async Test.run (node:internal/test_runner/test:1389:7)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 1,
    operator: 'strictEqual',
    diff: 'simple'
  }
```

Only exit-result CLI fixtures now preload the Node test clock for `setTimeout`.
The CLI's real spawn, error/exit events, path validation, output and exit status
remain under test. The viewer process does not receive the preload, so its
750 ms delay and exit stay real. Its exit is delivered before the unadvanced
observation deadline. A separate 10-second subprocess watchdog bounds a broken
exit listener. This follows Node's documented `mock.timers` and `--import` APIs
(https://github.com/nodejs/node/blob/v22.20.0/doc/api/test.md and
https://github.com/nodejs/node/blob/v22.20.0/doc/api/cli.md).

The original CLI assertions remain, and fixtures use a temporary HOME and
`withoutOrbitEnv`. BACKLOG and persistent-viewer cases keep the real CLI clock,
including proof that the CLI returns before its viewer finishes naturally.
Production code and the launch window are unchanged.

After the fixture change, `node --test tests/ops-open-file.test.mjs` exited 0:

```text
✔ viewer bindings distinguish action names from words in checkout paths (2.91875ms)
✔ opener plan chooses the system viewer or one executable without executing it (4.556708ms)
✔ opener plan refuses missing files, traversal, control characters and symlink escapes (0.279292ms)
✔ CLI opens only allowed regular files as one literal argument and reports errors (2386.925625ms)
✔ BF-MV8253FXXRAX: a delayed exit 7 is observed before the controlled launch deadline (1260.830917ms)
✔ BACKLOG opens the cached ledger file, and a missing row or file has a bar reason (774.119291ms)
✔ opener plan refuses control characters in a resolved symlink target (0.252125ms)
✔ a persistent viewer outlives the opener CLI without blocking the view (2681.774708ms)
ℹ tests 8
ℹ suites 0
ℹ pass 8
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 7209.391583
```

A read-only reviewer found no Critical, Important or Minor issues and independently
passed the eight opener tests. Review disposition: production behavior after the
intentional 500 ms launch window is outside this fixture repair; the separate
persistent-viewer test lifetime finding is recorded below.

## Local suites

- Command: `orbit load run --priority program -- env -u NO_COLOR -u CHAIN_PROVIDER -u CHAIN_REPO_ROOT npm test`.
- Revision: `337d21ce88835fec11be84afe66ed24dbc0110a8`; implementation worktree clean at launch.
- UTC start: 2026-10-20T03:47:10.612Z; end: 2026-10-20T03:55:42.073Z; exit: 0.
- Full output: [BF-MV8253FXXRAX-local-suite.txt](BF-MV8253FXXRAX-local-suite.txt).
- Full pre/post readings: [BF-MV8253FXXRAX-local-suite.json](BF-MV8253FXXRAX-local-suite.json).
- Pre-check exit 0, verdict `fit`;
  post-check exit 0, verdict `fit`.
- Both checks appended their exact reading timestamp to machine load history:
  before `true`,
  after `true`. Neither printed
  a history-append error. Personal paths in the readings/output are redacted.
- `CHAIN_REPO_ROOT` is removed only from the npm child, as the handover directs;
  chain commands retain the launcher's value. The task's NO_COLOR and
  CHAIN_PROVIDER removals are preserved.

Closure, evidence and cursor bookkeeping follow this run; the tested fixture
implementation is unchanged from the recorded revision. Final-head CI verifies
that committed bookkeeping too.

## Sibling finding

T-MVG580GJALGW, program mint slot 7: the existing persistent-viewer test assumes
its 2000 ms viewer lifetime outlasts the parent's next assertion. Pausing only
the test parent for 2500 ms after CLI return reproduces its `true !== false`
survival assertion. This distinct scheduling assumption remains separate from
this unit's exit-result race; it is not a waiver for a failure in this unit's
changed test file.

```sh
node --import ./node_modules/.cache/unit3/delay-persistent-parent.mjs --test --test-name-pattern='a persistent viewer outlives' tests/ops-open-file.test.mjs
```

The test-only preload:

```js
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const original = cp.spawnSync;
cp.spawnSync = (...args) => {
  const result = original(...args);
  if (args[1]?.[0]?.endsWith('/ops/open_file.mjs')) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500);
  }
  return result;
};
syncBuiltinESMExports();
```

Observed result (exit 1):

```text
✖ a persistent viewer outlives the opener CLI without blocking the view (3360.138584ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3478.474041

✖ failing tests:

test at tests/ops-open-file.test.mjs:129:1
✖ a persistent viewer outlives the opener CLI without blocking the view (3360.138584ms)
  AssertionError [ERR_ASSERTION]: the CLI returns while the viewer is still running

  true !== false

      at TestContext.<anonymous> (file://<unit-worktree>/tests/ops-open-file.test.mjs:136:10)
      at async Test.run (node:internal/test_runner/test:1389:7)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: true,
    expected: false,
    operator: 'strictEqual',
    diff: 'simple'
  }
```

The BACKLOG/ops-ui helper and callers contain no other early-error assertion
that requires an uncontrolled child failure to beat the launch observation
window. No template change was needed. Lesson: none; the violated fixture
ordering invariant is covered by the new regression.
