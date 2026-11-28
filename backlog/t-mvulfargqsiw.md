---
id: T-MVULFARGQSIW
title: Keep Einstein qualification import alive when its seedling tab closes
status: TODO
owner: agent
stream: implement
kind: bugfix
type: BF
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "After a seedling agent exits, closing its tab during Einstein qualification import does not interrupt the host import: valid verdicts are recorded exactly once, and the landing step still runs. With yolo on, backlog landing starts; with yolo off, the hangup is the declined consent it is today and the decline is recorded, with the verdicts kept. A process-group SIGHUP test fails on the parent code and passes after the fix. Invalid receipts still refuse import and never write qualification state. The tests named 'qualification import hangup: ...' in tests/ops-einstein.test.mjs prove the yolo case, the non-yolo case and the refused receipt."
    check:
      command: "[ \"$(grep -c \"^test('qualification import hangup\" tests/ops-einstein.test.mjs)\" -ge 3 ] && node --test --test-name-pattern 'qualification import hangup' tests/ops-einstein.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/einstein_qualify.mjs }
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: fixture, ref: tests/helpers/ops-fixture.mjs }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: ops/einstein_qualify.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-einstein.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/brainstorm.mjs, ops/einstein_qualify.mjs, tests/ops-einstein.test.mjs, changelog.d/t-mvulfargqsiw.md]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

The host tail in `ops/brainstorm.mjs` invokes `ops/einstein_qualify.mjs` in the tab's foreground shell before
`ops/seedling_land.mjs`. Closing the tab can kill qualification import before it records verdicts or starts
landing. T-MVUELNBCFJ6L detaches landing after consent, but explicitly excludes this earlier command.
No existing open task covers the import's lifetime; T-MVUELNERO5EX covers the landing title only.

Root-cause hypothesis: the foreground import shares the tab's process group and terminal descriptors. A
marker-controlled SIGHUP test against the generated host tail will confirm interruption; a durable receipt
and completed qualification log after tab closure will refute it. Preserve the host-only receipt/provenance
checks and the existing consent boundary; do not put privileged import inside the agent sandbox.

Checked at 43cd7f01 (2026-11-27): the host tail still runs `einstein_qualify.mjs` in the foreground
(ops/brainstorm.mjs line 857) and then `seedling_land.mjs` (line 861). Nothing calls the qualification again after
an interruption, so a killed import is never retried. #978 detached landing and #990 fixed the consent hangup;
neither covers the import. Two corrections to the text below:

- The qualification tests live in tests/ops-einstein.test.mjs, not tests/einstein.test.mjs. The new tests go
  there, each named 'qualification import hangup: ...', and the check counts three of them at the start of a line
  before it runs them by name (a name pattern that matches no test exits 0, hence the count).
- "Landing starts" can hold only with yolo on. Outside yolo, `seedling_land.mjs` reads a hangup as a declined
  consent, and that stays: the fix keeps the import alive, it does not consent for the operator. AC1 now says both.

The fix touches a process group and a tab's hangup in the same tail that BF-MW3DJISP8OAW and BF-MWXCEF9Z925D also
edit (ops/brainstorm.mjs, about lines 845-868): whichever lands second merges `origin/main` first. Complex for
that reason and for the signal handling; no write is on a severity list. Files this task creates:
changelog.d/t-mvulfargqsiw.md.

Tests to write in `tests/ops-einstein.test.mjs`: build scratch repositories and HOME using
`tests/helpers/ops-fixture.mjs` and `withoutOrbitEnv`; exercise the real generated shell tail in its own process
group, pause import at a process boundary, hang up the group, then assert the qualification record and landing
outcome. Repeat with malformed/mismatched receipt data and assert refusal without state mutation. Run the new
regression against the parent once and record the failure. A process-boundary stand-in may coordinate a
marker; do not stub the qualification module itself. Keep logs and cleanup inside the fixture.

Found while implementing T-MVUELNBCFJ6L. Deferred under the dispatch's found-work cutoff: this exposure was
observed in the host tail, not in a red CI run. No runtime changes for qualification belong in that PR.

Agent decision (2026-10-30, yolo): return this cutoff-deferred row to TODO for the overnight lanes. Why: the main Codex queue is empty and the operator asked to clear as much backlog as possible overnight; the cutoff existed to keep siblings from crowding out priority work, which is now done. Alternatives: leave it DEFERRED (rejected: lanes would idle overnight); un-defer every DEFERRED row including CH-MV9F0FMXJBYP (rejected: that row was deferred on 2026-10-15 for its own reason, not the cutoff).
