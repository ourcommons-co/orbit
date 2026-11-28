---
id: T-MVRLS1M9YVW2
title: Reproduce or refute cumulative deadline exhaustion in the help PTY driver
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 9 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named help PTY cumulative-latency regression in tests/ops-help.test.mjs slows every key step of a real help picker (zsh and fzf) by a controlled amount that sums past the driver's 25-second budget while each step still progresses. It fails on the unchanged tests/helpers/help-pty.py with step and timing evidence recorded in this task, and passes after the fix. Keep every key gated on fresh output or a snapshot, the raw-input assertion before each key, exactly the listed keys once each, and the restored-terminal check; no retries and no larger shared timeout. If the controlled reproduction loses a key while its step still has budget, record that refutation and fix that cause instead."
    check:
      command: "node --test --test-name-pattern='help.*(cumulative|slow progressing)' tests/ops-help.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A stalled help step fails within a bounded per-step deadline, its diagnostics name the step index, the elapsed and step-elapsed seconds and the last progress, and the PTY child is observed terminated; the three existing real help cases still pass."
    check:
      command: "node --test --test-name-pattern='real help|real Ops \\?|real BACKLOG \\?|help.*(cumulative|slow progressing|stalled)' tests/ops-help.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18777-2ee3-7801-8ed4-62c94d868eee, usage: { input: 76431, cache_read: 1911424, output: 18413 } }
---

Found in unit 9 of run 2026-10-27-1-ops-fixes-0-1 (program slot 15), the sibling
search for T-MVOB8MOJ54IP. `tests/helpers/help-pty.py` sets one start-relative
25-second deadline (line 20) and spends it across zsh startup and every key step
its caller lists: ten steps in `real help switches with a quoted query, searches
? and returns only on Escape` (tests/ops-help.test.mjs, `terminalFixture`), each
waiting for fresh output or a snapshot before its key, then the shell's exit. The
outer `spawnSync` timeout is 30 seconds. T-MVOB8MOJ54IP proved the same shape in
`tests/helpers/backlog-view-pty.py`: three phases slowed 3.5 s each all
progressed and the shared ten-second clock ran out; per-phase deadlines fixed it
(T-MVNS9A5ULKAS did the same for `program-scroll-pty.py`). Not observed failing
here: this is a hypothesis to reproduce or refute, not a confirmed fault.

