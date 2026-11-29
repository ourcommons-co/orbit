---
id: CH-MX04OIQ6KM1J
title: Drop CI_MACOS_RUNNER self-hosted runner branching on public repo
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
    text: "`.github/workflows/test.yml` runs `test-macos-subset` and `test-macos-full` directly on `macos-latest` with no `vars.CI_MACOS_RUNNER` or `MACOS_OWNED` branching, and `tests/ci-workflow.test.mjs` and `tests/ci-macos-placement.test.mjs` pin the simplified hosted-only placement."
    check:
      command: "! grep -q 'CI_MACOS_RUNNER\\|MACOS_OWNED' .github/workflows/test.yml && node --test tests/ci-workflow.test.mjs tests/ci-macos-placement.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/BATCH.md`, `docs/REVIEW.md`, and `docs/research/gate-reachability.md`'s claim checks are updated for hosted `macos-latest` with no stale `vars.CI_MACOS_RUNNER` workflow claim, and `tests/operator-docs.test.mjs` passes."
    check:
      command: "! grep -q 'vars.CI_MACOS_RUNNER' docs/research/gate-reachability.md && node --test tests/operator-docs.test.mjs"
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
    - { kind: path, ref: tests/ci-workflow.test.mjs }
    - { kind: path, ref: tests/ci-macos-placement.test.mjs }
    - { kind: path, ref: docs/BATCH.md }
    - { kind: path, ref: docs/REVIEW.md }
    - { kind: path, ref: docs/research/gate-reachability.md }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC2] }
    - { kind: doc, ref: docs/REVIEW.md, ac: [AC2] }
  effects:
    writes: [".github/workflows/test.yml", "tests/ci-workflow.test.mjs", "tests/ci-macos-placement.test.mjs", "tests/operator-docs.test.mjs", "docs/BATCH.md", "docs/REVIEW.md", "docs/research/gate-reachability.md"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

`vars.CI_MACOS_RUNNER` and `MACOS_OWNED` existed so a private repository could offload macOS CI onto a self-hosted Mac to save 10x Actions billing minutes. On a public repository, standard GitHub-hosted `macos-latest` runners are free and avoid self-hosted runner maintenance and exposure risks.

## What to build

- Replace `runs-on: ${{ vars.CI_MACOS_RUNNER || 'macos-latest' }}` with `runs-on: macos-latest` on `test-macos-subset` and `test-macos-full` in `.github/workflows/test.yml`.
- Remove `vars.CI_MACOS_RUNNER` conditions from both jobs and remove `MACOS_OWNED` from `ci-ok`.
- Update `tests/ci-workflow.test.mjs`, `tests/ci-macos-placement.test.mjs`, `docs/BATCH.md`, `docs/REVIEW.md`, and `docs/research/gate-reachability.md` (which currently has a live claim check grepping `vars.CI_MACOS_RUNNER` in `.github/workflows/test.yml`).

Operator decision (2026-11-28): optimize CI for the public repository (free standard hosted Ubuntu and macOS runners) and standardize on hosted `macos-latest` instead of a self-hosted runner.
