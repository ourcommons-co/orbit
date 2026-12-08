---
id: T-MXDRQ0501EJK
title: "chain briefs-report: show bugbash per-rung outcomes"
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MXAB59JRSQSG
blocked_reason: null
created: 2026-12-07
origin: { by: agent, via: drain, drain: t-mxab5a9s9hav }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain briefs-report` (chain/briefs-report.mjs) adds, beside its drain outcomes, a bugbash section read from the drains' report.json `bugbash.rungs` (ops/drain.mjs bugbashReport): per rung, attempts, landings, eligible failures, attempted escalations and verified rescues, summed across drains, in text and --json. A drain with no `bugbash` key contributes nothing and is not counted as zero rescues. Named test in tests/chain-briefs-report.test.mjs: 'briefs-report sums bugbash rescues per rung', run as a child process over scratch drain state."
    check:
      command: grep -q 'briefs-report sums bugbash rescues per rung' tests/chain-briefs-report.test.mjs && node --test tests/chain-briefs-report.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: The docs that describe the area say what the feature does and how to use it, and nothing they say is now wrong.
    check:
      command: grep -q 'bugbash rungs' docs/BATCH.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: chain/briefs-report.mjs }
    - { kind: path, ref: ops/drain.mjs, from: T-MXAB59JRSQSG }
  outputs:
    - { kind: path, ref: chain/briefs-report.mjs, ac: [AC1] }
    - { kind: path, ref: tests/chain-briefs-report.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC2] }
  effects:
    writes: [chain/briefs-report.mjs, tests/chain-briefs-report.test.mjs, docs/BATCH.md, docs/BUGBASH.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: 52923416-ec30-4fab-867d-c8da377a6f44 }
---

The bugbash ladder (T-MXAB59JRSQSG) is an authorized, unproven experiment: the operator's exception is permission, not
evidence that a higher rung rescues. Its outcomes are kept per rung (lib/router/attempts.mjs `rungMetrics`) and each
bash drain's report shows them (`bugbash.rungs` in report.json, `## Bugbash rungs` in REPORT.md), but only one drain at
a time. T-MXAB59JRSQSG's objective also names `orbit chain briefs-report` as where rescue should be visible across
runs; it does not read them yet. Add the cross-drain view there, so the operator can see whether higher rungs rescue
before renewing an exception. Found while building the ladder; the drain report side is done.

## Agent decisions

- Agent decision (2026-12-08, yolo): add `bugbash: { drains, rungs }` to `orbit chain briefs-report --json` (preserving `rungMetrics` field names) and omit the markdown `Bugbash rungs` table when no bugbash drain contributes rungs. Why: matches `report.json` (`bugbash.rungs`), keeps `{ drains: 0, rungs: [] }` structured in JSON like `drains: []`, and preserves existing byte-for-byte text output when no bugbash drains exist. Alternatives: a flat `bugbash_rungs` array (rejected: loses the count of contributing bugbash drains vs ordinary drains); always printing an empty bugbash table in text (rejected: breaks existing `briefs-report` default-table assertions).
- Agent decision (2026-12-08, yolo): filter bugbash `report.json` entries under `--since` by `report.ended ?? report.started` after validating `bugbash.rungs`. Why: `report.json` always writes `ended` as the drain report timestamp, matching `briefs-report`'s outcome-time `--since` convention in `docs/BATCH.md`, while validating before filtering prevents `--since` from hiding corrupt `report.json` files. Alternatives: reading `attempts.jsonl` timestamps for `report.json` filtering (rejected: couples two independent files and breaks when only `report.json` is present); ignoring `--since` for bugbash rungs (rejected: inconsistent with `versions` and `drains` in the same command).
