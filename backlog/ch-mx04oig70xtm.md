---
id: CH-MX04OIG70XTM
title: Re-enable MACOS_ON_LANDING Darwin subset on landing trees
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml, `MACOS_ON_LANDING` is `'true'` and `test-macos-subset`'s `if:` no longer carries the leading `false && `, so pushes to `main` and `land/**` and `merge_group` runs execute the Darwin subset (`tests/fixtures/darwin-tests.json`) and `ci-ok` requires it, while pull requests stay Ubuntu-only (`MACOS_ON_PR: 'false'`). `tests/ci-macos-placement.test.mjs`, `tests/ci-workflow.test.mjs`, and `tests/base-verdict.test.mjs` pass."
    check:
      command: "grep -q \"MACOS_ON_LANDING: 'true'\" .github/workflows/test.yml && ! grep -q '^    if: false &&' .github/workflows/test.yml && node --test tests/ci-macos-placement.test.mjs tests/ci-workflow.test.mjs tests/base-verdict.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "AGENTS.md, docs/REVIEW.md, and docs/BATCH.md reflect `MACOS_ON_LANDING` `'true'` (Darwin subset runs on landing trees; pull requests remain Ubuntu-only pre-screen)."
    check:
      command: "grep -q \"MACOS_ON_LANDING.*'true'\" AGENTS.md && node --test tests/operator-docs.test.mjs"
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
    - { kind: path, ref: tests/fixtures/darwin-tests.json }
    - { kind: path, ref: tests/ci-macos-placement.test.mjs }
    - { kind: path, ref: tests/ci-workflow.test.mjs }
    - { kind: path, ref: AGENTS.md }
    - { kind: path, ref: docs/REVIEW.md }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: doc, ref: AGENTS.md, ac: [AC2] }
    - { kind: doc, ref: docs/REVIEW.md, ac: [AC2] }
  effects:
    writes: [".github/workflows/test.yml", "AGENTS.md", "docs/REVIEW.md", "docs/BATCH.md", "tests/ci-macos-placement.test.mjs", "tests/ci-workflow.test.mjs", "tests/operator-docs.test.mjs"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

`MACOS_ON_LANDING` was switched to `'false'` in `CH-MWBIV9JIE0RZ` solely to reduce private-repo GitHub Actions macOS billing. Now that Orbit is a public repository with free standard hosted `macos-latest` runners, re-enabling `MACOS_ON_LANDING: 'true'` catches Darwin-specific regressions on every `main` / `land/**` push and merge group instead of waiting up to 12 hours for the scheduled `test-macos-full` run.

## What to build

- Set `MACOS_ON_LANDING: 'true'` in `ci-ok`'s environment in `.github/workflows/test.yml` and remove the leading `false && ` from `test-macos-subset`'s `if:` condition.
- Keep `MACOS_ON_PR: 'false'` and the fast single-runner Ubuntu PR pre-screen unchanged.
- Verify `chain/base-verdict.mjs` (which reads `MACOS_ON_LANDING` from the judged commit's `test.yml`), `tests/ci-macos-placement.test.mjs`, `tests/ci-workflow.test.mjs`, and `tests/operator-docs.test.mjs` all pass.
- Update `AGENTS.md`, `docs/REVIEW.md`, and `docs/BATCH.md` where `MACOS_ON_LANDING` `'false'` is documented.

Operator decision (2026-11-28): optimize CI for the public repository (free standard hosted Ubuntu and macOS runners) while keeping PR pre-screen fast on one Ubuntu runner.
