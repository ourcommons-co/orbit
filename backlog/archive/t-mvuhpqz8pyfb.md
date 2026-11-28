---
id: T-MVUHPQZ8PYFB
title: Bound leftover-trash cleanup fixture recovery without a hanging shell
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Controlled contention reproduces the two leftover-trash recovery fixture hangs on the parent; after the confirmed fix both commands return status 0 and preserve exactly-one-owner deletion, retry logging and malformed-owner refusal. Keep the existing 90-second outer bound unchanged."
    check:
      command: "rg -qF 'leftover trash recovery contention' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='leftover trash recovery contention|leftover trash run' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "A named stalled-handoff negative case ends with an actionable bounded failure, reaps fixture sweepers, preserves unowned trash, and never follows a malformed owner record."
    check:
      command: "rg -qF 'trash recovery stalled handoff' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='trash recovery stalled handoff' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The final PR head has a passing required ci-ok; record run id, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b78-1e7a-78d1-bf96-a0e6cd0bdf87, usage: { input: 88191, cache_read: 3279360, output: 23078 } }
---

Found in T-MVTYS1IBRLHL's concurrent affected run on 70cac95d.
`tests/ops-worktrees.test.mjs` cases "a leftover trash run has one owner during
concurrent recovery and delayed handoff" (line 850) and "a leftover trash run
logs failed deletes for retry and refuses malformed ownership" (line 883)
ran for 90916 and 91080 ms respectively, then failed `null !== 0` at lines 877
and 892. Their `fx.run` child hit the 90-second timeout. Only PATH allowance
comments changed. A focused rerun of the leftover-trash cases passed; these
two completed in 851 and 1071 ms. Related completed work: BF-MVT00578U4Y6.

Root-cause hypothesis to investigate: the fixture or recovery shell waits on a
sweeper/ownership handoff whose state changes under concurrent process churn,
or retains an inherited output pipe after the main shell has completed. Capture
child status/error, owner PID and state, release/deleting markers and open pipe
ownership to distinguish these causes. A timeout alone proves neither.
Reproduce with controlled handoff/exit ordering, not host saturation. Do not
raise the 90-second timeout, weaken ownership refusal, or delete real worktrees.
Scope: these cleanup fixtures and the confirmed immediate boundary; no broad
worktree cleanup redesign. Use a temporary HOME and scratch git repositories.

## Tests that prove it

- Add `leftover trash recovery contention` with controlled handoff and parent
  failure evidence, preserving exactly one deletion and the existing retry log.
- Add `trash recovery stalled handoff` to verify bounded refusal and teardown
  while unrelated trash and malformed ownership stay untouched.
- Follow the bugfix template: reproduce first, localise, record a supported
  hypothesis, consult the routed design map before fixing, retain the regression,
  run focused/affected tests, and record nearby siblings as found work.

Mint checks require the new named regressions so an empty name-pattern match or
an isolated pass of the existing cases cannot discharge the reported boundary.

## Reproduction and hypothesis (2026-10-30)

Parent: `83d4a0def8cbfa58d972faa0c8eaa754a3c51850`. Added the named regressions and a
process observer before changing runtime code. The observer retains the 90,000 ms outer bound.
`node --test --test-name-pattern='trash recovery stalled handoff' tests/ops-worktrees.test.mjs`
failed after 90,918 ms: `ETIMEDOUT`, phase `claim`, final status null / SIGTERM. Before
teardown the caller was alive (`SNs`) and its publisher was stopped (`TN`); the final owner
record was absent, `.pid.next` contained the stopped publisher PID, and release/deleting
markers were absent. lsof showed the publisher's stdout/stderr were regular fixture files,
while the still-running caller held the output sockets. This is a lock wait, not an exited
shell whose descendant retains its output pipe.

Localisation: `ops/agents.zsh:1302` waits indefinitely in `zsystem flock`; the stopped
publisher holds that lock during the atomic owner publication at line 1318. It cannot reach
the `always` unlock while stopped. The named contention case also failed its first deletion
scenario at 91,258 ms; its retry scenario is being measured against the same parent.

Supported hypothesis, recorded before the fix: a delayed/failed publisher can hold the shared
claim lock indefinitely, and recovery has no refusal deadline. Bound only recovery's claim
acquisition and log a retry instruction. Confirmation requires refusal while the lock remains
held, then successful recovery after the publisher exits, preserving single-owner deletion,
retry logging and malformed-owner refusal. Refutation would be a wait after claim acquisition
or an exited caller with retained output pipes. This controlled failure establishes the immediate
boundary; the historical runs did not capture enough state to prove they had this exact cause.
The background-priority starvation hypothesis remains unproven; do not change priority policy.

