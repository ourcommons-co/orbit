---
id: CH-MX04OIV660DS
title: Upgrade workflow GitHub Actions to Node 24-native major versions
type: CH
status: TODO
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
    covers: behaviour-test
    text: "Every `actions/checkout`, `actions/setup-node`, and `actions/upload-artifact` reference across `.github/workflows/*.yml` is upgraded off the Node 20 `@v4` majors to Node 24-native versions (e.g. `actions/checkout@v5+`, `actions/setup-node@v5+`, `actions/upload-artifact@v5+` — verify the current Node 24-native majors on GitHub before pinning), and `tests/ci-workflow.test.mjs` pins that no workflow references `@v4` for those actions."
    check:
      command: "! grep -rqE 'uses: actions/(checkout|setup-node|upload-artifact)@v4\\b' .github/workflows/ && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "Any workflow/CI doc or test comments mentioning `@v4` action pins are updated to match, and `tests/operator-docs.test.mjs` passes."
    check:
      command: "! grep -qE 'actions/(checkout|setup-node|upload-artifact)@v4\\b' .github/workflows/test.yml && node --test tests/operator-docs.test.mjs"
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
    - { kind: path, ref: .github/workflows/full-run-watch.yml }
    - { kind: path, ref: .github/workflows/design-map-pr.yml }
    - { kind: path, ref: tests/ci-workflow.test.mjs }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: path, ref: .github/workflows/version.yml, ac: [AC1] }
    - { kind: path, ref: .github/workflows/full-run-watch.yml, ac: [AC1] }
    - { kind: path, ref: .github/workflows/design-map-pr.yml, ac: [AC1] }
    - { kind: path, ref: tests/ci-workflow.test.mjs, ac: [AC1] }
  effects:
    writes: [".github/workflows/test.yml", ".github/workflows/version.yml", ".github/workflows/full-run-watch.yml", ".github/workflows/design-map-pr.yml", "tests/ci-workflow.test.mjs"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: small
---

Every GitHub Actions run currently emits deprecation annotations because `.github/workflows/{test,version,full-run-watch,design-map-pr}.yml` pin `actions/checkout@v4`, `actions/setup-node@v4`, and `actions/upload-artifact@v4` (Node 20 runtime forced onto Node 24).

## What to build

- Check the latest Node 24-native major tags for `actions/checkout`, `actions/setup-node`, and `actions/upload-artifact` and update all 20 occurrences across `.github/workflows/test.yml`, `.github/workflows/version.yml`, `.github/workflows/full-run-watch.yml`, and `.github/workflows/design-map-pr.yml`.
- Verify `tests/ci-workflow.test.mjs` (including `actions/checkout` `fetch-depth: 0` assertions and `upload-artifact` assertions) still matches and add a pin refusing Node 20 `@v4` action pins.
- Confirm the PR's GitHub Actions run completes without the Node 20 deprecation warning annotation.

Operator decision (2026-11-28): clear the Node 20 GitHub Actions deprecation warnings across all workflow files.
