---
id: BF-MVTFBPFS5XYS
title: Refresh stale latency calibration in the remaining Ops and MEMORY timing tests
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The remaining Ops pane, focus, lens and freshness timing cases and MEMORY lens/preview case distinguish changing host contention from an idle regression using independent controls near measurement. Retain their operator-set idle budgets, raw timings, output, no-Node and cache-fallback assertions. Named deterministic sibling timing calibration regressions fail before the fix and pass after it, including load rising and falling after calibration, a slow idle path and invalid or missing controls."
    check:
      command: >-
        rg -q '^test\(.*sibling timing calibration' tests/ops-latency.test.mjs &&
        rg -q '^test\(.*sibling timing calibration' tests/ops-memory-view.test.mjs &&
        node --test tests/ops-latency.test.mjs tests/ops-memory-view.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, with the final PR head's ci-ok run recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a8c-1466-7681-a289-bf06451487b5, usage: { input: 110737, cache_read: 2053120, output: 16830 } }
---

Found while fixing T-MVTBNKUGSER5. That task changes only BACKLOG row/map preview calibration.
The other tests/ops-latency.test.mjs cases still use the file-start SCALE from five Node starts,
possibly many seconds before the timed operation. tests/ops-memory-view.test.mjs:295–301 defines
an equivalent scale; line 387 captures it before several legacy baselines, lens checks and the later
preview assertion at line 424. A busy startup can hide a later idle regression, and an idle startup
can misclassify a later loaded measurement. This is the same stale-input pattern; no new natural
failure in these sibling cases has been established.

Reproduce with controlled timing samples or a gated subprocess first. Establish one hypothesis and
consult the routed design map before changing the tests. Reuse the independent-control technique
from T-MVTBNKUGSER5 where appropriate; the asynchronous PULL/UPDATE freshness test needs controls
that cover its own measurement interval, not blindly the synchronous preview helper. Keep all
operator budgets and functional assertions. Do not raise budgets, set OPS_LATENCY_SCALE or alter
runtime code merely to make the tests pass. Record before/after observations alone and beside
other affected tests, while keeping the deterministic regression independent of CI load.

Tests to add: named sibling timing calibration tests next to the relevant cases, covering a load
change after calibration in both directions and a genuine idle overrun; a missing, malformed or
failed control must be rejected, never interpreted as permission to weaken the budget. Keep real
subprocess measurement and output checks alongside those controlled cases.

Duplicate search: open backlog, archive and history of both timing test files. Related:
T-MVTBNKUGSER5 (BACKLOG preview), RS-MVPW6JO1HOOD (original budgets), EN-MVPY97X8S26W
(MEMORY cached paths). No hard dependency: the sibling change can be implemented independently.

Agent decision (2026-10-29, yolo): capture the remaining stale calibration sites as one bounded follow-up. Why: the assigned task covers only BACKLOG previews, while the same timing assumption exists in neighbouring cases. Alternatives: expand the current fix to every case (rejected: broadens the evidence and validation scope); leave the siblings untracked (rejected: preserves a known measurement defect without an owner).

## Reproduction and root-cause hypothesis (2026-10-30)

Parent: `1485336fac16bfda2201dd189bab6637b8b61ffb`. Before fixing anything, extracted the
parent's startup-only `max(1, ceil(initial / 100))` rule with explicit controlled initial
samples (no CI floor or environment override) into `siblingCalibration` in both test files.
`node --test --test-name-pattern='sibling timing calibration' tests/ops-latency.test.mjs tests/ops-memory-view.test.mjs`
failed all four named tests (exit 1): rising load after 78 ms calibration rejected 1.2×budget
beside 180 ms controls; falling load after 250 ms calibration accepted that same overrun
beside 78 ms controls. Real timed paths were still unchanged for the before measurements.

Hypothesis: tests/ops-latency.test.mjs:47–48 freezes SCALE before fixture setup, reused at
pane/focus/lens assertions and line 518's freshness allowance. tests/ops-memory-view.test.mjs:297–303
and 389 freeze the equivalent input before legacy baselines, lens checks and preview rendering.
The measurement interval can have different contention. Independent controls adjacent to each
synchronous sample, and nonblocking controls spanning each fetch-end-to-publication interval,
should follow those changes without normalizing a slow runtime against its own work.
Confirmation: controlled rising/falling load passes while idle overruns and invalid controls
are rejected. Refutation: a real overrun with idle contemporaneous controls requires investigating
the measured path rather than relaxing its budget. All operator budgets remain unchanged.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (CLI, hybrid/rerank; session a239a2c9-c1d6-41c7-9a57-b32b3c8e7ae7):
- project: "Why was Node-start calibration chosen for Ops and MEMORY timing tests and what broke when host load changed?"
- testing-and-verification: "Prefer deterministic load-change samples and independent contemporaneous controls over startup calibration for subprocess latency tests."
- code-design-and-refactoring: "Prefer a shared test-only calibration helper over duplicated timing policies or runtime changes when stale benchmark inputs cause failures."
- reliability-and-operations: "Prefer rejecting missing, malformed or failed controls and covering the entire asynchronous measurement interval over relaxing latency budgets."
- PHCFDBACA25D8BCF8453A7-S1-CACHE_PREVIEW_TIMING_FLAKE_UNDER_LOAD: applied: compare real measurements alone and beside affected tests; do not claim a runtime regression from loaded observations.
- SEAG-13B-CONTROL_NONDETERMINISM_SOURCES: applied: controlled samples and async gates make calibration regressions independent of scheduling.
- TF-12-WRAP_TEMPORAL_COUPLING_HELPER: applied: share the before-control/operation/after-control sequence between Ops and MEMORY.
- SEAG-11-FLAKY_TESTS_COST: applied: fix stale calibration with regressions instead of adding timing retries.

