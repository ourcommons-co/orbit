---
id: T-MWINU9DKL4C8
title: Diagnose and fix local Router report background ledger publication timeout
type: T
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOCDBYN0GZH
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The cold-report background worker publishes ledger-rows.json in the isolated fixture on the affected local macOS environment, with the 30-second bounded wait and the side-slot authority unchanged. Revised by the operator on 2026-11-22: the 2026-11-16 timeout did not reproduce (parent adbb8d9d, macOS arm64, Node v26.10.0: 14 of 14 report cases pass, and the cold case passes with the original directory watcher restored), so the fail-before, pass-after regression is replaced by this verified publication and the retained failure and fallback cases. Reopen if the timeout recurs."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "A failed background ledger subprocess produces an explicit unknown/error result rather than a silent publication timeout; the regression uses a temporary HOME and scratch project, with a stand-in only at the subprocess boundary."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok supplies the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/report-cache.mjs }
    - { kind: path, ref: lib/router/launch-ledger.mjs }
    - { kind: path, ref: ops/load.mjs }
    - { kind: path, ref: tests/router-report.test.mjs }
  outputs:
    - { kind: path, ref: lib/router/report-cache.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/router-report.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [lib/router/report-cache.mjs, lib/router/report.mjs, lib/router/launch-ledger.mjs, ops/load.mjs, tests/router-report.test.mjs]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

## Symptom and evidence

Found while validating T-MWIJUIRWORYB on 2026-11-16. The existing test
`AC3 cold reports return immediately; the background side-slot worker publishes rows and hourly throttle survives HEAD changes`
in tests/router-report.test.mjs:188 failed both in the affected selection and in a separate
`node --test tests/router-report.test.mjs` invocation. Its watcher reports `not published: .../.orbit/router/ledger-rows.json`
after 30 seconds. The other report cases passed. The task's output/template changes do not modify this path.
T-MWIJU21R062L already records the identical symptom on unchanged main on this machine.

## Investigation and scope

Reproduce first on the affected macOS environment and record the runtime version. Trace the detached worker in
lib/router/report-cache.mjs through `readLedger` and `ops/load.mjs run --priority side`, retaining its stderr and
slot evidence inside the fixture. Determine whether the cause lies in fixture process isolation, filesystem
notification, or background launch/publication. Root cause is not established; write one evidence-backed
hypothesis before changing code. Consult the routed design map after that hypothesis. Fix the smallest proven
cause without relaxing production slot ownership or replacing a bounded event wait with a guessed sleep.

## Tests that prove it

Keep the smallest reproducer next to the report tests and demonstrate that it fails on the parent revision.
Include a named subprocess-failure case that reports unknown/error instead of silently waiting. Use the shared
Ops fixtures, strip inherited ORBIT_* variables, and never touch the operator's HOME or running workers.
Search sibling background refresh callers after identifying the cause and mint separate work for unrelated fixes.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MWOCDBYN0GZH for ordering only (lane order). It needs none of that task's behaviour.


## Investigation (2026-11-21)

Parent: `adbb8d9d5d323e51889973672d4bb3d7f1497b3c`; macOS arm64, Node v26.10.0.
Before any implementation change:

- `node --test --test-name-pattern='cold reports' tests/router-report.test.mjs`: pass, 2.16 s.
- `node --test tests/router-report.test.mjs`: 14/14 pass, including cold publication in 2.38 s.
- A temporary copy restoring the original directory `watch` helper also passed (3.10 s).
  Its fixture ledger contained the expected rows and its private HOME's slot events recorded
  `acquired` then `released`, both `priority: side`, for the fixture backlog CLI.

Hypothesis before changes: the November 16 timeout may have been a missed directory notification,
not failed ledger publication. Commit `f9271bf157d0eb01066924f1e270a718b7aeec7f` already replaced
that watcher with `watchFile` and an immediate existence check. A timeout with a complete ledger
and released slot would confirm the notification explanation; a missing ledger or blocked/error
worker would refute it. Neither failure reproduces today, even with the old watcher. This remains
unconfirmed historical attribution, not a proven root cause or parent-red regression.


The diagnostic preload recorded each subprocess invocation, exit status and stderr in the temporary
fixture HOME; slot events were retained there too. The successful path was report-cache worker →
`readLedger`/`answerOf` → `ops/load.mjs run --priority side` → slot supervisor → fixture CLI, with
all exits zero and empty stderr. Evidence copies remain in the worktree's ignored
`.orbit/router-report-investigation/`; no operator HOME or live worker was changed.

Two additional named cases in `tests/router-report.test.mjs` exercise unchanged production code:

- `background ledger subprocess failure publishes unknown with its exit and stderr`: the CLI exits 9;
  the load wrapper also exits 9 with `fixture-background-ledger-failed` on stderr. The worker publishes
  `rows: null` and that diagnostic; the report shows unknown outcome/cost fields. One real side slot
  is acquired and released before publication.
- `cold reports publish launch-ledger fallback through real side slots after CLI USAGE`: the CLI exits
  2 with USAGE; the real launch-ledger subprocess then exits 0 and publishes the finished fixture run.
  Two side-slot acquire/release pairs precede publication.

Both cases pass on the parent runtime (1.79 s and 2.49 s without instrumentation). They protect
existing behavior, not a claimed fix. The 30-second bounded file wait and production slot ownership
are unchanged. `answerOf` already reports nonzero status/stderr, and `refreshLedger` already catches
that error and publishes an unknown ledger. No production-code defect was demonstrated.

Consulted the routed design map after the hypothesis: bounded observable waits, subprocess-only
stubs, avoiding speculative changes, and visible background failures informed the added coverage.
The PR records the exact queries and entry codes. Project-map results contained no fitting incident.

Sibling search: `lib/router/report.mjs` and `ops/router.mjs` share `ledgerForReport`; the direct
request path uses `readLedger`. No independent failure was proven, so no found-work task was minted.

Agent decision (2026-11-21, yolo): retain background failure/fallback coverage and route AC1's unresolved reproduction requirement without changing production code. Why: the parent and historical watcher both pass, so no evidence supports a runtime fix. Alternatives: attribute the incident to f9271bf1 and close it (rejected: historical causation is unconfirmed and no parent-red test exists); add worker supervision or relax the timeout (rejected: neither addresses a demonstrated cause).

AC1 remains unset: successful publication is verified, but the mandatory parent-failure evidence and
root-cause fix are not established. Operator disposition is needed: provide the original failing
conditions or explicitly revise the historical reproduction requirement. AC2 is covered by the new
failure test. AC3 remains unset locally and awaits final-head CI. The task is not proposed DONE.

## Closed as not reproducible (2026-11-22)

Operator decision (2026-11-22): close this task as "cannot reproduce" and revise AC1 to what was verified, rather
than keep it open to hunt for a reproducer. The operator approved this after the drain worker's route (class product,
"premise": AC1 asked for a failing parent regression that no run could produce).

- Evidence is the 2026-11-21 investigation above, landed in #1427 (merge d5341f79; final head 638c4e95, ci-ok run
  44904577707): the cold-publication case passes on this machine, with the current watcher and with the original
  directory watcher restored; a failed background subprocess publishes an explicit unknown result with its exit status
  and stderr; the CLI-USAGE fallback publishes through real side slots.
- Likely cause, unconfirmed: a missed directory notification. Commit f9271bf1 (2026-11-16, the day the timeout was
  reported) replaced that watcher with `watchFile` and an immediate existence check, which does not depend on a
  notification arriving.
- No production code changed under this task. Reopen it, or mint a new one citing it, if
  `not published: .../ledger-rows.json` recurs: keep the fixture HOME's slot events and the worker's stderr from that run.

