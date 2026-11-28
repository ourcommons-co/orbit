---
id: BF-MV6RBJ33CDX5
title: Investigate live Ops fixture failures under full-suite contention
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-3-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A controlled fixture reproduces the observed first-title and live-row failures before the fix, and both assertions pass afterwards under full-suite contention. Preserve the required title states, needs-you row text, process cleanup and polling contracts; never remove an assertion or fix this by weakening the expected state. Record the confirmed cause and a deterministic red/green regression.
    check:
      command: env -u NO_COLOR -u CHAIN_PROVIDER -u CHAIN_SESSION_ID -u CHAIN_SESSION_FILE node --test --test-concurrency=4 tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes with all test files enabled.
    check:
      command: env -u NO_COLOR -u CHAIN_PROVIDER -u CHAIN_SESSION_ID -u CHAIN_SESSION_FILE npm test -- --test-concurrency=4
      expected_exit: 0
---

Discovered during Einstein verification, run 2026-10-11-3-socrates-einstein-3-0-1 unit 1.
Two complete local runs showed tests/ops-ui.test.mjs:410 failing at its first title change
(empty titles instead of working). The isolated case passed in about three seconds. The last
full run also failed tests/ops-tooling.test.mjs:1002: ASKING and WORKING both retained the plain
PROGRAMS row instead of the required live/needs-you row. That run had 1717 tests, 1715 passing
and these two failures. Base CI on both platforms had passed before this feature work.

Root-cause hypothesis, not a finding: fixture startup/polling or concurrent state publication
loses the observation under full-suite load. Trace watcher exit/term/readiness, rollout visibility,
row cache publication and subprocess timing. Refute that hypothesis if the same failure occurs
in isolation after all readiness conditions hold. Inspect environment inheritance as a competing
explanation. Replacing the watcher's empty Node ps/lsof probes with empty shell probes did not
resolve the failures and was reverted; it is not a proven fix.

Tests that prove it: instrument controlled fixture sources and gates to reproduce the missed
observation, retain every required title/row assertion and failure path, prove red on the parent
and green after the cause is fixed, then run the complete suite. Use temporary HOME/projects
and stubbed tools; never real agent sessions or Ghostty. Search sibling live-preview fixtures
for the same pattern and record them as found work. This task is investigation plus remediation,
not permission to increase timing windows or hide failing cases.

Agent decision (2026-10-13, yolo): closed as a duplicate of BF-MV6LQO9HM6GW (the Codex live-tab watcher publishes no first title under full-suite load) and BF-MV4Z6C15JNX9 (Ops watcher rows fail to publish a change under load), both TODO with checks. Why: the same two fixtures and the same contention; one fix each. Alternatives: keep all three open (rejected: the same work twice); merge them into this one (rejected: the older two already carry criteria and checks).
