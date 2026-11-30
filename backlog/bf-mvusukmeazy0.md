---
id: BF-MVUSUKMEAZY0
title: Replace help PTY teardown elapsed ceiling with process-exit evidence
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: tests/ops-help.test.mjs }
    - { kind: path, ref: tests/no-clock-coordination.test.mjs }
  outputs:
    - { kind: path, ref: tests/ops-help.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/no-clock-coordination.test.mjs, ac: [AC2] }
  effects:
    writes:
      - tests/ops-help.test.mjs
      - tests/no-clock-coordination.test.mjs
      - backlog/bf-mvusukmeazy0.md
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Help PTY teardown proves the preview writer exits, scratch stays deleted and the unrelated sentinel lives on ordinary return, driver timeout, caller cancellation and failed ownership query, without its measured ms ceiling. Keep driver and caller deadlines unchanged.
    check:
      command: "! grep -Eq 'ms < 8000' tests/ops-help.test.mjs && node --test --test-name-pattern='help PTY teardown' tests/ops-help.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: A named R4 regression rejects the actual help teardown ms expression with file/line diagnostics, fails on the parent guard and retains lower-bound, progress-ordering, controlled-value and readiness-poll acceptance cases; keep the scope lexical.
    check:
      command: "grep -q 'R4: help PTY teardown elapsed ceiling is rejected' tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cbc-b34b-7770-8ad8-fa32d0cde57e, usage: { input: 55702, cache_read: 707584, output: 3989 }, context_pct: 14.4 }
---

## Review note (2026-11-27, checked at the head after #1584)

Routing fields only. The spec had no capabilities and said `complexity: small`. Small is reserved for a task
whose every check is one plain `node --test` of a test file, which a cheap worker can prove offline; AC1 here
also greps the source. It is now `complexity: ordinary` with `node-tests` and a standard tier hint.

Both non-suite checks fail today.

Found during BF-MVUJN80Y4JMV's sibling search on parent 273e5118: tests/ops-help.test.mjs:402-405
records Date.now() around teardown hooks, then asserts `ms < 8000`. A descheduled observer can exceed
that ceiling after correct process cleanup. This is a source finding, not a failure observed red in CI.
The operator's 2026-10-30 cutoff therefore defers it.

BF-MVUHSYK6M9BF is already archived and covered event/failure elapsed properties, not this alias.
BF-MVUJN80Y4JMV covers only BACKLOG and Ops menu aliases. Its deliberately lexical R4 extension limits
the ambiguous ms names to those two files. No open task owns this help teardown ceiling; backlog/archive
and git-log searches found only the landed help cleanup implementation BF-MVRMUA5IV34F.

## Tests that prove it

First add `R4: help PTY teardown elapsed ceiling is rejected` using the actual `ms < 8000` expression
and tests/ops-help.test.mjs as clockHits input. Run against the parent guard and record the missing
file/line diagnostic. Extend only the known-file alias scope; no data-flow rewrite. Retain acceptance
cases proving controlled values in other files and bounded readiness polls are not elapsed ceilings.
Run all help PTY teardown cases, including the ownership-query failure: cleanup must refuse to delete
scratch when inspection fails and must still detect a surviving writer or killed unrelated sentinel.

## How

Follow the bugfix template: reproduce first, record one hypothesis and its evidence, consult routed design
domains, remove only the reported ceiling and unused measurement, rerun regression and affected files,
search siblings without expanding scope, and record the confirmed cause. Keep production, driver/caller
deadlines, ownership checks, no-survivor and sentinel assertions unchanged. Suite-green comes from the
final PR head's ci-ok.

Agent decision (2026-10-30, yolo): return this cutoff-deferred row to TODO for the overnight lanes. Why: the main Codex queue is empty and the operator asked to clear as much backlog as possible overnight; the cutoff existed to keep siblings from crowding out priority work, which is now done. Alternatives: leave it DEFERRED (rejected: lanes would idle overnight); un-defer every DEFERRED row including CH-MV9F0FMXJBYP (rejected: that row was deferred on 2026-10-15 for its own reason, not the cutoff).

## Verified spec scope (2026-11-16)

The proposed writes are limited to helpTeardownCase in tests/ops-help.test.mjs and the lexical PTY_MS_FILES guard and regression in tests/no-clock-coordination.test.mjs. Existing writer-exit, scratch-deletion and sentinel assertions establish the replacement evidence; production cleanup and the PTY driver remain inputs, not writes.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Investigation (2026-12-01)

Hypothesis: helpTeardownCase measures observer wall time around correct cleanup, so scheduling delays can violate its 8000 ms ceiling independently of process exit. The lexical guard misses that assertion because PTY_MS_FILES omits tests/ops-help.test.mjs. Confirmation: a regression feeding the actual assertion at line 405 produces no diagnostic before extending that set; afterward it reports the file and line, and the teardown tests pass with process-state evidence only. A diagnostic from the unchanged guard would refute the guard-gap hypothesis.

Reproduction on parent db37f7970cde41b023e938ccaee3c75485bce9a3, before implementation: `node --test --test-name-pattern='R4: help PTY teardown elapsed ceiling is rejected' tests/no-clock-coordination.test.mjs` exited 1, actual `[]`, expected `tests/ops-help.test.mjs:405: upper bound on a real elapsed time`. Localized to PTY_MS_FILES at tests/no-clock-coordination.test.mjs:77 and the measurement/assertion at tests/ops-help.test.mjs:402-405. Consulted docs/research/test-reliability.md R4; docs/DESIGN-MAP.md confirms routed design retrieval is retired.

Scope characterization update: tests/ops-help.test.mjs has no failed-ownership-query test (only its fixture comment at line 161). Add a help PTY teardown case alongside helpTeardownCase, reusing the established injection from tests/ops-menu-pty-teardown.test.mjs:215-244, to prove AC1's failure path directly. All writes remain within the three specified paths; production and driver are unchanged.

Agent decision (2026-12-01, yolo): add direct help ownership-query failure coverage using the existing Ops fixture injection pattern. Why: AC1 requires scratch retention on inspection failure and the help file previously only documented it. Alternatives: rely solely on Ops fixture coverage (rejected: it does not execute help's cleanup closure); add a production injection API (rejected: unnecessary scope expansion).

## Confirmed cause and verification

The unchanged guard omitted help from its known-file alias set, and the teardown assertion measured scheduler-dependent wall time rather than cleanup success. Adding only that path makes the actual assertion report its original file/line. Removing the measurement and ceiling leaves writer-exit, scratch-deletion, sentinel and all driver/caller deadlines unchanged. The added failure case proves scratch survives a failed ownership query and a later successful cleanup still ends the writer and preserves the sentinel.

AC1 command passed: all five help PTY teardown cases executed, none skipped. AC2 command passed: all 37 guard tests passed, including the previously failing regression and acceptance cases. Sibling search across help, Ops menu, BACKLOG and the help PTY driver found no remaining `ms < 8000` or `teardown is bounded` outside guard fixtures; nearby elapsed lower bounds and measurements are not ceilings. No found work minted. AC3 remains pending final-head ci-ok; no local full suite was run. Proposed task closure is conditional on that CI result and merge.
