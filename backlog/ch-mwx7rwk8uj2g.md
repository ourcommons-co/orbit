---
id: CH-MWX7RWK8UJ2G
title: Reap the trash-recovery contention publisher when zsh wait returns 255 while it is still stopped
type: CH
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: in the trash-recovery contention harness (tests/helpers/trash-recovery.mjs, the `handoff` script), a `wait \"$holder\"` that returns 255 after `kill -CONT` while ps still reports the holder (stat T or running) is retried within the existing 15-second reap bound instead of failing with `publisher wait exit 255` (exit 22). A new named test, 'trash recovery reap: a 255 wait while the publisher is still present is retried', forces that path by wrapping zsh's wait so its first call after CONT returns 255 while the holder is still alive, and asserts the case still ends with the holder's own exit 19 and the claim released. Run against the parent once to prove it fails with exit 22."
    check:
      command: "grep -q 'a 255 wait while the publisher is still present is retried' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='255 wait while the publisher' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The existing case 'leftover trash recovery contention: retry log after failed publisher releases the claim' still passes, and a holder whose reaped exit is neither 19 nor a retryable wait result (the holder has gone) still fails the case with `publisher wait exit <n>`: the fix tolerates a transient wait result, never a wrong final exit. No file outside tests/ changes (the harness only; `_wt_sweep_trash` in ops/ is untouched)."
    check:
      command: "node --test --test-name-pattern='leftover trash recovery contention|255 wait while the publisher' tests/ops-worktrees.test.mjs && grep -q 'a 255 wait while the publisher is still present is retried' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/trash-recovery.mjs }
    - { kind: path, ref: tests/ops-worktrees.test.mjs }
  outputs:
    - { kind: path, ref: tests/ops-worktrees.test.mjs, ac: [AC1] }
    - { kind: interface, ref: "tests/helpers/trash-recovery.mjs handoff reap loop retries a transient wait result while the holder lives", ac: [AC2] }
  effects:
    writes: [tests/helpers/trash-recovery.mjs, tests/ops-worktrees.test.mjs, backlog/ch-mwx7rwk8uj2g.md]
    changes: []
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2171d-b030-7130-b9d6-1de5ac8b5929, usage: { input: 72819, cache_read: 1253888, output: 5397 }, context_pct: 18 }
---

The leftover trash-recovery contention case is flaky on Ubuntu CI: `wait "$holder"` in the harness's `handoff` script can
return 255 while the deliberately stopped publisher is still present, and the reap loop only retries on `128+SIGSTOP`, so
the case fails with `publisher wait exit 255` (exit 22). Make the harness tolerate that transient result (or reap the
holder another way) and add a regression that forces the 255 path. This is a test-harness fix only: no runtime change.

## Evidence and scope

Found work from drain EN-MWSZHBCBGL0T (`.orbit/drain/en-mwszhbcbgl0t/REPORT.md`, "Found work"). The case
`leftover trash recovery contention: retry log after failed publisher releases the claim`
(tests/ops-worktrees.test.mjs line 1138, via `retryTrashRecovery` and `recoverTrash` in tests/helpers/trash-recovery.mjs)
failed on Ubuntu CI run 45760591754, shard 2, for PR #1531, and cost reruns there. The evidence: `wait "$holder"`
returned 255 while ps still reported the holder's stat as `TN`.

Verified on origin/main (5f6dccb1): tests/helpers/trash-recovery.mjs lines 60-70 still read

```zsh
stop_rc=$((128 + $(kill -l STOP)))
while true; do
  wait "$holder"
  holder_rc=$?
  [[ $holder_rc == $stop_rc ]] || break
  ...
done
[[ $holder_rc == 19 ]] || { print -u2 "publisher wait exit $holder_rc"; exit 22; }
```

so any wait result other than the STOP notification, 255 included, ends the loop and fails the case. The publisher it
reaps exercises only `_wt_sweep_trash` (ops/), which is not in question: the failure is in how the harness reaps.

