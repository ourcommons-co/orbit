---
id: T-MWBJ84XK43LQ
title: "Stop the lander testing a batch it cannot land: settle before taking a pull request, and watch heads and base during the run"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: [T-MWB6SYI2NK2T, CH-MWBIV9JIE0RZ]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The lander takes a pull request into a batch only when it has seen it ready at the same head on the tick before: a pull request first seen ready on this tick waits one tick, and one whose head moved between the two ticks is dropped and told so as today, with no batch pushed. The settle is counted from when the lander first saw the head ready, so it adds at most one tick (60 s) and nothing to a pull request that has already waited. The test 'a pull request whose head moves a moment after its pin is never put under test' in tests/land-path.test.mjs replays the shape of batch b-358866745199 (a push 21 s after the label) over two ticks and asserts that no `land/` ref is pushed. It fails on the code before the fix."
    check:
      command: "grep -q 'a pull request whose head moves a moment after its pin is never put under test' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "While a batch's run is pending, each tick compares every member's head on origin (`refs/pull/<n>/head`, read with one `git ls-remote`, no API call) with the head the batch was built from, and the base with the batch's `base_sha`. On a moved or closed member, or a moved base, the lander cancels the run, deletes the batch branch, marks the record `rebuild` with the reason, and builds again on the next tick from what is still ready; the moved pull request gets the existing `dropped from the landing queue` comment. A run that has already completed is judged as today. The test 'a batch whose member or base moves under test is cancelled, not run to the end' in tests/land-path.test.mjs covers a moved member, a merged-by-hand member and a moved base, and asserts the cancel and the rebuild."
    check:
      command: "grep -q 'a batch whose member or base moves under test is cancelled, not run to the end' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "The hand-off rule says, where an agent reads it, that the pin is the last thing it does: every commit, task-file record included, is pushed before `ready-to-land: <sha>`, and nothing is pushed after it unless the lander comments. `LANDER_RULE` in plugin/lib/autonomy.mjs and chain/briefs/AGENT.md step 5 both carry the sentence. The test 'the lander rule says to push nothing after the pin' in tests/autonomy.test.mjs asserts it in both texts."
    check:
      command: "grep -q 'the lander rule says to push nothing after the pin' tests/autonomy.test.mjs && node --test tests/autonomy.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. docs/LAND.md, 'The conflict and the moved head', describes the settle tick and the cancel."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land.mjs, from: T-MWB6SYI2NK2T }
    - { kind: path, ref: ops/land_path.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: chain/briefs/AGENT.md }
  outputs:
    - { kind: interface, ref: "ops/land_path.mjs landTick", ac: [AC1] }
    - { kind: interface, ref: "ops/land_path.mjs advance", ac: [AC2] }
    - { kind: interface, ref: "plugin/lib/autonomy.mjs LANDER_RULE", ac: [AC3] }
  effects:
    writes: [ops/land.mjs, ops/land_path.mjs, plugin/lib/autonomy.mjs, chain/briefs/AGENT.md, tests/land-path.test.mjs, tests/land-shadow.test.mjs, tests/autonomy.test.mjs, docs/LAND.md]
    changes: [cli-surface, chain-brief]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 8.056028, session: 4e840511-470c-41d9-98da-230617b51f9e, usage: { input: 1292, cache_creation: 186021, cache_read: 7090552, output: 51001 }, context_pct: 21.7 }
---

The lander spends a full batch run on a tree it can no longer land, and finds out only when the run is green. Of
the nine batch runs on 2026-11-10, its one day live, two went that way: about 140 runner-minutes and the two longest
avoidable waits of the day.

## What happened (lander journal and runs, 2026-11-10)

- **b-358866745199.** The agent for #1229 applied `ready-to-land`, pinned its head, and 21 seconds later pushed one
  more commit (a task-file record). The lander had already built the batch. The run went green about 13 minutes
  later; only then did `fastForward` compare heads (ops/land_path.mjs:272-275) and rebuild with `withdrawn or moved:
  #1229`. About 70 runner-minutes and 13 minutes of queue time bought nothing.
- **b-635d0c8d5e64.** While its run was in flight, two of its members were merged by hand. The run finished green on
  a tree whose base and members had both moved. The record is still `testing` and the branch `land/b-635d0c8d5e64`
  is still on origin as of 2026-11-11.

Cause, from the code: `advance` (ops/land_path.mjs:335-348) only polls the run while it is pending, and `landTick`
returns as soon as it finds a `testing` record (:384-385), so nothing looks at the queue or the base until the run
ends. `triage` (ops/land.mjs:73-90) takes a pull request the moment its pin matches its head.

## Fix direction

- **Settle.** Remember, per pull request, the head the lander last saw ready (the lander's state folder already holds
  per-batch records). A pull request joins a batch only if that head equals the head it is ready at now. Counting
  from first-seen keeps the cost to one tick; counting from the pin would re-delay every pull request that waited
  for a previous batch.
