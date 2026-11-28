---
id: T-MVUNJDC73X7B
title: Settle the seedling landing consent-hangup test's status race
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
    text: "A hangup at the seedling landing consent prompt always records landing state `declined` before the test observes it: a controlled regression that delays the hangup handler's status write reproduces the CI failure (state `landing` where `declined` is expected) on the parent, and after the fix tests/seedling-land.test.mjs 'AC3 consent hangup' waits on the recorded outcome, not on the tab closing, and passes. Production keeps consent in the foreground and never lands on a hangup."
    check:
      command: "node --test --test-name-pattern='consent hangup' tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The final PR head has a passing required ci-ok; record run id, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c35-b871-7d31-b1cc-aa7b7939affd, usage: { input: 71076, cache_read: 1233792, output: 8671 } }
---

**What is wrong.** PR #978 (T-MVUELNBCFJ6L) detached seedling landing from the tab. Its new test
`AC3 consent hangup: waiting declines; after yes each later step survives without merging`
(tests/seedling-land.test.mjs:382) failed on CI for an unrelated docs-only PR: PR #980's run 41018772805, Ubuntu
shard 2, head df6ed683, at line 387: `landingStatus(declined)?.state` was `'landing'`, expected `'declined'`
(181 ms). Shards 1 and 3 and macOS passed the same file; #978's own CI passed first time.

**Hypothesis to test first.** The test waits for the tab to close (`until(prompt.closed)`) and then reads the
status file once. If the status passes through `landing` before or during the consent prompt and the hangup path
writes `declined` after the tab's shell exits, a loaded runner can read the earlier state. Confirm by delaying the
hangup handler's write in a controlled fixture; refute if `declined` is written before the shell can exit. The fix
is in the test's wait (poll the recorded outcome with the file's existing `until`) unless the evidence shows
production can leave a declined landing recorded as `landing`, which would be a real bug to fix in
ops/seedling_land.mjs.

Found by the backlog close-out session while watching PR #980; the test-reliability cutoff (2026-10-30) keeps this
TODO because it turned a CI run red.

## Tests that prove it

- The consent-hangup case under a delayed status write, as its own named case next to the AC3 test.
- A failure mode: a hangup whose status write fails reports it and does not record `landing`.

## Investigation

Parent: `40e8aa5386824d925c7e5f383244aa1ac7f4a5a8`.
The initial status-observation hypothesis was refuted locally: intercepting the atomic rename of the
`declined` record and holding it at a fixture barrier kept the tab's inherited pipes open. Waiting for
`prompt.closed` timed out before releasing that write; the write does not normally outlive those pipes.

Root-cause hypothesis (before the fix): `ops/seedling_land.mjs:38` prints the consent prompt before
installing the SIGHUP listener at line 41. A hangup after visible output but before listener registration
can terminate the foreground process and permanently leave `landing`. A barrier immediately after
printing the prompt confirms this if the parent exits with `landing`; installing the listener first
should preserve the foreground decline and unchanged worktree under the identical interleaving.

Reproduction on the unchanged parent production code:
`node --test --test-name-pattern='consent hangup: prompt is protected' tests/seedling-land.test.mjs`
exited 1, with actual `landing`, expected `declined` (1,063 ms). The named regression pauses the prompt
write, sends the same process-group SIGHUP as AC3, and then releases the barrier.

The fix registers the existing handler before displaying the prompt, inside its cleanup scope. Consent
still runs in the foreground; only yes can start the worker. AC3 now polls the durable decline with
`until`. Separate named cases hold the declined rename behind a barrier, hang up at prompt publication,
and inject a failed declined rename. The failed write uses the existing error path to record `failed`
and name the consent error and recovery log, with no Git/GitHub side effects.

AC1 check passed: four consent-hangup cases, exit 0. The task's conditional production-fix path applies:
the delayed-status hypothesis was refuted, and the controlled prompt-publication regression reproduced
the exact CI assertion on the parent. No timing-only test fix can repair that permanently stale record.

Agent decision (2026-10-30, yolo): fix handler registration before prompt publication and retain the durable-outcome wait. Why: controlled fault injection refuted the read-race hypothesis and reproduced a production interruption gap. Alternatives: change only the test wait (rejected: the parent can exit permanently recorded as landing); detach consent with the landing worker (rejected: consent must remain in the foreground).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then one per domain; CLI searches used the dispatch's design-map session):
- Project: "what broke when seedling landing consent and SIGHUP handling changed"
- testing-and-verification: "Prefer controlled event barriers and recorded outcomes over timing assumptions when testing signal races"
- code-design-and-refactoring: "Prefer installing signal handlers before publishing readiness when reordering asynchronous initialization"
- reliability-and-operations: "Prefer durable failure outcomes and fail closed when consent is interrupted by a hangup"
- PHD6945D92FB8DECDF42E6-S1-BACKLOG_LANDING_CONSENT_EXPLICIT_PATHS: applied: preserve the existing foreground consent and scoped landing flow; hangup tests assert unchanged work and no GitHub calls.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: fixture barriers and bounded outcome polling in tests/seedling-land.test.mjs, with no completion sleeps.
- TF-07-RESPECT_DATA_DEPENDENCIES_WHEN_REORDERIN: not applicable: this deliberately changes observable initialization ordering to fix behavior, rather than a behavior-preserving tidying.
- MSEC-S001-PERSIST_AGENT_STATE: applied: regressions assert durable declined/failed status and the failure log after interruption.

## Found work

No new tasks. Searched adjacent tab-close/status waits and foreground readline/SIGHUP handlers. Detached-worker
cases already poll terminal status; other readline prompts do not share this durable landing record.
The previously recorded qualification-import exposure remains on T-MVULFARGQSIW; no duplicate minted.
The affected run also reproduced the existing shared-menu-reader exit flake; appended the local failure
and passing isolated recheck to T-MVUG9Z1SU8AG (then TODO), without changing its scope or status.
PR #986 concurrently resolved that task on main. Main integration retained both the additional pre-fix
observation and its upstream resolution in the archived task; no duplicate work was opened.

Lesson: none. The violated ordering invariant is covered by the new regression.
