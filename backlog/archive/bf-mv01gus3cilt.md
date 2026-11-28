---
id: BF-MV01GUS3CILT
title: Investigate intermittent Ops UI timing and input-drain test failures under load
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Reproduce and identify the synchronization or timing cause of the
      completion-toast and input-drain failures under controlled load. Add a
      deterministic regression that fails before the fix; preserve immediate
      success return, correct elapsed-second reporting and complete key draining
      without merely increasing time budgets or skipping assertions.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The full suite passes, and the affected PTY tests pass repeatedly under
      the load or controlled fixture that previously reproduced the failure.
      Record the environment and repetitions.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
---

Found while validating EN-MUZ4ALB2RK16 (PR #144) on macOS with Node 26.10.0. The initial local full suite passed 1,349/1,349. After merging the independently landed launcher-exit fix from PR #143, a second full local run passed 1,349/1,352 and failed three unchanged tests in tests/ops-ui.test.mjs:

- Line 688: completion toast success should return at once; observed 1.113766 seconds exceeded its assertion.
- Line 707: elapsed-time test observed a 1s toast where 0s was expected; its failure reported the parsed start as undefined.
- Line 853: arrow keys around successful/failed actions left escape bytes and an undrained sequence in the PTY.

The second full run took about 780 seconds versus 371 seconds initially, consistent with contention but not proof of the cause. No Ops UI implementation or test changed in that task. The combined revision passed macOS and Linux CI in run 37844103322. An isolated rerun of all four matching tests passed:

`node --test --test-name-pattern='completion toast:|no stray input: an arrow key' tests/ops-ui.test.mjs`

Inspect readiness synchronization and injected key timing before changing production behavior. Do not hide a real input leak, remove assertions or blindly widen wall-clock limits. Distinguish scheduler delay, fixture parsing and an actual terminal-draining race using controlled evidence.

Agent decision (2026-10-09, yolo): mint a separate investigation after the Jev PR passed CI and merged. Why: the repeated local timing/input failures are outside the experiment's scope, and passing isolated tests does not explain them. Alternatives: ignore the intermittent failures; expand the Jev change into unrelated terminal code.

Agent decision (2026-10-10, yolo): fix the PTY fixture and timing assertions; retain the production toast and drain implementation. Why: controlled delays reproduce all three failures without a production defect, and readiness-gated complete arrows drain correctly. Alternatives: widen wall-clock limits, add production drain delays, or leave the flaky tests unchanged.

## Investigation evidence

Environment: macOS 26.3 (25D125), Darwin arm64, Node v26.3.0, zsh 5.9, Python 3.15.0. This differs from the originally reported Node v26.10.0; no claim that the original machine's exact scheduling was recovered.

Before changes, the four matching tests passed. Controlled delays inserted only into the PTY fixture then reproduced the failures:

- A `node() { sleep 0.3; command node "$@"; }` wrapper after sourcing the shell delayed each real logging process. The success assertion failed at 1.166839 seconds while the toast correctly reported 0s. The end-to-end timer included three logging-process starts; it did not isolate an intentional toast wait.
- Increasing that wrapper delay to 1.1 seconds made the elapsed test report 2s, correctly including time spent inside `_ops_run`. A `sleep 0.5` action is not guaranteed to complete the entire runner within one second. Its diagnostic also said `started undefined`: the start-record regex ended after the label, although records now include action/project/main identity columns.
- A three-second delay after sourcing the shell, before the arrow scenario, sent the old absolute-time keys into the wrong phases. `LEFT2` and `LEFT3` contained ESC and the undrained control was also wrong. This reproduces the observed symptom with the production drain unchanged. It demonstrates a fixture scheduling error, not evidence of an arrow already queued at the drain escaping it.

The fixture now sends keys relative to fresh readiness output and acknowledges complete writes with per-key files. Actions remain open until their intended key is queued; probes cannot receive a later scenario's scheduled key. Normal terminal settings are retained. Missing prompts/undelivered keys, deadlines and nonzero child exits fail with the transcript, rather than returning partial output as success. The deadline remains 25 seconds.

Toast tests trace actual blocking reads and sleeps, and verify success/cancellation/not-performed return without input while failure consumes its prompted key and preserves exit 1. Elapsed tests disable only zsh's two datetime parameter features, retain `strftime`, and advance a fixture clock at tty restoration: 123.75 → 124.25 gives 0s, → 125.749 gives 1s, → 125.75 gives 2s. Both toast and identity-bearing activity records are checked. These literal cases detect whole-second subtraction, rounding and a hard-coded zero without relying on scheduler speed.

Regression evidence: the new missing-prompt and failed-child cases each failed against the old harness with “Missing expected exception”, then passed with the fix. Mutation checks also failed as intended: inserting a 0.01s toast sleep, disabling `_ops_drain`, and replacing fractional elapsed subtraction with whole-second subtraction. The undrained arrow control remains and observes `[C`.

Controlled verification command (the two variables affect only this test fixture):

```sh
OPS_UI_TEST_START_DELAY=3 OPS_UI_TEST_NODE_DELAY=1.1 node --test --test-name-pattern='R2: PTY|completion toast:|no stray input: an arrow key' tests/ops-ui.test.mjs
```

Verification on the final test implementation: `node --test tests/ops-ui.test.mjs` passed 71/71 (exit 0). The controlled command above passed five consecutive repetitions, 10/10 each (50/50), while the repository suite also ran. Independent code review reported no findings and passed the same 10 tests without injected delays. The initial broader run caught an accidentally removed `num` helper in the preview-cache test; it was restored before these final checks.

AC2: `npm test` passed 1,371/1,371 (exit 0, 476.35 seconds), completed 2026-10-11. No tests skipped. No production files or kind templates changed.