- **Watch.** In `advance`, before returning `testing`, read the members' heads and the base. `git ls-remote origin
  refs/heads/<base> refs/pull/<n>/head ...`, naming each member, is one call to the git remote and none to the GitHub API pool every session
  shares. On a move: `gh run cancel`, then `rebuild` (ops/land_path.mjs:246-251), which already deletes the branch.
- **The rule.** One sentence in `LANDER_RULE` (plugin/lib/autonomy.mjs:66) and in chain/briefs/AGENT.md step 5
  (lines 374-375), which is one brief section. The settle tick is what holds; the sentence is for the harness that
  runs no plugin hook and for the reader of a `dropped` comment.

This task changes `triage`'s caller and `advance`; T-MWB6SYI2NK2T changes `triage` itself, so it lands first. CH-MWBIV9JIE0RZ
lands first too: it takes the macOS jobs out of what `advance` and `judgeRed` wait for and read, in the same two files
and the same test file, and the two would conflict if they ran side by side.
T-MWBJ858KUJXC (the backlog-only lane) builds on the first-seen record this adds.

## Tests that prove it

- tests/land-path.test.mjs drives `landTick` with its fake git and gh, as it does today: two ticks for the settle
  (ready at head A, then head B: no push; ready at A twice: pushed on the second), and for the watch a pending run
  with a moved member, a member merged by hand, and a moved base, asserting `gh run cancel <id>`, the deleted ref,
  the `rebuild` state and its reason.
- The failure modes: a pull request ready at the same head on both ticks is not delayed a second time after a
  rebuild; a completed green run whose member moved in the same tick still takes today's `fastForward` path and
  lands nothing; a failed `ls-remote` does not cancel anything (the tick throws and the next one reads again).
- tests/autonomy.test.mjs reads both rule texts.

## Root cause (2026-11-11)

Hypothesis, stated before the fix: `landTick` (ops/land_path.mjs) took a pull request the moment `triage` read its pin
equal to its head, with no memory of the tick before, and `advance` returned `testing` on a pending run after reading
only the run's status, never the members' heads or the base. Evidence that confirmed it: the two new tests in
tests/land-path.test.mjs, run on the parent commit 5c0604fb with
`node --test --test-name-pattern='never put under test|cancelled, not run to the end' tests/land-path.test.mjs`, failed
as predicted (the first tick answered `testing` where `idle` was expected and pushed a `land/` ref; the pending-run tick
answered `testing` where `rebuild` was expected, with no `gh run cancel`), and the code at the named lines
(`nextBatch(batchCtx, triage(readPulls(ctx), ...))` and `if (pending) return tell(record, 'testing', ...)`) matched the
journal of b-358866745199 and b-635d0c8d5e64. The fix adds the memory (`seen.json`, read before and written on each
build tick, consulted through `nextBatch`'s `exclude`) and the read (`movedUnderTest`, one `git ls-remote` for the base
and every member's head, before `advance` answers `testing`), so each tick judges what it could not see before.

## Agent decisions

Agent decision (2026-11-11, yolo): fix both ends, the settle tick before the batch and the watch during it. Why: the settle removes the one case seen (a push seconds after the pin) at a cost of one minute, and the watch covers every later move for the price of one git call a tick. Alternatives: the rule sentence alone (rejected: the agent that pushed after its pin had the rule to pin its final head, and a Codex session runs no guard); the watch alone (rejected: it would start a run and cancel it 21 seconds later, which still spends the runners' setup and a rebuild).
Agent decision (2026-11-11, yolo): the settle is remembered in `<state>/land/seen.json`, one map of pull request number to the head last seen ready, rewritten on every build tick, and consulted through `nextBatch`'s existing `exclude` hook as the skip reason `settling`. Why: it keeps `triage` and `nextBatch` pure and shadow untouched, one file next to the batch records, and a missing or unreadable file fails safe (everything settles one tick). Alternatives: a `first_seen` field on each batch record (rejected: a pull request that is never batched, such as one dropped on its second look, has no record to carry it); a pin-age threshold (rejected: it would re-delay a pull request that waited for an earlier batch, and the pin's time is the author's clock, not the lander's).
Agent decision (2026-11-11, yolo): the watch detects a merged-by-hand member by the base having moved (its head ref stays), and a closed-not-merged member whose head and base both stay is left to the fast-forward's `readPulls`, as today. Why: that keeps the watch to one `git ls-remote` and no GitHub API call, as the task asks, and a closed member costs only what it cost before (the run completes, then lands nothing). Alternatives: `gh pr list` each testing tick (rejected: one API call per tick per lander against the pool every session shares); reading `refs/pull/<n>/merge` (rejected: GitHub computes it lazily and drops it for a conflicting pull request too, so its absence says nothing).
