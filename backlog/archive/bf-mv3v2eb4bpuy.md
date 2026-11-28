---
id: BF-MV3V2EB4BPUY
title: A cancelled CI run on a superseded base tip is not base-red
type: BF
status: WONTFIX
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-2, unit: 2 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: chain/briefs/AGENT.md's gate step (section 1, "The base branch must
      be green") no longer counts a `cancelled` run as failed. When the tip's
      runs include a cancelled one, the agent fetches the base again. If the
      base has moved, it checks the new tip's runs instead, waiting as for runs
      still going. If the tip has not moved, a cancelled run is base-red as
      before. tests/batch-briefs.test.mjs pins this wording, and the test
      fails on the brief before the change.
    check:
      command: node --test tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: chain/ready.mjs's base CI reading (`baseCi`, which gives `base-red`
      for a red or indeterminate tip) applies the same rule. A cancelled run on
      a tip that is no longer the base's head is not red; the current head's
      runs decide. A test in tests/ready.test.mjs (or the test file that covers
      `baseCi`) gives a cancelled run on a superseded tip, and a green or
      pending run on the new head, and asserts no `base-red`. It also asserts
      that a cancelled run on the current head still blocks. If ready.mjs
      already reads only the current head, the test pins that and the unit
      says so in its pull request.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
---

Found by program 2026-10-11-3's boundary after run 2026-10-11-3-tooling-0-2 ended at unit 2's gate; minted under
mint slot 3.

Unit 1 (PR #175) merged as f5e6c9a and main's push CI started (Actions run 38142923009). The boundary session then
merged #176 (backlog-only, c674435), and main's CI concurrency cancelled the f5e6c9a run's ubuntu job at 13:28:31Z.
The successor's gate read the cancelled run on f5e6c9a and stopped with `base-red: green base not established on
f5e6c9a ... cancelled on ubuntu-latest`, ending the run. The playbook's `retry` restarts it, but each boundary merge
while a unit's merge commit is still under CI can repeat this, costing a run end and a retry from the cap.

A cancelled run says nothing about the tree: the commit that superseded it is the one to check.

Agent decision (2026-10-11, yolo): closed as a duplicate of BF-MV3V41DJK1ZV, which #178 lands with both layers (the workflow keeps every merge commit's run on main; AGENT.md treats a cancelled run as no verdict). AC1 holds but for the unmoved-tip ending: the brief says re-run the cancelled run rather than stop base-red, since nothing newer will ever run on an unmoved tip. AC2 has nothing to change: chain/ready.mjs reads no CI itself; `baseCi` comes only from a project adapter's `baseCiStatus`, Orbit has no adapter, and the default is "not checked: green". Why: one fix, one task; the second mint came from the boundary session minutes after the first. Alternatives: keep both open (rejected: the same work twice).
