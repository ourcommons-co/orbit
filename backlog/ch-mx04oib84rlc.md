---
id: CH-MX04OIB84RLC
title: Shard test-macos-full across three hosted macos-latest runners
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml, `test-macos-full` runs a 3-shard matrix (`shard: 1..3`, `total: 3`) using `tests/helpers/ci-shard.mjs` (running the two isolated performance budgets on shard 1 only), and `scope`'s already-green check, `lib/versions.mjs` (`checksFromJobs`), and `ops/version.mjs` (`readPassingFullRun`) require all three `test-macos-full` shard jobs to succeed before skipping a rerun or cutting a version tag (keeping single-job legacy runs readable where needed). `tests/ci-workflow.test.mjs`, `tests/ci-macos-placement.test.mjs`, and `tests/update-tags.test.mjs` pin the 3-shard shape and version eligibility checks."
    check:
      command: "node --input-type=module -e \"import { readFileSync } from 'node:fs'; import { parse } from 'yaml'; const wf = parse(readFileSync('.github/workflows/test.yml', 'utf8')); const inc = wf.jobs['test-macos-full']?.strategy?.matrix?.include ?? []; if (inc.length !== 3 || inc.some((r, i) => r.shard !== i + 1 || r.total !== 3)) process.exit(1);\" && node --test tests/ci-workflow.test.mjs tests/ci-macos-placement.test.mjs tests/update-tags.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/REVIEW.md, docs/OPS-MENU.md, and docs/BATCH.md describe the 3-shard `test-macos-full` execution and version-tagging gate accurately."
    check:
      command: "grep -q 'three.*macOS.*shard\\|3.*macOS.*shard\\|three shards' docs/REVIEW.md && grep -q 'test-macos-full' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: .github/workflows/version.yml }
    - { kind: path, ref: lib/versions.mjs }
    - { kind: path, ref: ops/version.mjs }
    - { kind: path, ref: tests/helpers/ci-shard.mjs }
    - { kind: path, ref: tests/ci-workflow.test.mjs }
    - { kind: path, ref: tests/ci-macos-placement.test.mjs }
    - { kind: path, ref: tests/update-tags.test.mjs }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: path, ref: lib/versions.mjs, ac: [AC1] }
    - { kind: path, ref: ops/version.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/REVIEW.md, ac: [AC2] }
  effects:
    writes: [".github/workflows/test.yml", "lib/versions.mjs", "ops/version.mjs", "tests/ci-workflow.test.mjs", "tests/ci-macos-placement.test.mjs", "tests/update-tags.test.mjs", "tests/update.test.mjs", "docs/REVIEW.md", "docs/OPS-MENU.md", "docs/BATCH.md"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Now that Orbit is a public repository, standard GitHub-hosted `macos-latest` runners are free. Running all 376 test files unsharded in a single `test-macos-full` job takes ~45 minutes on 3-vCPU hosted `macos-latest` (PR #2 had to raise its timeout from 30m to 60m to unblock `2026.11.28-1`).

Sharding `test-macos-full` across 3 hosted `macos-latest` runners via `tests/helpers/ci-shard.mjs` brings full macOS wall time down to ~15 minutes, restores a comfortable timeout margin (e.g. 30m per shard), and speeds up `version.yml` tag cuts ~3x.

## What to build

- Give `test-macos-full` a `strategy.matrix.include` of `[{ shard: 1, total: 3 }, { shard: 2, total: 3 }, { shard: 3, total: 3 }]` with `fail-fast: false`.
- Run the two isolated performance budget steps only on `matrix.shard == 1`, and run each shard's functional suite through `tests/helpers/ci-shard.mjs` (covering every `tests/*.test.mjs` file across the three shards exactly once, verified by `tests/ci-workflow.test.mjs`).
- Update `scope`'s already-green check (`steps.macos-full`), `lib/versions.mjs` (`checksFromJobs`), and `ops/version.mjs` (`readPassingFullRun`) so all three `test-macos-full (1)`..`test-macos-full (3)` shard jobs must have `conclusion == 'success'` (fail closed if any shard is missing, skipped, or non-success).
- Keep the single-runner Ubuntu PR pre-screen unchanged.

Operator decision (2026-11-28): optimize CI for the public repository (free standard hosted Ubuntu and macOS runners) while keeping PR pre-screen fast on one Ubuntu runner.
