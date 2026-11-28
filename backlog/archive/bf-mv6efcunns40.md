---
id: BF-MV6EFCUNNS40
title: Treat a Codex model-at-capacity failure as a transient vendor block, not a crash
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-4, unit: 5 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a Codex agent's log ends in a `turn.failed` (or `error`) whose message is the vendor's capacity refusal (`Selected model is at capacity`, and the 503 `Service Unavailable` reconnect exhaustion before it), `orbit chain run next` ends the run with a transient vendor code (for example `vendor-capacity`, or the existing `usage-limit` path with no reset time) instead of launching a recovery and then reporting `second-crash`. chain/usage-limit.mjs (or the Codex reader in chain/codex.mjs) recognises the message; a test in tests/run.test.mjs or tests/usage-limit.test.mjs drives a fixture Codex log with that ending and asserts the code, and fails on the code before the fix."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "chain/playbook.mjs maps the new code to a bounded wait-and-retry (a retry after some minutes, then a park), never `route` with `hold`, and docs/PROGRAM.md section 10's health table lists it. tests/playbook.test.mjs (or the file covering the playbook table) pins the mapping."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 617, cycle_minutes: 39, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by program 2026-10-11-3's boundary after run 2026-10-11-3-socrates-einstein-2-0-4 ended; minted under mint slot 23.

Unit 5's first agent (07:43Z) and its recovery (07:56Z) both stopped with Codex's `turn.failed: Selected model is at
capacity. Please try a different model.`, the second after three `503 Service Unavailable` reconnect attempts. Neither had
pushed work. `run next` counted two crashes, the program playbook answered `second-crash` → route the lane's remaining
tasks ops and hold the lane, so the last stage stopped until the operator returns, for a condition that clears by itself.
USAGE_LIMIT_PATTERNS skips Codex logs (chain/usage-limit.mjs reads Claude lines only), so nothing classifies it today.

Investigation (2026-10-23): chain/run.mjs checks usageLimitIn before recovery, but its structured Codex matcher
only accepts quota refusals; a capacity refusal falls through to recovery/second-crash. The task's claim that
all Codex logs are skipped predates the existing structured quota reader (5e9270e). Root-cause hypothesis:
classifying a terminal Codex capacity error before crash counting will end next with vendor-capacity and no
account HOLD. The fixture regression must fail with recover before the fix and pass with that ending after it.

Agent decision (2026-10-23, yolo): Use vendor-capacity with one five-minute retry, then a fifteen-minute park. Why: capacity is transient and has no account reset time, and bounded timed waits avoid an operator-only lane hold. Alternatives: usage-limit with an unknown reset (rejected: would immediately write an indefinite account HOLD); ordinary crash recovery (rejected: repeated capacity refusals would still route and hold the lane).

Confirmed: the named regression command failed before the fix with recover instead of end, and with
playbook-unknown/route instead of retry. The terminal Codex reader now classifies capacity separately from
quota, including the queue-ejection recovery path's earlier crash branches. Independent review exposed that
the live program park writer also needs to establish the timed shared HOLD: a second regression failed with
no hold, then passed after publishing the hold before health. Tests cover reload/wait/expiry, duplicate endings,
longer and untimed account holds, and a refusal of untimed capacity parks. All five targeted regressions pass;
final-head CI supplies the suite-green evidence in the pull request body, without a local suite run.
