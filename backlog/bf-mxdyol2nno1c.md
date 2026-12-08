---
id: BF-MXDYOL2NNO1C
title: "bugbash approve: emit valid spec for bugfix members under backlog.requireSpec"
type: BF
status: TODO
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
