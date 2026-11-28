---
id: BF-MVSUJ8QNOGZA
title: Keep the worktree picker ctrl-r refresh test passing under host load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "'worktree picker refresh: ctrl-r cannot replace a pending producer and works again after publication' in tests/ops-ui.test.mjs passes three runs in a row on a host whose load average is at least 30, and still fails when the picker lets a manual ctrl-r wait for the idle gate (the regression its 2900 ms bound was written to catch, from 52e43777). Its assertion message names the measured gap between the second producer's completion and the third's start."
    check:
      command: "for i in 1 2 3; do node --test --test-name-pattern 'worktree picker refresh: ctrl-r cannot replace a pending producer' tests/ops-ui.test.mjs || exit 1; done"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 6.573097, session: e9bd9912-0ae0-42af-9c50-372d78b4352c, usage: { input: 1292, cache_creation: 141644, cache_read: 5454586, output: 47273 } }
---

The PTY test 'worktree picker refresh: ctrl-r cannot replace a pending producer and works again after publication'
(tests/ops-ui.test.mjs, near line 3159) asserts `trace[4].at - trace[3].at < 2900`: a manual ctrl-r reloads before
the idle gate opens again. The producer order it checks first (`started`/`completed` for generations 0, 1 and 2)
holds, but that wall-clock bound does not.

Evidence (2026-10-29, macOS, load average 38–40): it failed four runs out of four, about 12 s each, with
"manual ctrl-r reloads before the idle gate opens again". Two of those were the test on its own. It failed the same
way with ops/fzf_style.sh at main's b68bf7e8, so the change in flight then (BF-MVSRDMHZEF4E) did not cause it. Whether
CI's Ubuntu shards also miss the bound was not checked.

Fix shape: measure what the gap is under load and what it is when the picker waits for the idle gate, then assert
the property rather than a wall-clock number. For example, the third producer starts before the idle gate's own
trace event, or the bound derives from the gate's interval. Put the measured gap in the assertion message whatever
the fix.

## Cause

The assertion `trace[4].at - trace[3].at < 2900` compared process-spawn latency to the gate's interval. Between the
second producer's completion and the third's start the fixture spawns the load binding's readiness transform (a Node
process), the PTY driver observes the header and sends ctrl-r, and fzf's reload-sync spawns zsh (sourcing agents.zsh),
the sh git wrapper and another Node process. Every one of those scales with host load, while the idle gate itself never
ticks in that window: the production ctrl-r binding unbinds `every()` before its reload-sync runs.

Evidence (2026-11-03, macOS, 8 cores): with the old assertion the gap measured 2124, 2478 and 2292 ms at load average
70 to 76 and 4542 ms at 79 with 24 extra CPU-bound processes (the reported failure). The gate trace added by this fix
shows the idle clock climbing 0, 1, 2, 3 only before the automatic generation 1, and no gate tick between generation 1's
completion and generation 2's start. With ctrl-r made to wait for the gate (the fixture's `gatedManualRefresh`, and a
temporary `--bind="ctrl-r:rebind(every(...))"` in ops/agents.zsh), a gate tick at idle 3 precedes generation 2 by the
spawn latency and the new assertion fails with the gap in its message (3910 and 3777 ms).

The fix asserts the property, not the number: the third producer starts before any gate tick that follows the second
completion. Both events are spawned under the same load, so their order holds when a fixed bound does not. The measured
gap stays in the assertion message and in a diagnostic. Under 40 extra CPU-bound processes the test passed with gaps
of 3456, 3041 and 2568 ms, two of which the old bound would have failed.

## Agent decisions

Agent decision (2026-11-03, yolo): assert event order against a gate tick trace written by the fixture's fzf wrapper, and add a negative-control test through a `gatedManualRefresh` fixture option. Why: the order of two events spawned under the same load is load-independent, and the negative control keeps the regression it guards (52e43777) checked without hand-editing the picker. Alternatives: derive the bound from the gate interval, measured from the ctrl-r keystroke (rejected: still a wall-clock ceiling on spawn latency, which the no-clock-coordination rule refuses and load still exceeds); widen the bound to the PTY phase budget (rejected: a gated ctrl-r would then pass, since the gate opens 3 s after the keystroke and the publication phase allows 10).
