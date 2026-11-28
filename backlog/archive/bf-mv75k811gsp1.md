---
id: BF-MV75K811GSP1
title: Let the green-base gate outlast main's CI after a merge instead of stopping base-red at 20 minutes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-13-1, run: 2026-10-13-1-fixtures-0-2, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With the base's CI run still in progress on the tip when the member agent reaches the green-base gate, the gate no longer stops base-red while that run is within the time the repository's CI normally takes: chain/briefs/AGENT.md's gate rule names a wait bound that covers main's measured end-to-end CI time (queue plus the slowest test job, about 22 minutes on 2026-10-13) or reads it from configuration, and says a run that is still going at the bound is reported as base-pending, not base-red. A test in tests/batch-briefs.test.mjs pins the new rule (it fails on the current 20-minute text and passes after) and chain/ready.mjs keeps treating an in-progress base as base-pending."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/ready.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found at a boundary of program 2026-10-13-1 under program mint slot 4. The boundary merged #280 at
c8c01fe at 20:23 UTC and started run 2026-10-13-1-fixtures-0-2. Unit 3's agent reached the green-base
gate at about 20:25; main's CI run 38462396550 was queued at 20:23:12, started its jobs at 20:31:46,
and its ubuntu-latest suite ran 20:32:03 to 20:45:40. The agent stopped at 20:46:01 with "base-red:
green-base gate timed out after 20 minutes ... ubuntu-latest remains in_progress"; the run concluded
success at 20:46:02. The playbook's base-red retry then cost a 30-minute wait and a fresh agent.

The gate rule is chain/briefs/AGENT.md:58: "Runs still going: wait for them (up to 20 minutes, polling
in the foreground)". A run that is still going is not red; stopping with the base-red code sends it
down the red path.

Root-cause hypothesis: the 20-minute bound predates the suite's growth; main CI now takes about
22 minutes after a merge, longer when runners queue. Confirm from the last ten main runs'
createdAt-to-updatedAt times (`gh run list --branch main --json createdAt,updatedAt`) before choosing
the bound; prefer a stop code that says pending over a longer fixed number if the playbook has one.

Cause, confirmed (2026-10-14): the twelve main runs from 2026-10-13 18:51 to 2026-10-14 00:37 UTC took 10 to 25
minutes from creation to conclusion (the slowest queued behind the previous merge's run, which CH-MV7HZZSETTUQ
removes), so a 20-minute bound stopped a healthy wait as red. Fix, with NF-MV7HZZWWS599: the gate is
`orbit chain base-verdict`, whose rule reports a run still going as `pending` (with `past_bound` after 35
minutes, from those measurements) and never as red; the brief maps `past_bound` to the new `base-pending` stop
code, which the playbook retries at 2, 4 and 8 minutes; a tip whose tree equals the merged pull request head's
green run is green without the wait at all. chain/ready.mjs keeps treating a pending base as `base-pending`
(unchanged). Siblings: none; the only other reader of main's CI is the pre-flight's adapter hook, which the same
module now serves.