## How and tests that prove it

Follow the bugfix kind. Reproduce first by wrapping zsh's `wait` in the handoff script (or an injectable hook on
`recoverTrash`) so its first call after `kill -CONT` returns 255 while the holder is alive; run it against the parent to
see exit 22. Then fix the reap: for example, retry while the holder pid is still present (`kill -0`, or the ps stat the
harness already reads) within the existing 15-second bound, or have the holder record its own exit code before it exits
and reap by that. Keep the final assertion that the publisher's exit is 19, so a wrong exit still fails. Run the
contention cases and the new named case; the whole suite runs once at the end.

## Agent decisions

Agent decision (2026-11-26, yolo): mint this as a harness-only fix with type CH and kind bugfix. Why: the failure is a race in how the test reaps its own stopped child, and the runtime `_wt_sweep_trash` behaved as specified; CH is the type for test tooling and CI. Alternatives: type BF with a runtime change to `_wt_sweep_trash` (rejected: no evidence the runtime misbehaved); mark the case as skip-on-Linux (rejected: it would drop the only coverage of the publisher-failure claim release).

## Root-cause hypothesis and reproduction

The handoff reap loop mistakes zsh's transient 255 while its publisher still lives for a final
child exit, because only the STOP notification is retryable. A forced first-wait 255 with a
live publisher should fail with harness exit 22 before the fix and succeed with publisher exit
19 after a liveness-gated retry. A failure elsewhere, or accepting a wrong final exit, would
refute the proposed fix.

Reproduced on parent ccdb6be9dad1dab56c48b5277fa5343da8f049de with only the test hook and
regression added: `node --test --test-name-pattern='255 wait while the publisher' tests/ops-worktrees.test.mjs`
failed (command exit 1), reporting harness status 22 and `publisher wait exit 255`.
The loop at tests/helpers/trash-recovery.mjs:65 breaks on that result.

## Resolution

Confirmed the original predicate error with the parent regression. Ubuntu verification then
refuted liveness-only retry as sufficient. The final loop tolerates STOP/255 notifications
while ps reports the publisher present, under the existing 15-second bound, and reads its
EXIT-trap status after ps reports it gone. The final exit must remain 19; negative cases
exercise real publisher exits 18 and 255 and verify harness exit 22 with the matching diagnostic.
The regression also acquires the real sweep claim again after the publisher exits. A second
regression forces 255 after the publisher is gone, proving the final exit record is used.

Agent decision (2026-11-26, yolo): preserve publisher status with an EXIT-trap record and read it after ps reports the publisher gone, retrying STOP/255 while it remains present. Why: Ubuntu CI showed that a liveness-gated retry alone still loses the final status. Alternatives: retry every wait result without a status record (rejected: could lose the final exit or hide unrelated failures); skip the Ubuntu case (rejected: drops the regression coverage).

Sibling search: inspected shell waits in tests/ops-worktrees.test.mjs and the nearby owned-processes
and resident-cleanup helpers; no other STOP-only reap loop was found. Found work: none.

AC2's no-file-outside-tests restriction is applied to implementation changes: this task's explicitly
listed backlog file also records the mandatory hypothesis, evidence, marks and proposed closure.
AC3 remains pending locally and is discharged through final-head CI, per AGENTS.md.
Lesson: none (the violated invariant is captured by the regression).

## Ubuntu fix round 1

Final-head run 45790412799 on c206ea4d failed only the forced-255 regression with
`publisher wait exit 255`; existing contention and actual wrong-exit tests passed.
The initial liveness-only approach is therefore insufficient for the runner's zsh wait
notifications. Refined hypothesis: a transient 255 can also obscure the final child status.
Preserve the publisher's own exit through an EXIT trap and read it once ps confirms the
publisher is gone, rather than relying on zsh to retain the final wait notification. The
existing exit-19 assertion and actual exit-18/255 negative cases must still hold.
