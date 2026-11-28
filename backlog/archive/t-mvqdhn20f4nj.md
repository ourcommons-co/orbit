---
id: T-MVQDHN20F4NJ
title: Wait for complete PTY registry publication in the ownership race test
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled pause after the PTY registry file is created and before its session record is flushed reproduces the owned-fork test's premature read on the parent. The named regression passes after the fixture waits for a complete expected record; an unpublished record fails with a bounded diagnostic. Keep the owned-child rescan, unrelated sentinel, no surviving writer and scratch-removal assertions unchanged.
    check:
      command: "grep -q 'PTY ownership waits for a complete registry record' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY ownership' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head ci-ok passes with its run id, head SHA and result recorded in the PR body.
    check: { command: npm test, expected_exit: 0 }
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 6, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 830, cost_usd: 3.5, cycle_minutes: 32, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during T-MVQBS23CM2DU's PR #800, run 40466907309, macOS job
122064472557, head 156ea44057e9836a32c2ab38660da34918e4bd90. The only
macOS failure was `PTY ownership preserves owned fork races` at
`tests/ops-ui.test.mjs:3872`: its Python probe failed at
`assert registry.read_text().strip() == str(parent)` before ownership cleanup.
The unchanged test passes in isolation locally (1 test, exit 0).

Hypothesis to confirm: `tests/helpers/open_view_processes.py:18` creates the
registry with append-open before buffering and flushing the session ID. The
fixture at `tests/ops-ui.test.mjs:3929` waits only for `registry.exists()`, so it
can read the empty file during that publication window. Add controlled scheduling
to reproduce this before choosing a fix, record the parent failure, then consult
the routed design map. Do not relax deadlines, add blind sleeps or weaken the
owned-child race protection. Registration before exec must remain intact.

## Tests that prove it

Add `PTY ownership waits for a complete registry record` beside the ownership
cases, reusing `ptyOwnershipProbe` and temporary HOME/scratch directories. Pause
the child between registry creation and record publication with a deterministic
barrier. Prove the readiness check cannot continue while the registry is empty,
then release the writer and retain the existing owned-fork cleanup assertions.
Also cover a registry whose record never completes: fail within the existing
bounded wait with useful identity/state evidence, and clean up the child.

Related: T-MVQ6BKJCKOCW introduced the owned-fork regression while preserving
teardown under unrelated churn; it is already merged, so there is no dependency.
Searches of backlog/archive and relevant git history found no task for this
registry-publication window. This is a fixture-readiness invariant, not a memory
lesson. The BACKLOG dispatch fix in T-MVQBS23CM2DU does not change this fixture.

Root-cause hypothesis (2026-10-28): `tests/helpers/open_view_processes.py` `fork()` registers from the PTY child with `open(registry, 'a')`, which creates the file at once, and its `str(os.getsid(0)) + '\n'` record reaches the file only when the `with` block flushes and closes it. The owned-fork fixture waits only for `registry.exists()` and then asserts the content, so a parent that reads inside that window sees an empty file. Confirming evidence: holding the child between the open and the write (a gate on the helper's `open`) makes the unchanged readiness check fail on its content assertion every time; refuting evidence would be a held child whose registry is not yet created, or a pass with the gate closed.

Confirmed before the fix on base `18d79e1`: `node --test --test-name-pattern='PTY ownership' tests/ops-ui.test.mjs` failed only the new `PTY ownership waits for a complete registry record` (5 of 6 passed), its probe stopping at `assert registry.read_text().strip() == str(parent)` with `AssertionError`, the line and assertion of the macOS failure in run 40466907309.

Agent decision (2026-10-28, yolo): fix the reader. The owned-fork fixture waits through `wait_for_record(sid)` for the complete `sid\n` line in the registry within the unchanged 5 s bound, and on timeout fails with the session, the registry path and content, and whether the child is still running. The helper's append registration before exec is unchanged. Why: AC1 asks the fixture to wait for a complete expected record, and the registry is an append log every PTY of a fixture shares, which unit 7 (T-MVQ64TR85VYV) is about to change. Alternatives: publish the record atomically in `open_view_processes.py` by write-then-rename (rejected: an append log shared by several PTY children would need a locked read-merge-rename, a larger change to the helper unit 7 edits next); sleep before reading (rejected: the task forbids blind sleeps, and it only narrows the window).

Fix: `tests/ops-ui.test.mjs` only. `ptyOwnershipProbe`'s preamble gains `wait_for_record(sid, timeout=5)` and `hold_record(gate)`, a gate on the helper's `open` that holds a PTY child between creating the registry and writing its record. The owned-fork race is one script builder: the ordinary case and `PTY ownership waits for a complete registry record`, whose held child shows that readiness cannot continue while the registry is empty (a 0.3 s wait fails with `holds ''; its child is running`) and then, released, passes the unchanged rescan, unrelated-sentinel, no-surviving-writer and scratch-removal assertions. `PTY ownership reports a registry record that never completes within its bounded wait, and ends the child` holds a child for good: the wait fails after the 5 s bound (5.04 s locally) with that evidence, and the child is killed and reaped.

Verification: AC1's check passed (7/7); the PTY ownership cases passed ten consecutive rounds (70/70); `node --test tests/backlog-lint.test.mjs tests/ops-ui.test.mjs tests/review-inventory.test.mjs tests/scan.test.mjs` passed 267/267. Sibling search: `tests/open-view-teardown.test.mjs:154` waits for a file the child publishes by write-then-rename, so it is complete when it exists; the owned-fork probe's own wait on `scratch/publication` reads no content, and `writer` is written before it; `end_sessions` reads the registry at fixture teardown, after the PTY driver has returned. No sibling found.
