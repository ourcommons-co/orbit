---
id: BF-MV87RQJCY3XP
title: Make resident embedder death and timeout fixtures independent of scheduler delay
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled child startup and exit-observation delays reproduce the resident death fixture failure before the fix. The fixture deterministically distinguishes death, malformed response and timeout, preserving two starts on death, one start on malformed response or timeout, one warning and BM25 fallback across repeated queries, without simply increasing the timeout or skipping assertions.
    check:
      command: node --test --test-name-pattern='resident .* bounded' tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Hypothesis: the resident death fixture can hit its 300 ms timeout before observing the child's exit under shared-machine load, so it records one start instead of the expected two. Separate startup/death observation from timeout testing without weakening restart or fallback assertions.

Found while integrating PR #320 into EN-MV82KAM7R02C. A combined run of
`node --test tests/design-map.test.mjs tests/design-map-dev.test.mjs tests/design-map-mcp.test.mjs`
failed the existing "resident death is bounded and falls back once" assertion at
tests/design-map.test.mjs:1294: one start instead of two. The case took 2.9 seconds
on the shared machine; its per-request timeout is 300 ms. Other production changes
in this task concern prefixes, not process timeout/restart behavior.

Confirm or refute whether delayed exit observation causes the timeout path to win.
Use scratch projects and temporary HOME, stripping inherited ORBIT_* variables.
Add a named regression beside the resident tests with controlled scheduling; first
observe the failure before the fix. Exercise death, malformed response and timeout
separately, retain child cleanup and repeated-query fallback coverage, and inspect
siblings for the same timing assumption. Keep runtime deadlines bounded.

Agent decision (2026-10-15, yolo): mint a separate fixture investigation. Why: scheduler-dependent restart assertions are outside model selection. Alternatives: increase the timeout here (rejected: masks the race without proving it); weaken the restart count (rejected: loses required recovery coverage).

The immediate isolated full adapter rerun passed 126/126 tests unchanged (240.1 seconds),
including the death case. This supports a scheduling-sensitive fixture hypothesis but
does not prove the precise race; retain the controlled-reproduction requirement.

## Investigation

Root-cause hypothesis (before the fix): `ops/design_map_resident.mjs:53` starts the
300 ms request deadline before child startup or exit delivery completes. If that
deadline wins, `stop()` clears the current child, the later exit is ignored by
`fail()` (line 28), and the timeout error has no `died` flag, so line 57 does not
restart. The fixture at `tests/design-map.test.mjs:1284` incorrectly treats real
scheduler latency as a guarantee of which failure is exercised.

Confirmation test: separately delay startup work after receiving stdin and hold
actual ChildProcess exit delivery for 350 ms. With the original request clock,
the retained two-start assertion must fail with one start and a timeout warning.
A death warning and two starts in both runs would refute this hypothesis.

Confirmed on parent `9347d27` with the named regression added, before the fix:
`node --test --test-name-pattern='resident death remains bounded' tests/design-map.test.mjs`
reported 0 passes, 2 failures (startup: 924 ms; exit observation: 889 ms).
Both retained start-count assertions reported `1 !== 2` and
`design-map: embedding response timed out; using BM25 alone (run embed to refresh)`.
The second case holds an actual `ChildProcess` exit event, proving delayed exit
observation alone is sufficient. This demonstrates the race; it cannot prove
which scheduler delay occurred in the original shared-machine run.

Agent decision (2026-10-15, yolo): use a test-local request clock with real child processes and real bounded watchdogs. Why: deterministic event selection preserves production behavior and every restart/fallback assertion. Alternatives: enlarge the request timeout (rejected: still races the scheduler); fake the embedding worker (rejected: loses process restart and cleanup coverage).

The fixture fix freezes only request timers for death and malformed responses;
the timeout case waits for stdin receipt, advances to 299 ms (still pending),
then to 300 ms (fallback). Each case checks the warning cause, complete BM25
results for repeated and distinct queries, exact start counts, and PID cleanup.
The 350 ms startup/exit delays stay in the named regressions. All condition waits
have a real 10-second deadline; each case has a real 30-second test deadline.

## Sibling audit and found work

Inspected resident restart, Python streaming, caller signal cleanup, and MCP
hybrid tests in `tests/design-map*.test.mjs`. No other case shares the 300 ms
failure-mode selector. Healthy restart uses the default 60-second deadline;
Python startup uses 3 seconds, but does not assert a competing death path.
Cleanup observation has a separate assumption: MCP immediately probes a child
PID after its caller exits, and caller cleanup uses 50 fixed 10 ms polls.
Minted **BF-MV8969RUQ0T0 — Make resident cleanup fixtures wait for observed child
termination** with controlled reproduction and survivor-failure coverage required.
No production files or kind templates changed. Lesson: none (the violated
fixture invariant is captured by the named regressions).

## Verification

- AC1 command: 5/5 passed; both named regressions failed before the clock fix.
- Nearby resident/Python checks: 13/13 passed.
- AC2 `npm test`: exit 0, 1,999/1,999 passed, no skips or failures, 1,227.3 seconds
  on the shared machine. Full suite run once, after rebase onto `d3e1e46`.
- Independent review found no actionable issues and reran AC1 successfully.
