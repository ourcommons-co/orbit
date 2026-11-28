---
id: BF-MW24RPSAM9D2
title: Name the cause when the double-dispatch guard cannot run or the Ops menu's backlog pane has no snapshot
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-dispatch-path-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a guard command that fails with a message on stderr, the test 'a guard that cannot run names its cause in the dispatch refusal' in tests/ops-backlog.test.mjs passes: `_backlog_guard` still refuses, and its reason holds that message rather than only saying the guard could not run. It fails on the code before the fix."
    check:
      command: "grep -q 'a guard that cannot run names its cause in the dispatch refusal' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "With a failing rows refresh, and separately a failing live scan, the test 'the backlog pane names why its snapshot is unavailable' in tests/ops-backlog.test.mjs passes: `_backlog_pane` prints its unavailable line with the failing step's message and still returns non-zero. It fails on the code before the fix."
    check:
      command: "grep -q 'the backlog pane names why its snapshot is unavailable' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1d482-84b0-7150-a289-00498e47ba04, usage: { input: 56799, cache_read: 1098368, output: 5804 }, context_pct: 27.4 }
---

T-MW1AQK47VS1Z made a failed live scan name its cause in the dispatch refusal, through `<cache>/live.error`. Two
neighbours in ops/backlog.zsh still discard theirs, as read at 07e2b83e:

- `_backlog_guard` runs `backlog_view.mjs guard ... 2>/dev/null`, then prints "the double-dispatch guard could not run;
  retry once the scan works". A guard that cannot run, on a failed authoritative ledger read say, gives no cause, and
  retrying a scan may not be the fix.
- `_backlog_pane` runs `backlog_view.mjs rows --refresh ... >/dev/null 2>&1` and `_backlog_live ... >/dev/null 2>&1`, then
  prints "Backlog snapshot unavailable; waiting for a local refresh." The Ops menu pane cannot say why, and
  `<cache>/live.error` holds only the scan half; the rows refresh's error goes nowhere.

Keep both refusals' behaviour: the guard still refuses dispatch, and the pane still returns non-zero. The guard's reply
is one tab-separated line, so reduce a message to its last line, as `scanError` in ops/backlog_view.mjs does. Look for
further siblings in ops/backlog.zsh and list them as found work rather than widening this.

Tests: the two named cases in tests/ops-backlog.test.mjs, next to 'a failed live scan names its cause in the dispatch
refusal', each run once against the parent commit to see it fail.

Agent decision (2026-11-05, yolo): one task for both discoveries (mint slots 5 and 6). Why: the same pattern in the same file, one fix's shape and one test neighbourhood. Alternatives: two tasks (rejected: two pull requests and CI runs for a 2-point fix in adjacent functions); hold them for a brainstorm (rejected: both are concrete defects, and 44 slots remain).

## Reproduction and root cause

Before changing runtime code, ran `node --test --test-name-pattern='a guard that cannot run names|the backlog pane names why' tests/ops-backlog.test.mjs` against the parent implementation. Both named tests failed (including both rows/live pane subcases): actual output contained only the generic refusal/unavailable text.

Hypothesis: stderr redirection at ops/backlog.zsh:176 and :188-189 discards the guard/rows causes, while the pane never reads live.error. Capturing those messages should make the same tests pass without permitting dispatch or returning pane success; otherwise this hypothesis is refuted.

Confirmed: the same regression command passes after capturing stderr at the command boundary and reading live.error on scan failure. Diagnostics use their last nonempty line, with tabs flattened so the guard remains one TSV record. Both failing pane steps retain a non-zero result.

Agent decision (2026-11-13, yolo): capture diagnostics in shell and report both failing pane steps. Why: keeps existing scan ownership and failure contracts with no new persistent cache. Alternatives: add rows.error storage (rejected: unnecessary persistent state); stop after rows failure (rejected: changes the existing scan sequence).

## Found work

- BF-MWEUQWFZFIEG: Report backlog subscriber startup failures instead of silently losing refreshes. The subscribe launch in _task_select discards stderr and does not report startup failure.
- Other live-scan redirects feed the existing live.error mechanism; kill/wait redirects suppress expected cleanup races. No additional task for those.

Lesson: none (the violated diagnostic invariant is covered by regression tests).