The completed contention run failed both scenarios: 91,258 ms for the one-owner case and
90,965 ms for the retry case (`node --test --test-name-pattern='leftover trash recovery contention'
tests/ops-worktrees.test.mjs`, exit 1). Both reported `ETIMEDOUT` in `claim`, with a live
caller and stopped publisher, absent final owner, and the publisher PID in `.pid.next`.
The observer-only baseline (`--test-name-pattern='leftover trash run'`) passed all three
original cases before the runtime fix.

## Fix and retained evidence

`_wt_sweep_trash` now gives the existing lock acquisition two seconds (50 ms polling),
returns 1 on refusal, and logs the run plus a retry instruction. The atomic claim, live-owner
refusal, delayed-handoff check, per-item deletion/retry log and nice/taskpolicy/ionice policy
are unchanged. No foreground cleanup redesign or automatic retry loop was added.

The shared test observer captures exit separately from pipe closure, the child error/signal,
owner records, owned process states, handoff/release/deleting markers and lsof's output (or
its failure). Its finally block ends and reaps the fixture group before returning to folder
teardown. The stopped publisher is resumed only after the recovery call refuses; it exits
19 deliberately, and the driver reaps that actual exit before retrying. zsh may first report
its earlier STOP notification (145 on macOS); the driver explicitly waits past that notification.
The original tests keep their one-delete/count and retry assertions. New cases cover both
controlled contention scenarios, bounded stalled refusal, and symlinked owner-record refusal.

T-MVUHIBY1GBD8 is closed in this same change. Its additional evidence was repeated parent
`dfbba20f1f0a640ff3ddfc405d1010488cfd8d0c` failures at concurrency 8/12 (61 candidates,
observed load 126), with a concurrency-4 baseline passing. That supports investigating
scheduling but does not prove background-priority starvation. Both of its required named
regressions are retained alongside this task's names; their checks cover the same controlled
claim failure and reaped teardown. Suite-green remains conditional on the final PR head's CI.

## Agent decisions

Agent decision (2026-10-30, yolo): bound recovery's existing claim lock to two seconds and retain production deletion priority. Why: the stopped publisher reproduces an indefinite claim wait, and refusal preserves unclaimed trash for a later invocation. Alternatives: only neutralize background priority in the fixtures (rejected: priority starvation was not demonstrated and the confirmed lock wait remains); redesign cleanup ownership or automatically break the lock (rejected: broader scope and unsafe for a live owner).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (CLI, session 3f64e4cc-712a-4bfe-82b8-5aca01397578; project first, then one per domain):
- project: "What broke when wt-trash recovery in ops/agents.zsh waited for an interrupted owner publication?"
- testing-and-verification: "Prefer controlled process handoff and observed lock ownership over host saturation when reproducing cleanup hangs."
- code-design-and-refactoring: "Prefer a bounded acquisition at the existing recovery lock over redesigning cleanup ownership when a stalled publisher blocks recovery."
- reliability-and-operations: "Prefer bounded lock refusal with a retry diagnostic over waiting indefinitely when a cleanup owner stalls."
- PH882303D25C89E8C82A50-S1-ZSHFIXTURE_ENOTEMPTY_ORPHANED_WRITER: applied: recovery observer ends its owned group and verifies reaping before fixture removal.
- ASPH-S005-CHAOS_ENGINEERING_HYPOTHESIS_LOOP: applied: measured passing baseline, observed STOP barrier, parent timeout diagnostics and post-fix retry outcomes.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: bounded the existing recovery acquisition without replacing the ownership protocol.
- SDAE-22-SPECIFY_RETRY_RULES: applied: one two-second claim attempt, explicit refusal and retry instruction; a later invocation rechecks ownership.

## Found work

- BF-MVULJC6PXPT1 — Bound foreground wt-clean publication when the trash claim lock stalls (DEFERRED).
  `_wt_clean` still takes the same lock without a timeout; source-inspection sibling, not observed red in CI.
  It is deferred under the operator's test-reliability cutoff. Other nearby menu locks were inspected;
  no additional failure was demonstrated, and they are outside this cleanup boundary.

Lesson: none. The violated bounded-recovery and process-lifetime invariants are retained as tests.

## CI integration correction

Run 41016719555 on 4f067d801518bcdfdadae6ec4283dad0bc65fb2e passed the recovery
regressions but failed R16's new test-module import inventory on Ubuntu and macOS. That
guard landed on main after the task's parent, so the initial 844-test local affected run
did not include it. After merging current main, its named check reproduced the missing
`tests/helpers/trash-recovery.mjs: tests/ops-worktrees.test.mjs` row locally. Added the
helper's row and the newly used teardown helpers' transitive coverage rows in
`tests/fixtures/review-coverage-extra/trash-recovery.json`. No recovery code changed.
