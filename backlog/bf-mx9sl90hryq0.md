---
id: BF-MX9SL90HRYQ0
title: Skip launch-agent shellcheck test when shellcheck is absent on macOS runners and harden drain fixture continuation retries
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: tests/launch-agent.test.mjs skips the shellcheck subtest cleanly when shellcheck is absent on PATH (for example PATH without shellcheck) instead of failing with ENOENT, while still running shellcheck when installed, and tests/drain.test.mjs and tests/drain-prelaunch.test.mjs pass with hardened fixture git/landing retry handling.
    check:
      command: grep -q "NO_SHELLCHECK" tests/launch-agent.test.mjs && node --test tests/launch-agent.test.mjs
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
      ref: tests/launch-agent.test.mjs
    - kind: path
      ref: tests/durable-plan-tab.test.mjs
    - kind: path
      ref: tests/fixtures/drain/agent-stub.mjs
    - kind: path
      ref: tests/fixtures/drain/orbit-stub.mjs
    - kind: path
      ref: tests/helpers/drain-fixture.mjs
  outputs:
    - kind: path
      ref: tests/launch-agent.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/fixtures/drain/agent-stub.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/launch-agent.test.mjs
      - tests/fixtures/drain/agent-stub.mjs
      - tests/fixtures/drain/orbit-stub.mjs
      - tests/helpers/drain-fixture.mjs
      - tests/drain.test.mjs
      - tests/drain-prelaunch.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Scheduled macOS full-suite runs 47456246126 and 47461043322 failed on main, preventing version.yml from cutting a version tag past 2026.12.04-1:

1. Deterministic failure in tests/launch-agent.test.mjs:22 ("T-MX87Z69GDCJB: launcher and installer avoid pipefail grep early-exit races"): calls spawnExited("shellcheck", ...) unconditionally without checking if shellcheck is installed. GitHub hosted macOS runners do not install shellcheck (error ENOENT). Guard with NO_SHELLCHECK matching tests/durable-plan-tab.test.mjs:30, and add a regression check verifying missing-shellcheck skip behavior.
2. Under 3-core macOS shard load in run 47461043322, tests/drain.test.mjs:235 and tests/drain-prelaunch.test.mjs:283 failed when agent-stub.mjs attempt 2 ended with code 1 instead of landing. Inspect tests/fixtures/drain/agent-stub.mjs and orbit-stub.mjs (git index/ref lock contention or rebase/fetch retry coverage across all git operations in the shared fixture repo under parallel load, plus surfacing final.md on unexpected failed outcomes) and harden so continuation attempts land reliably under load.