Agent decision (2026-10-30, yolo): reuse the BACKLOG paired-control policy in a shared test helper for all synchronous paths, with a separate asynchronous interval sampler for freshness. Why: every measurement needs current independent controls without blocking publication observation. Alternatives: recalibrate only once per case (rejected: later samples can still drift); reuse synchronous probes in the freshness polling loop (rejected: blocks the observer and contaminates the delay); retain CI floor or raise budgets (rejected: hides idle regressions).

## Cause confirmed and fix

The four initial controlled regressions fail under the extracted parent rule and pass under the shared
`tests/helpers/latency-calibration.mjs` policy. Ops pane/scroll/focus/lens and MEMORY lens/preview now use
independent controls before and after every measured operation; BACKLOG row/map previews use the same helper.
The faster neighbour sets each sample's scale. Raw medians and per-sample normalized medians both retain the
original strict 25/60 ms budgets. Startup samples, CI floors and overrides no longer supply evidence.

Freshness has its own asynchronous no-op controls, started before collection and finished after observation.
Only segments overlapping each row's fetch-end-to-observation interval count; each uses the faster neighbouring
control, and gaps without probes charge at the idle rate. A busy period before the fetch cannot subsidize an
idle publication delay. The inclusive 1000 ms allowance, cold/warm cache checks, overlapping fetch assertion
and legacy ordering comparison remain. Missing coverage, malformed samples and failed controls reject the
measurement. Controlled Promise gates verify the observer runs while a probe is pending and waits for its
final control; synthetic timelines verify load changes within the freshness interval as well as after startup.

No runtime changes or operator-budget increases. The no-Node shims, raw output comparisons, cache fallbacks,
legacy baselines, live-progress and read-only assertions remain. Search across tests for SCALE, NODE_START,
OPS_LATENCY_SCALE and startup scale found no additional sites outside these two files.

## Before/after observations

Real parent run, alone: `node --test tests/ops-latency.test.mjs tests/ops-memory-view.test.mjs`, 27/27 passed.
Parent beside neighbours: add `tests/ops-backlog.test.mjs tests/ops-worktrees.test.mjs`, 158/158 passed.
No new natural timing failure was observed. Parent startup controls were 63/63 ms (Ops/MEMORY) alone and
99/67 ms beside neighbours; the inherited CI floor supplied ×3 despite those idle-range startup measurements.
No OPS_LATENCY_SCALE was set. These are observations of a shared host, not speedup claims.

| Raw measurement (ms) | Parent alone | Parent beside neighbours | Fixed alone |
| --- | ---: | ---: | ---: |
| Ops pane medians (range across rows) | 8.3–17.6 | 9.1–32.6 | 9.1–18.5 |
| PROGRAMS scroll | 10.9 | 13.0 | 12.6 |
| Focus divider / action | 24.2 / 13.4 | 9.9 / 6.7 | 9.7 / 6.5 |
| BACKLOG tab / shift-tab | 9.9 / 9.5 | 20.5 / 19.8 | 9.8 / 10.4 |
| MEMORY tab / preview | 12.1 / 14.2 | 27.5 / 39.8 | 12.3 / 15.4 |
| Cold PULL / UPDATE after own fetch | 300 / 30 | 300 / 50 | 288.3 / 36.8 |
| Warm PULL after own fetch | 290 | 340 | 290.8 |

Fixed-alone exact AC1 check passed, 36/36 tests; contemporaneous controls were 61.7–66.3 ms,
so normalized medians/delays equalled raw values. The 12 named calibration tests pass without wall-clock
load assumptions. Environment/process safety, backlog lint and review inventory checks passed, 78/78.
Full-suite evidence remains pending the final PR head's required ci-ok; no local npm test run.

## Found work and lesson

Duplicate search covered open backlog, archive, and history of both timing test files, including
T-MVTBNKUGSER5, RS-MVPW6JO1HOOD and EN-MVPY97X8S26W. No additional found work.
Lesson: none. The violated invariant is now tested and the measurement policy is in docs/research/ops-latency.md.

Fixed beside neighbours plus backlog lint/review inventory:
`node --test tests/ops-latency.test.mjs tests/ops-memory-view.test.mjs tests/ops-backlog.test.mjs tests/ops-worktrees.test.mjs tests/backlog-lint.test.mjs tests/review-inventory.test.mjs`
passed 224/224. Ops pane medians were 10.6–34.7 ms; MEMORY's Ops pane had 130.0 ms controls,
raw 23.8 ms and normalized 15.4 ms. PROGRAMS scroll was 14.0 ms, focus divider/action 9.2/6.6 ms,
BACKLOG tab/shift-tab 9.4/9.7 ms, MEMORY tab/preview 14.8/16.7 ms. Cold PULL/UPDATE delays were
319.7/36.4 ms and warm PULL 295.7 ms, beside 67–70 ms controls (normalized equal to raw).
Other synchronous control medians were 64.2–81.4 ms. The docs checks passed 62/62.
