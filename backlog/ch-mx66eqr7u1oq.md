---
id: CH-MX66EQR7U1OQ
title: Extract chain/briefs/AGENT.md one-shell start and close-out Bash blocks into orbit chain commands
type: CH
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`orbit chain` exposes executable start and close-out entrypoints (`unit-shell-start` and `unit-shell-close`) covering the unit start and close-out recipes previously embedded in `chain/briefs/AGENT.md`, `AGENT.md` calls them instead of carrying multi-screen Bash blocks (`wc -l < chain/briefs/AGENT.md` < 470), and fixture tests verify both entrypoints' exit/action paths alongside `tests/batch-briefs.test.mjs` and `tests/review-inventory.test.mjs`."
    check:
      command: test $(wc -l < chain/briefs/AGENT.md) -lt 470 && grep -q 'unit-shell-start' chain/briefs/AGENT.md && grep -q 'unit-shell-close' chain/briefs/AGENT.md && node --test tests/chain-unit-shell.test.mjs tests/batch-briefs.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "`docs/BATCH.md` documents the `unit-shell-start` and `unit-shell-close` entrypoints used by BATCH unit agents."
    check:
      command: grep -q 'unit-shell-start' docs/BATCH.md && grep -q 'unit-shell-close' docs/BATCH.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: chain/briefs/AGENT.md
    - kind: path
      ref: chain/run.mjs
    - kind: doc
      ref: docs/BATCH.md
  outputs:
    - kind: path
      ref: chain/briefs/AGENT.md
      ac:
        - AC1
    - kind: path
      ref: tests/chain-unit-shell.test.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/BATCH.md
      ac:
        - AC2
  effects:
    writes:
      - chain/briefs/AGENT.md
      - chain/run.mjs
      - chain/unit-shell.sh
      - docs/BATCH.md
      - docs/REVIEW.md
      - tests/chain-unit-shell.test.mjs
      - tests/batch-briefs.test.mjs
      - tests/fixtures/review-coverage-extra/chain-unit-shell.json
    changes:
      - chain-brief
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: complex
---

RS-MX5W0IM196U1 classified two prose sections of chain/briefs/AGENT.md as `verdict: code`: the 80-line 'One-shell start' Bash recipe (lines 140-219) and the 68-line 'One-shell close-out' Bash recipe (lines 481-548) that every BATCH unit agent reads and re-types into its shell tool.

Move both recipes into tested executable entrypoints invoked via `orbit chain` (for example `orbit chain run unit-shell-start` and `orbit chain run unit-shell-close` backed by a shipped script or module), update `chain/briefs/AGENT.md` to call them while preserving surrounding boundary/stop rules, register any new runtime/test files in `docs/REVIEW.md` and `tests/fixtures/review-coverage-extra/`, and document them in `docs/BATCH.md`.
