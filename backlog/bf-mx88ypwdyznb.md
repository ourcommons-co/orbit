---
id: BF-MX88YPWDYZNB
title: Revise stale cross-harness stage assignments under explicit --provider/--harness overrides
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'Three regressions fail before the fix and pass after it: (1) in tests/router-request.test.mjs, orbit router request <id> --role implement --harness codex (without a running BATCH snapshot) records request.locks: [{ by: "operator", harness: "codex" }] alongside filtering ctx.roster and ctx.candidates to codex (filtering before practicalInput computes work.eligible_classes), while --boundary child and --dispatch snapshot requests keep their existing request contracts; (2) in tests/router-locks.test.mjs, a harness-only operator lock ({ by: "operator", harness: "codex" }) with multiple eligible profiles chooses within that harness through the normal predictor/incumbent path (selecting the tier-appropriate profile such as sol-high on complex work rather than eligible[0] sol-low) while preserving lock: { status: "applied", source: "operator", fields: { harness: "codex" } }, and explicit model locks and BATCH snapshots still select directly at stage "lock" with predictor.called: false; and (3) in tests/router-assignments.test.mjs and tests/durable-plan-routing-continuity.test.mjs, when an active durable plan holds a persisted stage assignment on another harness or an ineligible profile (such as antigravity/gemini-4-hydrogen-xhigh@xhigh after agy build drift) and dispatch requests --harness codex, resolveStage revises the stage to an eligible codex profile (operation: "revise", mode: "override", operator_lock: true, provenance.kind: "operator") instead of holding with binding-invalid and no-authorized-fallback, whereas a same-harness continuation whose recorded assignment remains eligible revalidates and reuses it without calling the predictor or writing a redundant revision, and an unpinned request without locks still holds on an ineligible recorded assignment.'
    check:
      command: node --test tests/router-request.test.mjs tests/router-locks.test.mjs tests/router-assignments.test.mjs tests/durable-plan-routing-continuity.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/router.mjs
    - kind: path
      ref: lib/router/assignments.mjs
    - kind: path
      ref: lib/router/controller.mjs
    - kind: path
      ref: lib/router/locks.mjs
    - kind: path
      ref: lib/router/dispatch.mjs
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: ops/router.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/assignments.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/controller.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC1
  effects:
    writes:
      - ops/router.mjs
      - lib/router/assignments.mjs
      - lib/router/controller.mjs
      - docs/ROUTER.md
      - tests/router-request.test.mjs
      - tests/router-locks.test.mjs
      - tests/router-assignments.test.mjs
      - tests/durable-plan-routing-continuity.test.mjs
      - changelog.d/*
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.498048, session: 4068df89-de14-454a-a67f-ffaa814d09f8, usage: { input: 166, cache_creation: 175578, cache_read: 11133700, output: 43301 }, context_pct: 18.8 }
---

Uncovered during live continuation of [BF-MWAOFV7Z8OAT](bf-mwaofv7z8oat.md) (#158) and [RS-MW1GTTRI4WX2](rs-mw1gttri4wx2.md) (#151): when a worktree's active durable plan (`~/.local/state/orbit/plans/.../record.json`) holds a persisted `extensions.routing` stage assignment whose harness or profile is no longer eligible (for example `antigravity/gemini-4-hydrogen-xhigh@xhigh` after `agy` auto-updated past the checked build), running `orbit dispatch <id> --headless --provider codex` fails with `automatic-refused, binding-invalid, no-authorized-fallback` instead of revising the stage onto Codex.

## Evidence and root cause

1. `ops/dispatch_headless.mjs` (`launchActivated`, line 452) calls `buildDecision(..., { harness: routerHarness ? null : provider })` (`lib/router/dispatch.mjs:75`), which passes `--harness codex` to `orbit router request` (`ops/router.mjs`).
2. `ops/router.mjs:287-291` filters `input.ctx.roster` and `input.ctx.candidates` to `o.harness` and sets `input.sources.roster.harness = o.harness`, without recording an operator harness lock (`{ by: 'operator', harness: o.harness }`) on `input.request.locks` (and runs after `practicalInput` has already computed `work.eligible_classes`).
3. `orbit plan route` calls `stageRoute` (`lib/durable-plan-dispatch.mjs:59`) -> `resolveStage` (`lib/router/assignments.mjs:108-112`):
   - At `needs_revalidation`, `if (request?.locks?.length) return choose('revise');` is false because `request.locks` is empty.
   - `resolveStage` enters `revalidate` with `binding: toConfig(latest.requested)` (`antigravity/gemini-4-hydrogen-xhigh@xhigh`) against a `codex`-only candidate set (or drifted launch authority), returning `held` with `binding-invalid` (or `launch-authority-unavailable`) and `no-authorized-fallback`.
4. Two coupled Router invariants must hold alongside recording `request.locks`:
   - **Tier selection within a harness-only lock (`lib/router/controller.mjs:70-82`):** `route()` currently treats every `lock.lock` as a full configuration pin (`eligible.find(e => meetsLock(e.config, lock.lock))`), which on a harness-only lock (`{ harness: 'codex' }`, no `model`) picks `eligible[0]` (`sol-low` or `fable-low`) with `predictor.called: false` even on `complex` or `consequential` tasks. When `lock.lock` omits `model` and multiple configurations match (or `ctx.predictor?.isPractical === true`), narrow the candidate pool to `matching = eligible.filter(e => meetsLock(e.config, lock.lock))` (refusing at stage `lock` as today when `!matching.length`) and select within `matching` through the predictor/incumbent path while keeping `lock: { status: 'applied', source: lock.source, fields: { ...lock.lock } }`. Keep direct stage-`lock` selection (`predictor.called: false`) whenever `lock.lock.model !== undefined` (explicit model locks and running BATCH `snapshot` locks) or a non-practical request has a single match.
   - **Same-harness continuation reuse (`lib/router/assignments.mjs:108-112`):** Routine pinned continuations (`orbit dispatch --headless --provider codex`, `orbit drain --provider codex`) also pass `--harness codex`. When `latest.requested` already meets the resolved lock (`meetsLock(toConfig(latest.requested), lock.lock)`) and revalidates as `reused` (without `locks`), keep `revalidate` (`outcome: 'reused'`, `record: null`, no predictor call or redundant plan revision); when `latest.requested` does not meet the lock (cross-harness override or different locked model/effort) or an explicit operator lock overrides an ineligible recorded profile on that harness, take `choose('revise')` so the new override assignment is recorded (`mode: 'override'`, `operator_lock: true`, `provenance.kind: 'operator'`). Requests with no `locks` keep existing `T40`/`D5` hold and fallback semantics.

Operator decision (2026-12-04): Approved minting a 2-point bugfix so explicit --provider/--harness overrides revise stale cross-harness stage assignments instead of failing with binding-invalid.

## Reproduction and hypothesis (2026-12-04)

Reproduced on the parent commit d745c05 before any fix, with
`node --test tests/router-request.test.mjs tests/router-locks.test.mjs tests/router-assignments.test.mjs tests/durable-plan-routing-continuity.test.mjs`:

- `router-request`: `orbit router request <id> --harness codex` wrote no `request.locks` (`undefined`, expected
  `[{ by: 'operator', harness: 'codex' }]`); end to end, a stage recorded under `--harness claude` then routed with
  `--harness codex` through `orbit plan route` came back `['held', 'revalidate']` instead of `['selected', 'revise']`:
  the reported failure.
- `router-locks`: a harness-only `{ harness: 'codex' }` lock on complex work selected at stage `lock` with
  `predictor.called: false` (codex's first profile), never the policy's `sol-high`.
- `router-assignments` / `durable-plan-routing-continuity`: under a codex lock the revision chose `sol@null`
  (eligible[0]) rather than the predictor's `sol@high`, and a same-harness pinned continuation wrote a new revision.

Hypothesis: the request drops the operator's intent. `--harness` narrows the roster (ops/router.mjs:287-291) but
records no operator lock, so `resolveStage` (lib/router/assignments.mjs:109) sees no lock and revalidates the stale
binding against codex alone (held, binding-invalid); and once a lock is recorded, `route()`
(lib/router/controller.mjs:71) treats a harness-only lock as a full pin. Confirmed if recording the lock plus tiering
within a model-less lock makes the four files pass with no change to the unpinned T40/D5 hold cases; refuted if the
end-to-end route still holds once `request.locks` is present.

## Cause (confirmed)

The hypothesis held. `orbit router request --harness <h>` narrowed the roster without recording the operator's
lock, so `resolveStage` revalidated the stale binding against the pinned harness alone and held it. Recording
`request.locks: [{ by: 'operator', harness }]` (ops/router.mjs, before `practicalInput`, which now takes `harness` so
the eligible classes are computed over that harness) sends the stage to `choose('revise')`. Two coupled changes keep
that from regressing other paths: `route()` (lib/router/controller.mjs) pins only on a lock that names a model, a
running snapshot or a single non-practical match, and otherwise chooses the tier within the matching configurations;
and `resolveStage` (lib/router/assignments.mjs) first revalidates, without the lock, a recorded configuration that
already meets it, so a routine pinned continuation reuses with no prediction or write. After the fix the four files
pass (127 tests), including the end-to-end case that had come back `held`/`revalidate`; the unpinned T40/D5 hold
cases pass unchanged.

Agent decision (2026-12-04, yolo): give `practicalInput` (lib/router/practical.mjs, outside the spec's listed writes) a `harness` option that narrows the profiles before the eligible classes are computed. Why: `practicalInput` overwrites `ctx.candidates`, so narrowing in ops/router.mjs alone cannot run before the classes are computed. Alternatives: filter ctx.candidates in ops/router.mjs after practicalInput as before (rejected: the classes stay computed over every harness, which the AC rules out); have practicalInput read `request.locks` (rejected: it would also narrow running BATCH snapshots and couple enrichment to lock resolution).
Agent decision (2026-12-04, yolo): a model-less lock also stays a direct stage-`lock` pin under a running BATCH snapshot, not only when it names a model. Why: a snapshot's engine is authoritative and must never reach the predictor, even if its engine names no model. Alternatives: test only `lock.lock.model` as the spec words it (rejected: a model-less snapshot would start predicting); restrict tiering to `source: operator` (rejected: a merged operator+snapshot lock reports source operator).
Agent decision (2026-12-04, yolo): the same-harness reuse check revalidates the recorded configuration with the request's locks removed and falls through to `choose('revise')` on any other outcome. Why: it is the spec's "revalidates as reused (without locks)", and with the lock kept a model lock would come back `selected` at stage lock and write a redundant revision. Alternatives: revalidate with the lock kept (rejected: model-locked continuations would rewrite the plan each dispatch); hold when the recorded profile is ineligible (rejected: an explicit operator pin must revise, per the task).

## Found work

- T-MX8DNU86CVZR: Narrow unattended and child Router routes to their harness before practicalInput computes eligible classes (the same filter-after-practicalInput order in lib/router/unattended.mjs and lib/router/children.mjs).

## Tests that prove it

- `tests/router-request.test.mjs`: `--harness codex` records `request.locks: [{ by: 'operator', harness: 'codex' }]` and filters candidates before `practicalInput`, while `--boundary child` and `--dispatch` running `snapshot` requests preserve their existing `locks` / `lock.source: 'snapshot'` behavior.
- `tests/router-locks.test.mjs`: harness-only operator lock with multiple eligible profiles invokes the predictor/incumbent rules within that harness and records `lock.status: 'applied'`; an ineligible harness lock still refuses with `lock-ineligible`.
- `tests/router-assignments.test.mjs` and `tests/durable-plan-routing-continuity.test.mjs`: cross-harness `--harness codex` over a persisted `antigravity` (or `claude`) assignment revises the stage (`operation: 'revise'`, `operator_lock: true`) instead of holding with `binding-invalid`; same-harness `--harness codex` over a still-eligible `codex` assignment reuses it without prediction or plan writes; unpinned `request()` over an ineligible assignment still holds.
