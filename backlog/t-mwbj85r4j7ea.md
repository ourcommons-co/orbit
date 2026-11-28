---
id: T-MWBJ85R4J7EA
title: Land a pull request at once when nothing else is waiting or under test, and batch only when a queue forms
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [T-MWBJ858KUJXC]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`landing.direct` in `.orbit/config.json` takes `never` (the default: today's behaviour, unchanged) or `when-idle`; any other value is refused by config validation with the two values named. With `when-idle`, the lander is idle when no batch is under test or held, the base is not red, the spending hold is off and the default branch's newest run is complete. Idle with exactly one ready, settled pull request that is not backlog-only: the lander checks that it merges cleanly onto the base (a conflict is handed back as today) and lands it with `gh pr merge <n> --merge --match-head-commit <pinned sha>`, records the landing (`mode: direct`, the merge commit, `landed_at`) and starts nothing else until the push run on that merge commit is judged. The test 'a lone ready pull request lands at once when the lander is idle' in tests/land-path.test.mjs drives the tick for the landing, for `never`, for a moved head (no merge) and for a conflict."
    check:
      command: "grep -q 'a lone ready pull request lands at once when the lander is idle' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "With `when-idle`, a queue is batched without the fill wait: idle with two or more ready pull requests, the lander builds a batch on that tick (up to the batch size, barrier rule unchanged) and never waits for size or for the maximum wait; pull requests that become ready while a run is in flight, a batch's or a direct landing's, wait for its verdict and are then landed by the same two rules. A red push run after a direct landing pauses landing under the existing red-base rule, and its record names the pull request that landed. The test 'a queue is batched at once and a run in flight is waited for' in tests/land-path.test.mjs covers two ready when idle, arrivals during a batch run, arrivals during a direct landing's run, and the red run."
    check:
      command: "grep -q 'a queue is batched at once and a run in flight is waited for' tests/land-path.test.mjs && node --test tests/land-path.test.mjs tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/LAND.md has a section headed 'Landing at once when idle' that says what the setting trades (the commit on the default branch after a direct landing is tested by its own push run after it lands, not before), how it is bounded (one unjudged landing at a time, the red-base pause, version tags only from a green full run) and how to turn it off. docs/CONFIG.md lists the key beside `landing.authority`; AGENTS.md says the lander has two landing actions where the setting is on; docs/plans/target-architecture.md section 4 notes the amendment. `.orbit/config.json` sets `landing.direct: when-idle` for Orbit, and changelog.d/t-mwbj85r4j7ea.md says the default is `never` and nothing changes for a project that does not set it."
    check:
      command: "grep -q 'Landing at once when idle' docs/LAND.md && grep -q 'landing.direct' docs/CONFIG.md && grep -q 'when-idle' .orbit/config.json && test -f changelog.d/t-mwbj85r4j7ea.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land.mjs, from: T-MWBJ858KUJXC }
    - { kind: path, ref: ops/land_path.mjs, from: T-MWBJ858KUJXC }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: doc, ref: docs/plans/target-architecture.md }
  outputs:
    - { kind: interface, ref: "landing.direct", ac: [AC1] }
    - { kind: interface, ref: "ops/land_path.mjs landTick", ac: [AC1, AC2] }
    - { kind: doc, ref: docs/LAND.md, ac: [AC3] }
  effects:
    writes: [ops/land.mjs, ops/land_path.mjs, plugin/lib/config.mjs, .orbit/config.json, tests/land-path.test.mjs, tests/land-shadow.test.mjs, docs/LAND.md, docs/CONFIG.md, AGENTS.md, docs/plans/target-architecture.md, changelog.d/t-mwbj85r4j7ea.md]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.979242, session: 43f89796-2e68-449f-8118-f664b98cb9f8, usage: { input: 98, cache_creation: 232603, cache_read: 7624619, output: 42486 }, context_pct: 20.1 }
---

On the lander's one day live there was no queue to batch: pull requests became ready at 0.8 an hour and a batch run
takes 27 minutes, so batching pays only above about 2.2 an hour. The lander still made each one wait for a batch
and then for a full run before it landed. This task lets it land a lone pull request on the check it has already
passed, and batch only when two or more are waiting.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## Why

A replay of the 18 pull requests pinned on 2026-11-10, with a 27-minute run and no spending pause. Minutes from the
pin to landed, median and p90; "runs" is full runs started.

| Policy | Runs | Median | p90 |
|---|---|---|---|
| Today: wait for 3, or 20 minutes | 11 to 12 | 43 | 52 |
| Batch at once whenever idle | 16 | 33 | 54 |
| Each alone, one after another | 18 | 40 | 74 |
| What happened: the nine the lander landed | 9 | 48 | 56 |
| What happened: the eight merged by hand after the pause | | 459 | |

- **The run is the floor.** Any policy that tests before landing costs at least one 27-minute run per pull request
  that arrives alone, and removing the fill wait alone buys about ten minutes of median for four or five more runs.
- **The check a pull request has already passed takes 8 to 15 minutes**, and before the lander a clean pull request
  merged 15 minutes after it opened at the median.
- **A direct landing costs the same run a batch of one does**: the push run on its merge commit, about 69 Linux
  runner-minutes. The extra cost over today is the batches of two or three that would have shared a run: about four
  or five runs a day at this volume, an estimated $1.80 a day once macOS is off landing (CH-MWBIV9JIE0RZ).

