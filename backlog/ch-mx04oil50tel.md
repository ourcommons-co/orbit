---
id: CH-MX04OIL50TEL
title: Increase Ubuntu full-matrix shards from three to six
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
    text: "In .github/workflows/test.yml, the Ubuntu `test` matrix runs 6 shards (`shard: 1..6`, `total: 6`), `chain/base-verdict.mjs` (`REQUIRED_JOBS` / Ubuntu shard list) expects all 6 Ubuntu shard jobs on full-matrix runs, and `tests/helpers/ci-shard.mjs` partitions `tests/*.test.mjs` across all 6 shards with shard 1 overhead weighted. PR pre-screen stays unchanged on one Ubuntu runner. `tests/ci-workflow.test.mjs`, `tests/base-verdict.test.mjs`, and `tests/ci-timings-budget.test.mjs` pass."
    check:
      command: "node --input-type=module -e \"import { readFileSync } from 'node:fs'; import { parse } from 'yaml'; const wf = parse(readFileSync('.github/workflows/test.yml', 'utf8')); const inc = wf.jobs.test?.strategy?.matrix?.include ?? []; if (inc.length !== 6 || inc.some((r, i) => r.shard !== i + 1 || r.total !== 6)) process.exit(1);\" && node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs tests/ci-timings-budget.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "AGENTS.md, docs/BATCH.md, and docs/REVIEW.md describe six Ubuntu shards (leaving historical research snapshots intact and keeping `tests/operator-docs.test.mjs` green)."
    check:
      command: "grep -q 'six Ubuntu shards' AGENTS.md && grep -q 'six Ubuntu shards' docs/BATCH.md && node --test tests/operator-docs.test.mjs"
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
    - { kind: path, ref: chain/base-verdict.mjs }
    - { kind: path, ref: tests/helpers/ci-shard.mjs }
    - { kind: path, ref: tests/fixtures/ci-timings.json }
    - { kind: path, ref: tests/ci-workflow.test.mjs }
    - { kind: path, ref: tests/base-verdict.test.mjs }
    - { kind: path, ref: tests/operator-docs.test.mjs }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: path, ref: chain/base-verdict.mjs, ac: [AC1] }
    - { kind: doc, ref: AGENTS.md, ac: [AC2] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC2] }
  effects:
    writes: [".github/workflows/test.yml", "chain/base-verdict.mjs", "tests/ci-workflow.test.mjs", "tests/base-verdict.test.mjs", "tests/ci-evidence.test.mjs", "tests/operator-docs.test.mjs", "AGENTS.md", "docs/BATCH.md", "docs/REVIEW.md"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Post-merge `main` push runs and fall-open PR runs currently take ~14 minutes across 3 Ubuntu shards (`test (ubuntu-latest, 1..3)`). Now that Orbit is a public repository with free hosted Ubuntu runners and generous concurrency, moving the full Linux matrix from 3 shards to 6 cuts post-merge `main` wall time roughly in half (~6–7 minutes), speeding up green-base gates for consecutive units.

## What to build

- Update `.github/workflows/test.yml` `jobs.test.strategy.matrix.include` to 6 shards (`shard: 1..6`, `total: 6`), keeping shard-1-only named steps (`if: matrix.shard == 1`).
- Update `chain/base-verdict.mjs` (`REQUIRED_JOBS` and proof checks) to expect the 6 Ubuntu shards while keeping older 3-shard historical proofs/fixtures readable if tested.
- Check `tests/operator-docs.test.mjs` (for example the `overlap-local-suite.md` historical study test at line 944, which asserts against live `test.yml` and `AGENTS.md` / `docs/BATCH.md`) and update any live assertions cleanly without altering historical run figures.
- Keep PR pre-screen unchanged on one Ubuntu runner.

Operator decision (2026-11-28): optimize CI for the public repository (free standard hosted Ubuntu and macOS runners) while keeping PR pre-screen fast on one Ubuntu runner.
