---
id: T-MVNS9A5ULKAS
title: PROGRAMS refresh PTY regression exhausts its shared deadline under load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The PROGRAMS refresh PTY regression completes its scroll, refresh, bottom-follow, shrink and Escape assertions when each preview update is delayed but still makes progress. Add a deterministic slow-update case that fails before the fix and passes after it, plus a stalled-producer case that still exits within a bounded deadline with useful diagnostics. Keep the real zsh/fzf path and its terminal-mode assertions."
    check:
      command: "node --test --test-name-pattern='PROGRAMS refresh' tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d6-a360-74b0-ac84-57e3aa100653, usage: { input: 108674, cache_read: 3982720, output: 18530 } }
---

Found while implementing EN-MVNNIBA3SJSV. The existing test `PROGRAMS refresh keeps a scrolled preview and follows
appended lines at the bottom` passed once in a complete file run (34.5 seconds), then failed in concurrent local
affected/file runs at 42–43 seconds. A focused reproduction with
`node --test --test-reporter=tap --test-name-pattern='PROGRAMS refresh keeps a scrolled preview' tests/ops-program-watch.test.mjs`
also failed after 41.9 seconds. Its traceback reaches `tests/helpers/program-scroll-pty.py:103` and `view` at line 81:
`preview did not reach expected position`. The captured screen showed generation 1 at lines 029–051, still in
the initial thirty single-row movements, before the refresh/bottom/shrink assertions.

The test replaces the detail producer with fixture lines, so dependency-label rendering is not on this path.
The helper establishes one 40-second deadline at startup and spends it across initialization, thirty awaited
scroll movements, refresh, paging to the bottom, following, shrinking and shutdown. The enclosing Node call
has a 45-second timeout. Hypothesis: accumulated process/preview latency consumes the shared budget despite
continued progress. Confirm with controlled per-update latency and elapsed-time/progress observations; refute
it if a specific key or update is lost while budget remains. Do not fix this by removing assertions or retries
that hide lost updates. Keep all waits and cleanup bounded.

Scope: tests/ops-program-watch.test.mjs and tests/helpers/program-scroll-pty.py, with production changes only
if the deterministic reproduction proves an actual viewport defect. Record the confirmed cause and evidence
before selecting the smallest fix. Search nearby PTY helpers for the same failure pattern and mint siblings
separately.

## Tests that prove it

- A named PROGRAMS refresh regression with deterministic slow but progressing preview updates, failing before
  the fix and passing after it; retain the end-to-end scroll/refresh/bottom/shrink and terminal-mode assertions.
- A named PROGRAMS refresh failure case whose producer never reaches the expected position; assert bounded
  failure, diagnostic progress/position information and child cleanup rather than a hang or false success.
- Run the full affected files locally and discharge suite-green through the final pull request's required CI.

## Investigation

Hypothesis (before the fix): `program-scroll-pty.py` spends a single startup-relative
40-second deadline across every awaited update. Fixed per-update latency can therefore
exhaust the budget while every movement succeeds. Confirm by delaying each real preview
update and recording increasing offsets/timestamps up to the shared deadline; refute if
one expected offset is missed while its own wait still has budget. The detail fixture
bypasses dependency-label rendering. No production change is justified without evidence
of a viewport defect.

Confirmed before selecting the fix on parent `904cab2a9981f22ffd23043735d7e8ae5ff7a777`:
`node --test --test-reporter=tap --test-name-pattern='PROGRAMS refresh survives deterministic slow' tests/ops-program-watch.test.mjs`
failed (exit 1) in 41.00 seconds with the original Python helper unchanged. Each unlocked
render/cached preview was delayed 1.4 seconds. The screen reached G1 lines 016–038;
producer observations reached offsets 15, 16, 17 at timestamps 1792961745045,
1792961746951, 1792961748961 ms, respectively. Every previous movement was acknowledged
(the loop sends its next key only after an exact position match); the next update was
still within its injected latency when the shared deadline expired at `view` line 81,
called by the thirty-movement loop at line 103. This confirms cumulative budget
exhaustion, with no evidence of a lost key or viewport defect.

Selected fix: give each awaited condition a fresh bounded deadline, also enforce a
separate overall cap, and give teardown its own short deadline. Preserve exact position,
refresh, follow, shrink and terminal-mode checks; do not resend keys or retry the test.
Add elapsed time, last successful position and expected/observed position diagnostics.

The stalled preview negative control also failed before the fix in 40.82 seconds
(command: `node --test --test-reporter=tap --test-name-pattern='PROGRAMS refresh reports a stalled' tests/ops-program-watch.test.mjs`).
After independent wait budgets, slow progress completed in 99.22 seconds with all
original assertions intact. The negative control then exposed an additional harness
cleanup defect: the shell was reaped but its stalled preview PID remained alive in
a separate process group (PPID 1). An independent code review reproduced the leak.
Failure cleanup now first gives fzf two seconds to handle one Escape and cancel its
own previews, then has a separate two-second SIGKILL/drain/reap fallback. Child PID
assertions remain strict and wait for observed termination under a two-second bound.
The outer Node cap is 190 seconds, beyond the 180-second scenario and teardown caps.

Sibling audit: minted T-MVOB8MOJ54IP for the BACKLOG driver's shared ten-second budget,
explicitly requiring a failing phased-latency reproduction before any fix. The
MERGE QUEUE timing symptom in `sibling-producer-pty.py` is already covered by
T-MVNS7WP4XXJD; no duplicate mint. `pty-run.py` has a single input handshake rather
than the repeated acknowledged-update pattern. The map's PROCEDURE-label validation
failure is already tracked by T-MVM8EKSDADNQ.

Agent decision (2026-10-26, yolo): use fixed per-condition deadlines plus a fixed overall cap and independent cleanup in the test helper. Why: controlled latency proved cumulative exhaustion while every prior position was acknowledged. Alternatives: increase only the shared timeout (rejected: delays genuine stall detection); reduce the thirty movements or resend keys (rejected: weakens coverage or hides lost updates).

Agent decision (2026-10-26, yolo): mint the BACKLOG sibling separately and retain the existing MERGE QUEUE task. Why: those helpers are outside this task and need their own controlled evidence. Alternatives: change all PTY deadlines here (rejected: expands scope without reproduction); duplicate the MERGE QUEUE task (rejected: existing T-MVNS7WP4XXJD already captures it).

Lesson: none. The violated wait/cleanup invariants are covered by regression tests.