## What it trades

docs/plans/target-architecture.md section 4 sets one requirement on landing: the tip of the default branch is a
commit that was tested before it landed. A direct landing gives that up for the one pull request: its merge commit
is tested by its own push run afterwards. What bounds it:

- One unjudged landing at a time. Nothing else lands until that run is judged, so a red run names one pull request.
- The red-base rule (docs/LAND.md, 'Red base: one rule') already stops landing on a red base.
- `orbit update` moves only to a version tag, and a tag needs a green full run, so a red commit reaches no machine.
- The setting is one value, `never` by default.

How often a merge passed its own check and then broke `main`: 30 push runs on `main` were red in the 16 days to
2026-11-10, 23 of them on runtime merges, and their causes were not diagnosed (flake, an interaction, or a real
miss of the pre-screen). T-MW3D1IG4VN7T's replay measures that rate; NF-MWBGD08LSJCB (`orbit pr audit`) reports pin
to landed and red-after-landing so the setting can be judged after a week and turned off if `main` is red more
often than it was.

## Orbit's own setting (2026-11-11)

Orbit's `landing.authority` has been `agents` since 2026-11-11: the operator set it while the lander is fixed. This
task still writes `landing.direct: when-idle` into `.orbit/config.json` (AC3) and leaves `landing.authority` as it
finds it. So the report of an ignored key under `agents` is a note, never a refusal: Orbit's own config must stay
valid in that state. Setting the authority back to `lander` and starting the lander is the operator's
T-MWBO8P55M6AP, which waits on this task.

## What to build

- `landTick` (ops/land_path.mjs:381-414): after the held, red-base and spending checks, read whether the default
  branch's newest run is complete; then one ready, direct; two or more, `compose` with no wait.
- The landing: build the merge locally as a batch does, so a conflict takes the existing hand-back
  (ops/land_path.mjs:369-378), then `gh pr merge --merge --match-head-commit`. The ruleset's required check is
  satisfied by the pull request's own `ci-ok`; the lander process is not a Claude session, so the plugin's guard
  against `gh pr merge` does not apply to it, and agents still never merge.
- A record for a direct landing, in the same folder and shape as a batch record, so `orbit land status`, the cost
  report and the audit read one history.
- Backlog-only pull requests are not landed directly: T-MWBJ858KUJXC's batch costs three runner-minutes and keeps
  the tested commit.

## Tests that prove it

- tests/land-path.test.mjs with its fake git and gh: the tick sequences in AC1 and AC2, asserting the `gh pr merge`
  arguments (the pinned SHA, never `--admin`, never `--auto`), the record, and that no `land/` ref is pushed for a
  direct landing.
- The failure modes: `gh pr merge` refused (the pull request is left ready and the refusal logged, no retry loop);
  the head moved between the settle tick and the merge (`--match-head-commit` refuses, the pull request is dropped
  as today); a crash after the merge and before the record (the next tick sees the pull request merged and writes
  the record); `landing.direct: when-idle` with `landing.authority: agents` (the key is ignored, and config
  validation says so).
- The config test that covers `landing.authority` gains the new key's cases.

## Agent decisions

Agent decision (2026-11-11, yolo): land a lone pull request on its own check and let the push run judge the merge commit afterwards, behind a key that defaults to off and is switched on for Orbit. Why: the operator approved using the lander only when there is a queue, the replay shows no test-first policy gets under the 27-minute run, and the version gate keeps an untested commit off every machine. Alternatives: batch at once whenever idle and keep test-first (rejected: about ten minutes off the median for four or five more runs a day, and the operator asked for cadence); set `landing.authority` back to `agents` when the queue is short (rejected: a manual switch between two rule sets, and agents merging while a batch is under test move its base).

Agent decision (2026-11-11, yolo): one unjudged landing at a time. Why: a red push run then names one pull request, and at 0.8 pull requests an hour the wait rarely applies. Alternatives: land every lone pull request as it becomes ready (rejected: overlapping runs on `main` and landings on a base not yet judged, which is the state the lander was built to end); wait for the push run only when the pull request touched runtime files (rejected: a second rule to explain, for a class that is most of the queue).

Agent decision (2026-11-12, yolo): a merge GitHub refuses for any reason but a moved head ends the record `refused`, leaves the label on, and excludes that head from every later tick until it is pinned again. Why: the task asks for no retry loop, and a new pin at a new head clears it with no operator step. Alternatives: retry the merge on the next tick (rejected: a standing refusal, such as a failed required check, would be retried every minute); take the label off as a conflict does (rejected: the task says the pull request is left ready).

Agent decision (2026-11-12, yolo): `orbit config check` prints the ignored-key note as a `note:` line after `ok`, from a new `configNotes()` beside `validate()`. Why: validation has no warning channel, and a note must never refuse Orbit's own config under `agents`. Alternatives: report it through `validate()` (rejected: every problem there refuses); warn from `loadProject` on every command (rejected: noise on every load, while the setting is deliberate).

Agent decision (2026-11-12, yolo): a direct landing whose merge commit never gets a push run is judged by the base's next completed run on a later commit. Why: otherwise one missing run stops the lander for good. Alternatives: wait forever (rejected: a silent stall); judge it after a timeout (rejected: a clock rule, and no run says nothing about the commit).
