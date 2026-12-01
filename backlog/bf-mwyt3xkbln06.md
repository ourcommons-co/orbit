---
id: BF-MWYT3XKBLN06
title: Bound the held Aristotle player fixture when its test is interrupted
type: BF
status: DONE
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
    done: true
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
    writes: [tests/fixtures/aristotle-player.mjs, tests/aristotle-player-leak.test.mjs, tests/aristotle-speech.test.mjs, tests/fixtures/review-coverage.json]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22eee-142b-77f0-bfa1-0618d2029674, usage: { input: 44631, cache_read: 575104, output: 4469 }, context_pct: 14.1 }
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

## Reproduction and hypothesis (2026-12-01)

Before changing the fixture, `node --test tests/aristotle-player-leak.test.mjs` against
parent 317a848e61678b15eb9b733dc90e137e2b35652d failed both new cases: the interrupted
held-player case reported player 71671 or worker 71669 surviving the 10000 ms bound;
the reused-owner case reported a live held player after 3000 ms. Emergency cleanup
ended each fixture's process group after the assertions.

Root-cause hypothesis: tests/fixtures/aristotle-player.mjs:5 polls only the hold file,
so SIGKILL of the test-file owner bypasses t.after and leaves that timer alive forever.
The worker reads stdin and should exit on its owner's pipe closing. Confirm by adding
the shared test-owner watchdog and observing both child PIDs exit within 10 seconds;
refute if either survives despite the watchdog, then investigate before broadening scope.

Agent decision (2026-12-01, yolo): use exitWithTestOwner with an 8000 ms ceiling, capturing the parent identity by default and allowing an explicit fixture owner token for PID-reuse tests. Why: the shared helper already handles death, zombies, PID reuse and unreadable probes, and the ceiling fits the 10-second criterion. Alternatives: a new watchdog (rejected: duplicates the existing helper); only t.after cleanup (rejected: SIGKILL cannot execute it).

## Cause and verification

The watchdog confirmed the hypothesis: with the fixture change the interrupted test's
player and worker exited 499 ms after owner SIGKILL; all 32 regression and speech tests
passed. PID reuse exits cleanly; with ps unavailable through an empty PATH the held
player still exits at its 8000 ms ceiling (observed 8148 ms including startup).
The eight-second maximum is independent of both the hold file and owner probe.

Consulted docs/DESIGN-MAP.md: the routed project/design-map retrieval engine is retired;
used direct source inspection and the established tests/helpers/test-owner.mjs pattern.
Sibling search covered tests/fixtures/aristotle* and tests/aristotle*.test.mjs: other
held-player callers use this same fixture and inherit its bound. The worker consumes
stdin and exits on owner pipe closure. No additional unbounded sibling fixture found.
No production audio behavior changed. AC2 remains pending final-head CI; closure is
proposed conditionally on its required ci-ok result, with no local full-suite run.

Agent decision (2026-12-01, yolo): register the fixture regression in tests/fixtures/review-coverage.json instead of an extra-map file. Why: current main explicitly requires zero hand-maintained extra maps (tests/test-affected.test.mjs:18), superseding the task's older location guidance. Alternatives: retain the extra map (rejected: fails the repository invariant); refactor the executable fixture solely to allow a static import (rejected: adds unnecessary runtime structure to this small fix).

The first broader local run passed 244 of 245 tests, including all Aristotle callers;
the sole failure was the retired extra-map location. Moved the row to the canonical
map without changing the fixture fix, and reran the final affected selection.
