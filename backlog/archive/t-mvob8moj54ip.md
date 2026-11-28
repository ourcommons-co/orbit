---
id: T-MVOB8MOJ54IP
title: Reproduce and fix cumulative BACKLOG PTY deadline exhaustion
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named BACKLOG PTY cumulative-latency regression reproduces a shared-budget failure before the fix and passes after it, with controlled delays across readiness, opening and Escape that each make progress. Preserve real zsh/fzf, exactly one open key and one Escape, selected-file and terminal-mode assertions. Record timings and position/phase evidence before selecting a fix; do not use retries or a larger undifferentiated timeout."
    check:
      command: "node --test --test-name-pattern='BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A stalled BACKLOG phase fails within a bounded deadline with the expected phase and last progress in its diagnostics, and the PTY child is reaped; retain the existing negative-control and fragmented-output checks."
    check:
      command: "node --test --test-name-pattern='BACKLOG PTY|BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 9, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 834, cost_usd: 7.07, cycle_minutes: 38, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Found in the sibling audit for T-MVNS9A5ULKAS. `tests/helpers/backlog-view-pty.py`
sets one startup-relative ten-second deadline (line 24) for producer readiness,
opening the file, Escape, child exit and draining. Its caller is in
`tests/ops-ui.test.mjs` near `BACKLOG_PTY`. The PROGRAMS sibling demonstrated
cumulative exhaustion despite successful updates; the BACKLOG case remains a
hypothesis, not a confirmed viewport defect. Reproduce with controlled delays
spread across phases, not a single startup delay beyond the contract. Refute if
an event is lost while budget remains. Read the earlier investigation in
`backlog/archive/t-mv73dgn4b35j.md`: its eight delay probes passed and did not
justify resetting the clock after readiness.

Scope: this BACKLOG helper and its tests. Keep the production view unchanged
unless a deterministic reproduction proves a production fault. Preserve the
output-first and echo-unread negative controls, exactly one `o` and Escape,
raw-mode assertions, and bounded drain/reaping (BF-MVD9FJJZGLYK). Add a named
slow-progress case and a stalled-phase failure case with elapsed/phase evidence
and observed child termination. Run the full affected files locally; suite-green
comes from the final PR head's required CI.

Related: T-MVNS7WP4XXJD already covers the separate MERGE QUEUE reload timing
symptom in `sibling-producer-pty.py`; do not duplicate or broaden that work.
No prerequisite: the helpers are independent. AC1's name filter legitimately
matches no tests before implementation; an actual new named failing case and
its pre-fix trace are mandatory evidence, not the empty filter's exit status.
AC2 may pass early because existing refusal controls are already green.

## Investigation

Hypothesis (before the fix): `backlog-view-pty.py` spends one start-relative
deadline (line 25) across readiness, opening and Escape, so latency that keeps
progressing in every phase can exhaust it with no event lost. Confirm by
slowing each phase by a fixed amount that sums past ten seconds and recording
the phase timings; refute if an event is missing while its own phase still has
budget.

Confirmed before selecting the fix on parent `1beab3a3`, with the unchanged
helper: `node --test --test-name-pattern='BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs`
failed in 10.18 s. Each phase was slowed 3.5 s (fzf start, `open_file.mjs`
start, the return after fzf exits). The driver's events: raw mode at 3.61 s,
`o` at 4.11, Opened and viewer at 8.32, Escape at 8.32, fzf restored the
terminal at 8.44; the deadline expired at 10.0 in the Escape phase, with the
view's return still due 3.5 s after fzf's exit. Every phase finished within
4.3 s of its start, so no key or update was lost: the shared clock ran out.
The new stalled-Escape case also failed (no phase in the diagnostics).

Side observation: while a `transform-header` runs longer than about a second,
real fzf 0.74 itself returns the terminal to canonical mode and re-enters raw
mode when the command ends (a bare probe, `fzf --bind 'o:transform-header:sleep 3; echo hi'`:
raw 0.015 s, `o` 0.517, canonical 1.527, raw 3.529). That is fzf's own
behaviour, not a production fault; the driver asserts raw mode only after
Opened has rendered, which follows the return to raw.

Selected fix: `tests/helpers/backlog-view-pty.py` gives readiness, opening and
escape their own `BACKLOG_PTY_DEADLINE` (ten seconds), started when `o` and
Escape are sent; the run stays bounded by three phases plus one second of
teardown, and teardown still ends at the current phase's deadline. Failure
diagnostics add `phase`, `elapsed`, `phase_elapsed` and `last_progress` after
the existing `sent`/`opened`/`escaped` flags, and a reaped teardown prints a
`pty-cleanup` line with the child's pid. One `o`, one Escape, the raw-mode
assertions, the output-first and echo-unread hooks and the drain/reap loop are
unchanged; no production file changed. This differs from the approach
T-MV73DGN4B35J rejected: that one restarted the clock to explain a failure
whose cause was a terminal-mode clobber, while here every phase is shown to
progress and a stall still fails within one phase.

After the fix, the slow case passed in 11.7 s (escape complete at 11.55 s) and
the stalled-Escape case failed itself in the escape phase after its own ten
seconds, last progress fzf's terminal restore, with the shell and the stalled
process gone. All twelve `BACKLOG PTY` cases and both existing real-viewer
cases pass.

Agent decision (2026-10-28, yolo): per-phase deadlines with no separate overall cap. Why: the three phase windows already bound the run (three deadlines and one second of teardown), as in T-MVNS9A5ULKAS's per-wait deadlines, and the reproduction showed progress in every phase. Alternatives: raise the shared deadline (rejected: an undifferentiated timeout that also delays stall detection); add an explicit overall cap below thirty seconds (rejected: a second limit that could fail slow but progressing runs again for no extra bound).

Sibling search: `program-refresh-pty.py` already bounds each wait;
`sibling-producer-pty.py` is T-MVNS7WP4XXJD's; `pty-run.py` has one input
handshake; `help-pty.py` spends one 25-second deadline across every key step,
minted as T-MVRLS1M9YVW2.
