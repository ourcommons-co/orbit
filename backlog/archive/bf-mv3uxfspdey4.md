---
id: BF-MV3UXFSPDEY4
title: Make the context-pct CLI tests pass when CHAIN_PROVIDER=codex is set
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-2, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With CHAIN_PROVIDER=codex in the environment (as a Codex unit's agent
      has it), tests/context-pct.test.mjs passes. Its two CLI tests ("CLI
      --transcript prints the percentage ..." and "--session reads the
      transcript from the main checkout's projects folder ...") use synthetic
      Claude transcripts, so they run the CLI as a Claude session (drop or set
      CHAIN_PROVIDER in the child's environment) and no longer inherit the
      caller's provider. chain/context-pct.mjs's provider handling is not
      changed to make them pass. The check fails on the code before the fix.
    check:
      command: CHAIN_PROVIDER=codex node --test tests/context-pct.test.mjs tests/chain-usage.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, with and without CHAIN_PROVIDER=codex set.
    check:
      command: npm test && CHAIN_PROVIDER=codex npm test
      expected_exit: 0
kind: bugfix
actuals: { run: 2026-10-13-1-fixtures-0-1, unit: 1, model: gpt-6.1-sol, pr: 277, cycle_minutes: 56, ci_attempts: 1, first_pass: true }
---

Found by program 2026-10-11-3, run 2026-10-11-3-tooling-0-2, unit 1 (PR #175), under `found`; the program's
boundary minted it under mint slot 2.

`chain/context-pct.mjs` reads `process.env.CHAIN_PROVIDER ?? 'claude'`. Two CLI tests in tests/context-pct.test.mjs
spawn the script with the caller's whole environment, so inside a Codex unit (CHAIN_PROVIDER=codex) they measure a
synthetic Claude transcript as a Codex session and fail; they pass once the variable is removed. Reproduced at the
boundary on f5e6c9a: `CHAIN_PROVIDER=codex node --test tests/context-pct.test.mjs tests/chain-usage.test.mjs`
fails those two tests (23 pass, 2 fail); without the variable all pass.

Look for siblings: other tests that spawn a `chain/` script with `...process.env` and a Claude-only fixture.

Root-cause hypothesis (2026-10-14): the two context CLI fixtures inherit CHAIN_PROVIDER from their caller,
so the Codex reader rejects their Claude JSONL and searches Codex rollouts for their Claude session ID.
On parent be60517, the AC1 command exits 1 with 23 passes and those two failures: the transcript has no
usable Codex usage, and the session path is undefined. Pinning the fixture children's provider to Claude
should make both pass while preserving their missing/empty transcript and invalid-argument assertions.

Confirmed: after pinning the children's CHAIN_PROVIDER to claude, the focused context/usage/regression run
passes all 26 tests with CHAIN_PROVIDER=codex. The new context-pct-env test starts the original fixtures
with Codex exported even in ordinary CI; before the fix it exited 1 on the same two CLI failures.
The production reader and all existing assertions are unchanged. Sibling search: chain-usage already
drops inherited CHAIN_* for Claude fixtures and explicitly selects Codex for its Codex usage/context CLI;
plan-check uses chainEnv, and headroom supplies isolated fixture environments. No additional sibling found.

Agent decision (2026-10-14, yolo): pin each Claude fixture child's provider and add a dedicated Codex-environment regression runner. Why: the fixture format determines its reader and the regression must run in ordinary CI. Alternatives: change the production reader to infer provider from JSONL (rejected: changes runtime behavior outside this task); clear CHAIN_PROVIDER only in the suite command (rejected: hides the fixture defect and leaves CI without regression coverage).

Suite evidence: npm test with the provider unset passed 1755/1755 (515586 ms). The first Codex-exported
suite passed 1754/1755 (511371 ms), failing only the existing BF-MV6LQO9HM6GW case, "live tab status:
a Codex tab follows its rollout and pins the terminal it started in": tests/ops-ui.test.mjs:378,422
reported no first title after watcher readiness. That unchanged case passed alone with Codex exported
(3364 ms). Its repair stays in plan unit 4. The Codex suite is repeated without code or assertion changes.
Both suite child environments omit unrelated CHAIN_*, ORBIT_* and NO_COLOR; the second explicitly exports
CHAIN_PROVIDER=codex, so it verifies this task without acting on live run paths or the later color fixtures.

The next Codex suite also passed 1754/1755 (511608 ms), this time failing only the Claude live-tab
case at tests/ops-ui.test.mjs:378,397 with no first title from its fake session source. The context
regression passed in both red runs. This is recorded as found work; no watcher assertion or wait is changed.

Final verification: the unchanged Claude live-tab case passed alone (2063 ms), and the third Codex-exported
npm test passed 1755/1755 (514641 ms). AC2 is met in both provider environments at normal concurrency.
The read-only review found no issues. Lesson: none; the violated provider-fixture invariant is covered by a test.
