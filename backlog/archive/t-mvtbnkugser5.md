---
id: T-MVTBNKUGSER5
title: Investigate and fix BACKLOG map-preview latency budget overruns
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
    text: "The BACKLOG preview timing test retains its 60 ms idle budget and distinguishes a slow preview from host contention during the measurement, including load that changes after its initial calibration. A deterministic named 'preview timing calibration' regression fails on the old implementation and passes after the fix; invalid calibration samples are reported or rejected rather than silently weakening the budget. Record the reproduced cause and before/after preview timings."
    check:
      command: >-
        rg -q '^test\(.*preview timing calibration' tests/ops-latency.test.mjs &&
        node --test --test-name-pattern='preview timing calibration|BACKLOG row preview' tests/ops-latency.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes (the PR head's ci-ok run is the evidence, named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18741-57cd-7c11-9f04-4919ad93bf6a, usage: { input: 78452, cache_read: 1567360, output: 14951 } }
---

Found while validating BF-MVT00578U4Y6. The affected-test run failed the BACKLOG row-preview timing case, and a
targeted rerun while other tests were still running also failed at tests/ops-latency.test.mjs:265:
`a map preview takes 71.4 ms, over the 60 ms budget`. The rerun's Node-start calibration was 78 ms (scale 1),
its regular preview median was 26.4 ms, and its map-preview samples ranged from 42.3 to 148.9 ms (median 71.4).
The map's Node baseline was 189.2 ms. These timings are observations under contention, not proof of an idle UI
regression. The trash task changes neither the preview renderer nor this timing test.

Reproduce with `node --test --test-name-pattern='BACKLOG row preview' tests/ops-latency.test.mjs`, both alone and
beside other affected tests. Relevant code: tests/ops-latency.test.mjs:40–44 calibrates SCALE once from five Node
starts, then lines 238–265 measure shell previews later; ops/ops_view.sh serves the cached preview. First test
the hypothesis that the startup calibration does not represent host contention at the later shell measurement;
compare against an actual idle rendering regression before choosing a fix. Do not raise the 60 ms idle budget or
set OPS_LATENCY_SCALE merely to make the observed failure pass.

Tests to add: capture the confirmed cause as the named deterministic regression using controlled timing samples
or a gated subprocess, without relying on a busy CI runner to reproduce it. Include an invalid/missing timing
sample failure case. Retain the existing output, no-Node, cache fallback and raw timing assertions. Any change to
the runtime preview must still satisfy its idle budget. No changes to trash sweeping are in scope.

Related: RS-MVPW6JO1HOOD established the budgets; commit 414b1a88 added Node-start scaling. Neither is a
dependency. Duplicate search covered the open backlog, archive and history of tests/ops-latency.test.mjs.

Agent decision (2026-10-29, yolo): capture the repeated timing overrun separately while keeping the trash recovery fix scoped. Why: the failure occurs in an unchanged preview path and needs evidence distinguishing host load from rendering cost. Alternatives: increase the timing budget here (rejected: weakens the operator's idle performance requirement); ignore the repeated failure (rejected: loses the measured calibration mismatch).

## Reproduction and root-cause hypothesis (2026-10-29)

Parent: `4ac1096090cd4ffe28a73e94a1bf7f7f7d825d35`. Before the fix, isolated the parent's
startup-only scale expression unchanged into `previewCalibration` and added the named controlled-sample
regression in tests/ops-latency.test.mjs. Running
`node --test --test-name-pattern='preview timing calibration' tests/ops-latency.test.mjs` failed (exit 1):
`71.4 ms preview with 180 ms contemporaneous controls: contention after the 78 ms startup`.
The 180 ms controls are synthetic no-op Node timings, not the incident's 189.2 ms map-renderer baseline.

Root-cause hypothesis: tests/ops-latency.test.mjs:43–44 fixes SCALE from five Node starts before fixture setup;
lines 255 and 265 reuse it for both later preview measurements. Host contention can change in between, causing
false failures when it rises and masking slow idle previews when it falls. ops/ops_view.sh:519–524 only checks
cached width/lens and cats the saved preview for both paths. Independent no-op controls interleaved with each
preview should track contention without scaling by the renderer's own cost. Confirmation requires the controlled
load-change case to pass while the same 71.4 ms preview with idle controls still fails. Refutation would be
persistently over-budget previews beside idle controls, which would require investigating the runtime path.

Unmodified targeted runs alone passed with startup 154 ms / scale 2, row 85.3 ms, map 117.2 ms, and startup
274 ms / scale 3, row 67.1 ms, map 49.7 ms. These are not idle measurements: the shared host was already loaded.
No OPS_LATENCY_SCALE override was set. More measurements follow below.

## Cause confirmed and fix

The controlled reproduction fails on the extracted parent rule and passes on local paired controls; the same
71.4 ms preview is rejected with idle controls, even after a 250 ms startup. A slow preview under load still fails,
and changing load within the 25-sample series cannot lend one preview another preview's calibration. Invalid,
missing, sparse and non-positive samples fail explicitly, as do failed/signalled/missing control subprocesses.

Each real shell preview is now bracketed by independent no-op Node starts (the after-control is reused as the
next before-control). Its scale uses the faster neighbour, rounded up over the existing 100 ms idle reference,
minimum 1. The test retains the raw median budget assertion and also checks the median of per-sample normalized
times against 60 ms. CI's floor and OPS_LATENCY_SCALE do not override preview evidence. Every shell sample must
exit successfully; original output, no-Node, width, cache fallback and live-progress assertions remain. No runtime
preview or trash-sweeping code changed.

Temporary instrumentation of the parent (only added control logging, then removed) measured:
- Alone: startup 196 ms, row 58.0 ms, map 48.2 ms; map controls before/after 122.4/104.0 ms.
- Beside `node --test tests/ops-backlog.test.mjs tests/ops-worktrees.test.mjs`: startup 179 ms,
  row 34.2 ms, map 52.8 ms; map controls before/after 162.4/108.2 ms.
These runs did not reproduce the original natural failure; they demonstrate drifting host measurements, not an
idle renderer regression. The controlled test establishes the stale-calibration defect without requiring that
natural scheduling accident to recur.

After the fix, the exact AC1 check passed (4 tests) beside those still-running tests: startup 125.4 ms;
row 42.0 ms (local control 86.9 ms, normalized 41.1 ms); map 52.3 ms (local control 92.2 ms, normalized 36.5 ms).
An affected run later observed idle-range controls 69.9/65.7 ms with raw row/map medians 19.8/15.1 ms;
the map's range was 13.9–18.2 ms. The unchanged renderer satisfies the 60 ms idle budget.

Agent decision (2026-10-29, yolo): calibrate each BACKLOG preview from adjacent independent no-op controls, retain raw assertions and add per-sample normalization. Why: load can change after startup and within the measurement, and renderer work must never calibrate its own budget. Alternatives: raise 60 ms or force a larger scale (rejected: hides idle regressions); change the cached renderer (rejected: idle measurements show no rendering regression); bracket only the whole series (rejected: misses load changes within the measurement).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries (MCP, project first):
- project: "Why was Node-start scaling chosen for tests/ops-latency.test.mjs, and what broke when BACKLOG preview timing ran under host contention?"
- testing-and-verification: "Prefer controlled timing samples and independent contemporaneous controls over startup-only calibration when testing latency under changing host contention."
- code-design-and-refactoring: "Prefer a small test-only measurement helper over changing the runtime renderer when evidence localizes a latency failure to stale test calibration."
- reliability-and-operations: "Prefer validating fresh measurement samples and rejecting missing or invalid controls over silently relaxing a latency budget."

- PHCFDBACA25D8BCF8453A7-S1-CACHE_PREVIEW_TIMING_FLAKE_UNDER_LOAD: applied: ran the parent preview alone and beside sibling tests, and compared controls rather than declaring a runtime regression from one loaded run.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: `timedPreview` reuses `timed`; controlled policy tests and the actual renderer share `previewCalibration`.
- none found (testing-and-verification design query): applicability concerned concurrent safety/thread gates, low-level refactoring, RSM tuning or distributed simulation, not this serial subprocess benchmark.
- none found (reliability-and-operations): applicability concerned answer budgets, AI judges, service SLIs, external APIs or AI recommendations, not timing-sample validation.

## Found work and lesson

Searched SCALE, NODE_START, IDLE_NODE_START, OPS_LATENCY_SCALE and subprocess timing helpers across tests,
then the backlog/archive and both files' history. The other Ops cases still use startup SCALE; MEMORY captures
its scale before multiple baselines and shell measurements. Minted BF-MVTFBPFS5XYS,
"Refresh stale latency calibration in the remaining Ops and MEMORY timing tests" (2 points, no dependencies).

Lesson: none. The violated measurement invariant is captured by regression tests and the measurement policy
is documented in docs/research/ops-latency.md.
