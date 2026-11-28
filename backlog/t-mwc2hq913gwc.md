---
id: T-MWC2HQ913GWC
title: "Lander watch: notice a member closed without a merge while its batch is under test"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [T-MWBJ84XK43LQ]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "While a batch's run is pending, a member closed without a merge (its `refs/pull/<n>/head` and the base both unmoved) is noticed within a bounded number of ticks, at a cost of at most one `gh pr list` per that many ticks, and the lander cancels the run and marks the record `rebuild` with the reason `closed: #<n>`, as the watch in ops/land_path.mjs does for a moved head. The test 'a member closed without a merge under test is cancelled within the watch's bound' in tests/land-path.test.mjs drives it with the fake gh and asserts the cancel and the rebuild."
    check:
      command: "grep -q \"a member closed without a merge under test is cancelled within the watch's bound\" tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/LAND.md, 'The conflict and the moved head', says how a closed member is noticed under test and at what cadence, and no longer says the fast-forward alone finds it."
    check:
      command: "grep -q 'closed: #' docs/LAND.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 3.949345, session: 4d1c0b65-da25-47cd-bdbb-daad81c8ed57, usage: { input: 28, cache_creation: 95509, cache_read: 1470635, output: 11365 }, context_pct: 12.6 }
---

Found while doing T-MWBJ84XK43LQ, which added the watch: while a batch's run is pending, each tick reads the base and every
member's `refs/pull/<n>/head` with one `git ls-remote` and cancels the run on a move. That read touches no GitHub API, so
a member that is closed without a merge, with its head and the base unmoved, is invisible to it: the run finishes, and only
then does the fast-forward's `readPulls` find the member gone and rebuild (`withdrawn or moved`). The cost is a full run
on a tree that cannot land, the same as before the watch, for that one case.

## What to build

A bounded second read in `advance` (ops/land_path.mjs): every N ticks of a pending run (N chosen so the cost is one
`gh pr list` per a few minutes, not per tick, since every session on the account draws on one API pool), read the open
labelled pull requests and treat a member no longer listed as `closed: #<n>`, with the same cancel and `rebuild` as a
moved head. Keep the git read as the per-tick watch; the API read is the slower complement.

## Tests that prove it

- tests/land-path.test.mjs, with the fake gh: a pending run, a member whose row loses its label or disappears from
  prs.json, and ticks up to the bound; assert `gh run cancel <id>`, the deleted `land/<id>` ref, the `rebuild` state and
  the reason. A member still listed is not cancelled, and a failed `gh pr list` on the watch tick throws without cancelling.
- The cadence: ticks under the bound make no `gh pr list` call (the stub's writes show none).

## Agent decisions

Agent decision (2026-11-13, yolo): the bound is `WATCH_PULLS_EVERY = 3` ticks, counted on the batch record as `watch_ticks`. Why: three minutes at the 60 s tick is "a few minutes", and a count on the record survives a lander restart and is driven by ticks alone, as the tests need. Alternatives: a wall-clock stamp on the record (rejected: `advance` takes no clock, and a test would have to fake time across child processes); a counter in the lander's memory (rejected: lost on a restart, and `--once` ticks would never reach the bound).
Agent decision (2026-11-13, yolo): the fake gh appends each `pr list` to writes.jsonl as `op: list`, and takes `fail-list`. Why: the cadence criterion is a count of reads, and the stub's write log is where the tests already look. Alternatives: a separate reads file (rejected: a second log and helper for one op); inferring the read from the record's `watch_ticks` (rejected: a private field, not the read itself).
