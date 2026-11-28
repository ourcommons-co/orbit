---
id: BF-MV75JDOQFSN9
title: Let the unit's green-base gate wait out an in-progress base CI run instead of ending the run base-red at 20 minutes
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A test stubs the base tip's CI run as in_progress past the gate's old 20-minute deadline and then completing green; the gate keeps waiting and the run starts, and a run that completes red still ends base-red. It fails on the code before the fix (the gate ends base-red at 20 minutes) and passes after it.
    check:
      command: node --test tests/<area>.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the program session during 2026-10-13-1 (and three times in 2026-10-11-3): a unit's pre-flight waits at most 20 minutes for main's CI to be green on the base tip, then ends the run base-red even when that run is still in progress (CI run 38462396550 on c8c01fe took 23 minutes on ubuntu-latest and went green 26 seconds after the gate gave up). The playbook then retries 30 minutes later, so a slow GitHub runner costs the lane half an hour and a boundary session each time. Expected: when the base tip's run is in progress the gate keeps waiting (up to the run's wall clock allowance or a generous ceiling such as 45 minutes), ends base-red only on a completed failure or when no run exists for the tip, and logs the wait. The AGENT.md gate text and docs/BATCH.md's run-ended reasons follow. Surfaces: chain/ready.mjs (the green-base gate), chain/briefs/AGENT.md, docs/BATCH.md, tests/ready.test.mjs, tests/batch-briefs.test.mjs.

Agent decision (2026-10-14, yolo): closed as a duplicate of BF-MV75K811GSP1, which program 2026-10-13-1's boundary minted one minute later with the run's evidence and a program mint slot. Why: one task per gap. Alternatives: keep both (rejected: the plan would carry two units for one fix); close the boundary's copy instead (rejected: it holds the program's mint slot and the run's evidence).