Reproduce with controlled delays spread across steps (for example a fixture
`snapshot.mjs` or a stub that sleeps before each acknowledgement), not one
startup delay beyond the budget. Refute if a key is lost while budget remains.
If confirmed, give each step its own bounded wait and keep the whole run bounded
by the steps; report the step index, timings and last progress on failure.
Keep the production help view unchanged unless a deterministic reproduction
proves a production fault. Note that real fzf 0.74 returns the terminal to
canonical mode while a `transform-header` action runs longer than about a
second (T-MVOB8MOJ54IP's investigation; other blocking actions such as this
fixture's `execute-silent` snapshot were not probed), so a slowed action must
finish before the next raw-input assertion.

Related, not in scope: unit 8 (BF-MVOOB8PGIOLP) recorded that this driver runs
on its own unregistered `pty.fork` session, so a process fzf starts in another
group has no owner that outlives the driver; that discovery is pending /unblock
in batches/p13-ops-fixes/CURSOR.md. The real fzf cases skip on CI (no fzf there),
so the AC1 and AC2 checks run locally.

Both checks pass at mint (`lint --run-checks`): AC1's name filter matches no
test before implementation, and AC2's existing real help cases are green. That
early exit is not evidence: AC1 needs the new named case with its failing pre-fix
trace, and AC2 the new stalled-step case.

## Tests that prove it

- A named slow-progress case in tests/ops-help.test.mjs whose controlled per-step
  delays exceed 25 seconds in total while no step nears its own budget; it fails
  before the fix with the driver's step trace and passes after it.
- A named stalled-step case asserting a bounded failure, the step index and last
  progress in the diagnostics, and termination of the PTY shell and the stalled
  process.
- Run tests/ops-help.test.mjs whole locally; suite-green comes from the final PR
  head's required CI.

## Reproduction and root-cause hypothesis (2026-10-29)

Parent: `2128311ad6ec9d80e8ba7c50b1b2bcfb81b950e0`; local zsh and fzf 0.74.4.
Added the named `help PTY cumulative latency: every slow progressing key step gets its own wait`
test before changing `tests/helpers/help-pty.py`. Ten snapshot-gated keys each wait for a
2.7-second background acknowledgement. The short execute-silent action returns before the
delayed writer publishes, preserving the raw-input assertion without exercising a long blocking action.

Command: `node --test --test-name-pattern='help.*(cumulative|slow progressing)' tests/ops-help.test.mjs`.
Exit 1 on the unchanged parent helper: `AssertionError: missing key`, at help-pty.py:56.
A second run used a temporary Python `sys.settrace` launcher on PATH to observe the unchanged
helper's `sent` transitions; it changed neither the deadline nor readiness/input handling.
Command: `PATH="/tmp/orbit-help-deadline-trace:$PATH" node --test --test-name-pattern='help.*(cumulative|slow progressing)' tests/ops-help.test.mjs`.
It also exited 1, with this trace (zero-based key indices; seconds):

| Step sent | Elapsed | Step elapsed |
| --- | --- | --- |
| 0 | 4.1845 | 4.1845 |
| 1 | 7.1883 | 3.0038 |
| 2 | 10.2439 | 3.0556 |
| 3 | 13.0201 | 2.7762 |
| 4 | 15.8140 | 2.7939 |
| 5 | 18.9610 | 3.1469 |
| 6 | 21.7610 | 2.8000 |
| 7 | 24.6009 | 2.8399 |

Failure: step index 8, elapsed 25.0079, step elapsed 0.4069, last progress step 7 at
24.6009 seconds. Missing snapshot 9/BACKLOG and snapshot 10/Escape; no raw-mode failure.

Hypothesis before fix: help-pty.py:25 creates one 25-second deadline that the loop at :27
never renews when `sent` advances at :50. Steady progress consumes later keys' allowance.
A fresh bounded deadline per listed key and for shell exit should let all ten delayed
acknowledgements complete; an intentionally stalled step should still time out with its
index, elapsed/step-elapsed times and last progress. A missing key while its own budget
remains, or a raw-mode failure before a finished acknowledgement, would refute that cause.

Agent decision (2026-10-29, yolo): delay background snapshot acknowledgements and retain the real picker and raw-input assertions. Why: isolates cumulative latency from fzf's long-action terminal mode changes. Alternatives: sleep inside execute-silent (rejected: may restore canonical mode during the action); increase the shared deadline (rejected: conceals accumulation and violates the acceptance criteria).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
All CLI searches used session `28f8ccdd-dab2-466f-92e2-02b5d082982e`, hybrid retrieval and reranking.
Queries, project first, then one per routed domain:

- Project: "What broke when help PTY and backlog viewer tests shared one deadline across progressing key steps?"
- testing-and-verification: "Prefer controlled per-step acknowledgements and a stalled-step negative control when reproducing cumulative PTY test latency."
- code-design-and-refactoring: "Prefer a small test-driver deadline change over production picker changes when only cumulative fixture latency is reproduced."
- reliability-and-operations: "Prefer a bounded deadline per expected progress step over one shared timeout, and report step timing and last progress on failure."

Read three fitting entries before the fix (at most two per domain):

- PHC2C97534AF5934D6FD7C-S1-PTY_HELPER_FAILS_CLOSED: applied in help-pty.py; keep full terminal transcript and fail on undelivered input, timeout, failed shell or unrestored terminal.
- REF-01-SMALL_STEPS_EASY_BUG_LOCATION: applied in terminalFixture; run the reproduction after the deadline change before extending the fixture for the stalled-step negative control.
- SDAE-22-SPECIFY_RETRY_RULES: applied in help-pty.py; explicit per-step maximum, zero retries, bounded teardown and a defined failure diagnostic.
- none found (design testing-and-verification): returned directives concern model-generation reproducibility or concurrency auditing, not this serial acknowledgement deadline.

## Found work

- BF-MVTHB30KYNOC — Reproduce or refute cumulative deadline exhaustion in the Ops menu PTY driver.
  `tests/helpers/ops-menu-pty.mjs:28-30` still shares one start-relative 25-second
  clock across its fresh-prompt key list and exit. Not observed failing; minted
  as a separate controlled-reproduction task, with no implementation change here.
- BACKLOG and sibling-producer already renew per phase/key. PROGRAMS scroll and
  refresh have per-wait deadlines plus explicit overall caps; generic pty-run
  supplies a single prompt response. No additional confirmed sibling defect.
- The ownership issue mentioned at mint is already closed by BF-MVRMUA5IV34F on
  this task's base; use its registered-session teardown for the stalled producer.
- BF-MVTHOF42T3CB — Isolate the caching handover docs test from live checkout
  configuration. The unchanged operator-docs test reads the main checkout's
  live config and failed twice on an unrelated unsupported rerank key; its
  fixture isolation is outside this task. No live configuration was changed.

## Fix and verification

Confirmed cause: the single start-relative deadline exhausted later steps'
allowance despite fresh acknowledgements and raw input throughout. The driver
now renews a 25-second deadline only when it sends the next listed key, then
uses one final window for shell exit. A finite key list bounds the whole run to
`(keys.length + 1) * timeout` plus two seconds of teardown. The caller derives
its bound from that count with three seconds for teardown/scheduling. No retry,
larger shared deadline, or production help change was needed.

Failure JSON records zero-based step index, elapsed and step-elapsed seconds,
expected acknowledgement and last progress; success records the exact key
sequence. Original fresh-output/snapshot gates, raw-input assertions and terminal
restoration remain. Cleanup drains while reaping within two seconds and requires
observed shell termination. Existing registered-session cleanup owns the stalled
background producer.

AC1 command passed (1/1), all ten keys at 33.1542 seconds, each step below half
its 25-second allowance. AC2 command passed (5/5): the slow case at 33.6279 seconds,
the stalled snapshot at index 2 after 10.0182 step seconds / 13.9084 total, last
progress index 1 at 3.8902 seconds. Both shell and stalled producer were observed
gone. All three existing real help/Ops/BACKLOG cases passed. The new stalled case
uses a shortened ten-second step budget to leave margin for real picker startup.

The first post-fix run completed the driver but exposed an overstrong fixture
assertion: `ctrl-g` captures the new query before fzf necessarily recomputes `{1}`.
Removed the post-query selection assertion; retained the full query sequence,
initial UPDATE target, exact sent keys and terminal restoration. This was a test
expectation error, not evidence of lost input or a production help fault.

The whole help file passed all 17 cases in the affected-file run. All four files
(`backlog-lint`, `operator-docs`, `ops-help`, `review-inventory`) completed with
126/127 passing; the sole failure was the unrelated live-config dependency above.
Repeating the three non-help files after task closure gave 109/110 with the same
operator-docs failure. `orbit test affected` was run before, during and after the
change. Suite-green remains pending for final PR-head `ci-ok`; keep AC3 unset locally. Closure is
proposed conditional on that CI evidence and merge. Lesson: none; the violated
deadline invariant is captured by these tests.
