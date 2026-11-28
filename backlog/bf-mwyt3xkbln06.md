---
id: BF-MWYT3XKBLN06
title: Bound the held Aristotle player fixture when its test is interrupted
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: An interrupted speech test holding the player leaves no player or worker within 10 seconds, and the named regression fails before the fix.
    check:
      command: "grep -q 'an interrupted held-player test leaves no player or worker' tests/aristotle-player-leak.test.mjs && node --test tests/aristotle-player-leak.test.mjs tests/aristotle-speech.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/fixtures/aristotle-player.mjs }
    - { kind: path, ref: tests/aristotle-speech.test.mjs }
    - { kind: path, ref: tests/helpers/test-owner.mjs }
  outputs:
    - { kind: path, ref: tests/aristotle-player-leak.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/fixtures/aristotle-player.mjs, tests/aristotle-player-leak.test.mjs, tests/aristotle-speech.test.mjs, "tests/fixtures/review-coverage-extra/*.json"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, after its mint)

Minted by BF-MWX9MNRAR3RJ's run without a spec block, so dispatch would hold it (`spec_missing`); one was added.
AC1's check ran `node --test` on tests/aristotle-player-leak.test.mjs, which this task creates: the runner skips a
missing file and ran the existing speech tests alone, so the check passed with nothing done. It now requires the
named regression, 'an interrupted held-player test leaves no player or worker', first. It fails today.

BF-MWX9MNRAR3RJ added tests/helpers/test-owner.mjs, an owner watchdog for exactly this kind of held fixture
(#1599); reuse it rather than writing a second one. The new test file needs its row in
tests/fixtures/review-coverage-extra/, as the text below says.

Found while auditing BF-MWX9MNRAR3RJ: tests/fixtures/aristotle-player.mjs polls log.hold without an owner check or deadline. tests/aristotle-speech.test.mjs deliberately holds it; t.after speech.close cannot run after SIGKILL. Reproduce interruption and give the helper an independent lifetime bound.


## Evidence and scope

The loop at tests/fixtures/aristotle-player.mjs:5 waits only for log.hold to disappear.
The held-player case in tests/aristotle-speech.test.mjs releases it on its happy path;
the client's t.after speech.close handles assertion failures but cannot run after SIGKILL.
Confirm the interruption leak before fixing; do not expand into production audio behavior.

## Tests that prove it

Add the named interrupted held-player regression in tests/aristotle-player-leak.test.mjs,
with emergency process cleanup and its coverage-map row. Include owner PID reuse or
an unreadable owner probe as a failure mode, then verify ordinary speech playback remains green.

## How

Reproduce before changing the helper, record a root-cause hypothesis, consult the routed
design map, fix the independent lifetime bound, rerun the regression and related speech
tests, search sibling fixtures, and leave suite-green evidence to CI.
