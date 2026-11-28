---
id: BF-MWK1WNTJ42C1
title: "Morse: write the test files its modules name, and test the config check and the hook stepping aside"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/morse-grant.test.mjs, tests/morse-triage.test.mjs and tests/morse-reasoning.test.mjs exist and hold the cases their modules' headers name (grant authorisation and expiry, the triage table in docs/MORSE.md, reasoning-turn validation and budget), moved from or added beside tests/morse-host.test.mjs; every test file a lib/morse header names exists. The test 'every test file a morse module names exists' in tests/morse-grant.test.mjs fails before the change."
    check:
      command: "grep -q 'every test file a morse module names exists' tests/morse-grant.test.mjs && node --test tests/morse-grant.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit config check` refuses a malformed `morse` key (unknown stage, out-of-range waits, unknown inbound), and the Morse hook steps aside at once when the ask guard denies the question. The tests 'config check refuses a malformed morse key' in tests/config.test.mjs and 'the morse hook steps aside for the ask guard' in tests/morse-claude.test.mjs cover them."
    check:
      command: "grep -q 'config check refuses a malformed morse key' tests/config.test.mjs && grep -q 'the morse hook steps aside for the ask guard' tests/morse-claude.test.mjs && node --test tests/config.test.mjs tests/morse-claude.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/grant.mjs }
    - { kind: path, ref: lib/morse/triage.mjs }
    - { kind: path, ref: lib/morse/reasoning.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
  outputs:
    - { kind: path, ref: "tests/morse-grant.test.mjs", ac: [AC1] }
    - { kind: path, ref: "tests/config.test.mjs", ac: [AC2] }
  effects:
    writes: ["tests/morse-grant.test.mjs", "tests/morse-triage.test.mjs", "tests/morse-reasoning.test.mjs", "tests/morse-host.test.mjs", "tests/morse-claude.test.mjs", "tests/config.test.mjs", "lib/morse/*.mjs"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 6.354666, session: 7d4b0c23-b441-4964-9781-6e6a5e78d289, usage: { input: 1058, cache_creation: 149165, cache_read: 3731945, output: 48556 }, context_pct: 16.5 }
---

Headers in lib/morse name tests/morse-{capabilities,grant,launch,reasoning,triage}.test.mjs; none exists (the cases live in morse-host and morse-claude). The version task writes morse-launch and the probe task writes morse-capabilities; this task writes the other three and the two uncovered behaviours. lib/morse is in the write-set only for correcting a header that names a wrong file. Confirm the config test's real file name before writing.

## Root cause

The `Spec:` headers of lib/morse/grant.mjs, triage.mjs and reasoning.mjs named tests/morse-grant, morse-triage and
morse-reasoning.test.mjs, but those cases were written into tests/morse-host.test.mjs when the modules were split out of
the host, and no test checked that a header's spec file exists. Evidence: on the parent commit 2145f494, `ls tests/morse-*`
has no grant, triage or reasoning file, and the new test 'every test file a morse module names exists' failed with
`tests/morse-reasoning.test.mjs (named by reasoning.mjs)` and `tests/morse-triage.test.mjs (named by triage.mjs)` missing
(`node --test tests/morse-grant.test.mjs`, 1 of 5 failing). The two behaviours AC2 names had no test because the `morse`
config key's validation and the hook's `guardRefuses` were added without one; the hook judged yolo from `process.env`
rather than the environment it was given, so no test could turn yolo on for a fixture repository. The fix creates the
three files, moves the cases there, adds the shared existence test, and has `guardRefuses` pass its `env` to `autonomy`
(production is unchanged: the hook passes `process.env`).

## Agent decisions

Agent decision (2026-11-18, yolo): point the review-coverage rows for grant.mjs, triage.mjs and reasoning.mjs at the new test files. Why: a change to one of those modules must select the file that now holds its cases; the host file still exercises them through the host. Alternatives: leave the rows on morse-host (rejected: a grant-only change would not run the grant cases on the pre-screen); copy the cases rather than move them (rejected: two copies of one case drift apart).
Agent decision (2026-11-18, yolo): change one line of lib/morse/claude.mjs so the ask-guard check reads yolo from the env the hook was given. Why: without it the hook cannot be tested stepping aside for a yolo denial, and the headless check beside it already uses that env. Alternatives: set process.env.HOME in the test (rejected: a test that mutates the process environment leaks into every other test in the file); test only the headless path (rejected: AC2 names the guard's denial, which is the yolo path).
