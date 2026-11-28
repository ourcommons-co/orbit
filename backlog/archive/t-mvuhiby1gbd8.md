---
id: T-MVUHIBY1GBD8
title: Keep leftover-trash recovery tests bounded under host load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The two leftover-trash recovery cases in tests/ops-worktrees.test.mjs retain their ownership, one-delete, retry and malformed-owner assertions and pass with controlled delayed sweeper progress. A named regression 'leftover-trash fixture waits for observed sweeper progress' reproduces the parent harness failure before the fix. Identify which child/phase exhausted the fixture's 90-second outer timeout before choosing the fix; preserve production nice/taskpolicy/ionice policy."
    check:
      command: "grep -q 'leftover-trash fixture waits for observed sweeper progress' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='leftover.trash' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A named failure-mode case 'leftover-trash fixture reports stalled sweeper progress' deliberately prevents the relevant milestone, reports the phase and process failure within a bounded deadline, and proves cleanup terminates/reaps its owned children. The harness cannot pass by ignoring the failed recovery assertion or extending an unbounded wait."
    check:
      command: "grep -q 'leftover-trash fixture reports stalled sweeper progress' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='leftover.trash' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

T-MVTFEG4ITQBP's unrelated required-tag measurements repeatedly timed out two cases in
tests/ops-worktrees.test.mjs on parent dfbba20f1f0a640ff3ddfc405d1010488cfd8d0c:

- 'orbit wt clean: a leftover trash run has one owner during concurrent recovery and delayed handoff' (line 850).
- 'orbit wt clean: a leftover trash run logs failed deletes for retry and refuses malformed ownership' (line 883).

The first failed during bugfix, ops-view and refactor probes; the second failed during ops-view and refactor.
Both assert `r.status === 0`, but received null with empty stdout/stderr. The refactor probe recorded durations
90,912.6625 ms and 91,977.441583 ms. fixture.run uses spawnSync with timeout 90,000 ms (around line 228), so its
assertion hides the subprocess timeout behind `null !== 0`. The unchanged baseline at concurrency 4 passed them;
the repeated failures occurred among 61 candidate files at concurrency 8/12 on a heavily loaded host (a sampled
load average was 126). The varying kind templates do not supply these fixtures' worktree-deletion inputs.

Reproduce first with `node --test --test-name-pattern='leftover trash run' tests/ops-worktrees.test.mjs` under
controlled scheduling or representative host load, recording the child error, signal and last observed milestone.
Do not introduce production deletions or change production priority policy to make a fixture pass.

Hypothesis to confirm/refute: the functional fixtures execute the real background-priority sweep and wait inside
a fixed outer deadline; under load the child cannot reach a milestone in time. The concurrent case substitutes
nice but still executes the remaining priority command, while the retry case substitutes rm. Trace the actual
stalled phase before choosing between a controlled process-boundary substitute and a bounded progress protocol.
Merely raising 90,000, swallowing timeout, or weakening the ownership/deletion assertions is not a fix.

## Tests that prove it

- A controlled delayed-child case next to the existing leftover-trash tests, red on the parent harness and green
  after the fix. Keep the existing assertions for a single recovery owner/deletion, delayed-handoff refusal,
  failed-delete retry and malformed-owner refusal.
- The stalled-child negative control must fail promptly with a useful diagnostic and leave no owned children.
- Preserve the existing real sweep integration and source-level priority-policy checks. Apply bugfix hypothesis
  and routed design-map consultation before implementation; keep the change confined to the verified cause.

Related: archived BF-MVT00578U4Y6 introduced leftover-run recovery; T-MVTFEG4ITQBP discovered this independent
timing problem. No dependency on the template-routing task is necessary. The absent named checks should fail
until implementation; suite-green stays pending CI.

## Resolution with T-MVUHPQZ8PYFB (2026-10-30)

The same PR retains both requested named regressions. A real sweeper is stopped while holding
`.sweep.lock` during owner publication; both one-owner and retry scenarios exhaust the unchanged
90-second bound on parent 83d4a0def8cbfa58d972faa0c8eaa754a3c51850. The observer records
ETIMEDOUT, a live waiting caller, stopped publisher, absent final owner and published next-owner
PID; its output files rule out a retained output pipe as the cause in this reproduction.
Recovery now refuses a claim after two seconds and logs how to retry. Once the publisher exits,
the tests retry successfully and preserve the original deletion, log and malformed-owner checks.
Fixture teardown reaps its group; real production priority policy is unchanged. See
T-MVUHPQZ8PYFB for the hypothesis, map consultation, parent evidence and found work. The historical
host-load reports cannot identify their stalled phase retrospectively; no priority-starvation
claim is made. Closure is conditional on the final PR head's passing ci-ok.
