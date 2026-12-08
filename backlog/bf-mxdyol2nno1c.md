---
id: BF-MXDYOL2NNO1C
title: "bugbash approve: emit valid spec for bugfix members under backlog.requireSpec"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-08
origin: { by: agent, via: drain, drain: t-mxab5a9s9hav }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When `backlog.requireSpec` is `true` (as in Orbit's own `.orbit/config.json`), `orbit bugbash approve` succeeds on both a newly discovered `bugfix` finding and a spec-less re-triaged open BF member: `mint_land.mjs` preflight (`ops/backlog_cli.mjs lint`) and `ops/backlog_cli.mjs ready <member>` pass without `spec_missing` or `output_unmapped`. Named test in `tests/bugbash-approve.test.mjs`: 'bugfix approval passes lint and readiness under backlog.requireSpec'."
    check:
      command: grep -q 'bugfix approval passes lint and readiness under backlog.requireSpec' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/bugbash_approve.mjs }
    - { kind: path, ref: ops/mint_land.mjs }
    - { kind: path, ref: ops/task-spec.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
  outputs:
    - { kind: path, ref: ops/bugbash_approve.mjs, ac: [AC1] }
    - { kind: path, ref: tests/bugbash-approve.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/bugbash_approve.mjs, ops/mint_land.mjs, ops/bugbash_format.mjs, ops/bugbash_brief.mjs, tests/bugbash-approve.test.mjs, docs/BUGBASH.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: 3bf0bacb-6f2c-4600-a1ef-49788e4eac03 }
---

Found while implementing T-MXDRQ00P4C1Y.

In `ops/bugbash_approve.mjs` (`mintPayload`), newly minted `new-bf` tasks carry `kind: bugfix` and `acceptance_criteria`
without a `spec:` block, and `ops/mint_land.mjs` (`appendTaskFrontMatter`) sets `kind: bugfix` on a spec-less bare open
BF member without adding a `spec:` block (since `PLAN.md` findings do not yet carry target `effects.writes` paths).
When `backlog.requireSpec` is `true` (Orbit's own `.orbit/config.json` sets `requireSpec: true`):

- `ops/backlog_cli.mjs` `lint` fails on any open `bugfix` task created on or after `2026-11-27` (`SPEC_LINT_ROLLOUT`)
  with `spec_missing: a bugfix task has no spec block; required by backlog.requireSpec`, blocking `ops/mint_land.mjs`
  `preflight()`.
- Even for pre-rollout spec-less open BF tasks, `ops/drain.mjs` (`incompleteFields` -> `readiness` -> `specVerdict`)
  holds dispatch with `incomplete(spec_missing)`.

Verified on a temporary fixture with `backlog.requireSpec: true`: `ops/backlog_cli.mjs lint` exited `1` with
`spec_missing` on a newly approved `bugfix` BF task shape. Resolve how bugbash findings supply or satisfy `spec:`
(`effects.writes`, `outputs`, `consequence`, `complexity`) under `backlog.requireSpec: true` so `orbit bugbash approve`
and `orbit drain` work on repositories with `requireSpec: true`, Orbit included.

## Root-cause hypothesis (before production edits)

Reproduced on parent `cd33244`: `node --test --test-name-pattern="bugfix approval passes lint and readiness under backlog.requireSpec" tests/bugbash-approve.test.mjs` exited `1` during `mint_land.mjs` `preflight()` with:
- `backlog/bf-mxe1dr0xuaxs.md: spec_missing: a bugfix task has no spec block; required by backlog.requireSpec (docs/TEMPLATES.md)`
- `backlog/bf-mxexisting01.md: spec_missing: a bugfix task has no spec block; required by backlog.requireSpec (docs/TEMPLATES.md)`

Localisation:
- `ops/bugbash_approve.mjs:416-423` (`mintPayload`): drafts each `new-bf` member with `kind: 'bugfix'` and `acceptance_criteria` (`AC1` regression criterion, `AC2` `suite-green`), without emitting a `spec:` block.
- `ops/mint_land.mjs:227-257` (`appendTaskFrontMatter`): sets `kind: 'bugfix'` on a spec-less open BF when `update.criterion` is present, and at lines 239-247 only calls `appendSpecOutput` when `isPlainObject(fm.spec)` already holds, leaving `fm.spec` absent when `fm.spec == null`.
- `ops/bugbash_format.mjs:292-400` (`validateFinding`) and `ops/bugbash_brief.mjs:54`: `PLAN.md` findings carry no optional `spec:` block (`effects.writes`, `consequence`, `complexity`, `inputs`, `effects.changes`, `capabilities`) for hunters to populate.
- `ops/backlog_cli.mjs:452-458,1498` (`lint`, `ready`) and `ops/drain.mjs:201,313,336,347` (`incompleteFields`): ask `ops/task-spec.mjs:117,126-144` (`specErrors`, `specVerdict`), which fail `spec_missing` whenever an open `bugfix` task lacks a `spec:` block under `backlog.requireSpec: true` (and `output_unmapped` if `spec.outputs` omits any non-`suite-green` criterion).

Hypothesis: adding validated optional `spec:` support on `PLAN.md` findings (`ops/bugbash_format.mjs`, guided in `ops/bugbash_brief.mjs` and documented in `docs/BUGBASH.md`), emitting a complete valid `spec:` block on `new-bf` drafts in `mintPayload` (`ops/bugbash_approve.mjs` — preserving finding-declared `spec` fields when present and falling back to `[m.pending.test]` for `effects.writes`, `{ kind: 'path', ref: m.pending.test, ac: ['AC1'] }` for `outputs`, `consequence: 'low'`, and `complexity: 'ordinary'`), and extending `bugbashExtras`/`appendTaskFrontMatter` (`ops/mint_land.mjs`) to accept confined optional `spec` updates and synthesize/complete `spec:` whenever `SPEC_KINDS.includes(effectiveKind)` on a spec-less (or unfilled-starter) open BF (mapping `regId` and any pre-existing unmapped non-`suite-green` criteria in `spec.outputs`) will make `orbit bugbash approve`, `ops/backlog_cli.mjs lint`, `ops/backlog_cli.mjs ready`, and `ops/drain.mjs` `classify` pass under `backlog.requireSpec: true` without breaking existing `PLAN.md` fixtures or non-spec-kind updates. Refutation: if `lint`, `ready`, or `drain` still reports `spec_missing`, `output_unmapped`, or `writes_cap` on new or re-triaged `bugfix` members, or if non-reproducer/`ops-view` updates or invalid `PLAN.md`/`update.spec` inputs pass unchecked.

## Cause

Confirmed: `mintPayload` (`ops/bugbash_approve.mjs`) drafted `new-bf` tasks with `kind: bugfix` and `acceptance_criteria` without a `spec:` block, `appendTaskFrontMatter` (`ops/mint_land.mjs`) only appended to `spec.outputs` when `fm.spec` was already a plain object (leaving bare and starter-only `existing-bf` members without a valid `spec:` block), and `PLAN.md` findings (`ops/bugbash_format.mjs`, `ops/bugbash_brief.mjs`) carried no `spec:` schema. Under `backlog.requireSpec: true`, `ops/backlog_cli.mjs` `lint`, `ops/backlog_cli.mjs` `ready`, and `ops/drain.mjs` `classify` (`specVerdict` in `ops/task-spec.mjs`) rejected those `bugfix` members with `spec_missing`.

The fix adds shared `findingSpecErrors` and `buildBugfixSpec` in `ops/bugbash_format.mjs` (delegating schema checks to `ops/task-spec.mjs` `specErrors`, restricting `effects.writes` to 1..11 safe narrow paths/globs, and guiding hunters in `ops/bugbash_brief.mjs` and `docs/BUGBASH.md`), emits a complete `spec:` block on `new-bf` drafts in `ops/bugbash_approve.mjs` (defaulting omitted fields to `[m.pending.test]`, mapped `outputs`, `consequence: low`, `complexity: ordinary`), and extends `bugbashExtras` and `appendTaskFrontMatter` in `ops/mint_land.mjs` to validate confined `update.spec` and emit/complete `spec:` when `SPEC_KINDS.includes(effectiveKind)` and `fm.spec` is absent or an unfilled starter (mapping both the new regression criterion and any pre-existing unmapped non-`suite-green` criteria in `spec.outputs`), verified by `parseTask` + `isDeepStrictEqual`. Sibling search across `ops/einstein_qualify.mjs`, `ops/seedling_split_results.mjs`, `ops/pm_mint.mjs`, `ops/refresh_propose.mjs`, and `ops/backlog_mint.mjs` found no other code path emitting `kind: bugfix` without `spec:`; `new-rs` (`kind: docs`) and non-reproducer/`ops-view` updates are not in `SPEC_KINDS` and remain unchanged.

Agent decision (2026-12-08, yolo): keep `spec:` optional on `PLAN.md` findings (validated strictly whenever present) and have `bugbash_approve.mjs`/`mint_land.mjs` emit complete `spec:` blocks on `bugfix` members with `[<pending test>]`, `low`, and `ordinary` defaults when omitted. Why: existing `PLAN.md` runs and fixtures omit `spec:`, while the pending reproducer test file always provides a valid, non-overlapping narrow write path and mapped output under `backlog.requireSpec: true`. Alternatives: require `spec.effects.writes` on every `PLAN.md` `bugfix` finding in `validatePlan` (rejected: invalidates pre-existing `PLAN.md` plans and existing hunt/format test fixtures); exempt bugbash `bugfix` tasks from `spec_missing` in `task-spec.mjs` (rejected: weakens `backlog.requireSpec: true` and leaves `outputs`/`effects.writes`/`consequence`/`complexity` missing for `ready`, `drain`, and Router characterization).
