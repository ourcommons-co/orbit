---
id: T-MWBO8P55M6AP
title: Set landing back to the lander, with direct landing when idle, and start it
type: CH
status: WONTFIX
owner: operator
stream: implement
kind: docs
points: 1
depends_on: [T-MWBJ85R4J7EA]
blocked_reason: null
unblock: { kind: decision, effort: easy }
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "`.orbit/config.json` sets `landing.authority: lander` and keeps `landing.direct: when-idle`, and `orbit land status` on the operator's machine reports the lander running in live mode on the day that change merges. docs/BATCH.md says Orbit's own repository hands landing to the lander again, with the date, in place of the sentence that says it has been `agents` since 2026-11-11."
    check:
      command: "grep -q '\"authority\": \"lander\"' .orbit/config.json && grep -q 'when-idle' .orbit/config.json && ! grep -q 'agents. since 2026-11-11' docs/BATCH.md"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "docs/plans/pr-pipeline.md, under 'Before anything lands', has a line beginning 'Landing returned to the lander on' with the date, the `orbit land status` line read after the start, and the first pull request the lander landed afterwards (its number, direct or batch, and minutes from pin to landed). If the operator decides to keep `agents`, the same section says so and why, and this task closes WONTFIX."
    check:
      command: "grep -q 'Landing returned to the lander on' docs/plans/pr-pipeline.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .orbit/config.json }
    - { kind: doc, ref: docs/LAND.md }
    - { kind: interface, ref: "orbit pr audit" }
  outputs:
    - { kind: path, ref: .orbit/config.json, ac: [AC1] }
    - { kind: doc, ref: docs/plans/pr-pipeline.md, ac: [AC2] }
  effects:
    writes: [.orbit/config.json, docs/BATCH.md, docs/plans/pr-pipeline.md]
    changes: [config-schema]
  capabilities:
    required: [gh-api]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added.

**Its conditions are met; the decision is open.** Every task step 1 waits on is DONE, so step 1 is out of date.
The config still says `landing.authority: agents` with `direct: when-idle`, unchanged since #1248.

**What has changed around it.** Unattended work is now launched by Morse, one headless dispatch per task, and
nothing in Morse starts or reads the lander. Under `lander`, every worker would pin its tested head and stop, and
nothing would land until someone ran `orbit land start`. That has happened before: two pull requests sat pinned
with no lander running. And a merge-queue trial (T-MW01MNX6XX1B) needs the opposite setting. So the operator's
choice is between returning to the lander and keeping it running, or declining this task; AC2's wording already
allows a recorded decision either way.

**The operator's step:** `orbit land start` is the operator's command on the operator's machine. An agent can
measure the baseline under `agents` with `orbit pr audit`, prepare the config and docs change, and write AC2's
record afterwards. Both checks fail today. `.orbit/config.json` is on the Router's high severity list, hence
`consequence: high`. EN-MWBIJKL3KCMK waits on this task and CH-MWBIVADHBFA5 as its last two members.

Orbit's own `landing.authority` has been `agents` since 2026-11-11: the lander was stopped and slower than what it
replaced, and the operator chose to let agents merge their own pull requests while it is fixed
(docs/plans/pr-pipeline.md, "Before anything lands"). This task is the way back: the setting and the start of the
lander, done together, by the operator.

Operator decision (2026-11-11): "Yes, prepare the landing.authority PR. Also id like to avoid drain on this one, just tell me which tasks to dispatch when (and whether to use the router's suggestion or manually go to a certain model)."

## Why it is the operator's

Two things have to be true at once, and an agent can make only one of them true:

- The setting says `lander`, so sessions apply `ready-to-land` and the guard refuses `gh pr merge`.
- A lander is running to pick those pull requests up. Nothing starts the lander for you (docs/LAND.md): `orbit land
  start` is the operator's command, on the operator's machine.

With the first and not the second, every pull request waits on nothing: on 2026-11-11 eight were merged by hand
after 459 minutes. So no agent task changes the setting, T-MWBJ85R4J7EA included.

## Steps

1. Wait for T-MWBJ85R4J7EA, which lets the lander land a lone pull request at once and has already written
   `landing.direct: when-idle`. The three lander tasks after it (T-MWBJSKG0V1O2, T-MWBJ865HC7E2, T-MWBJ86O7B52P)
   make a hold and a stop do less harm; waiting for them too is the safer moment and the operator's choice.
2. Read what the fixes changed before trusting them: `orbit pr audit` (NF-MWBGD08LSJCB) for time to merge and red
   runs under `agents`, which is the figure the lander has to beat.
3. `orbit update` on the machine that runs the lander, so it has the fixed lander.
4. Open a pull request that sets `landing.authority` to `lander` in `.orbit/config.json` and updates the sentence in
   docs/BATCH.md. Merge it, pull the main checkout, then `orbit land start` and read `orbit land status`.
5. Record the line in docs/plans/pr-pipeline.md (AC2). An agent can write that record from the lander's batch
   records once steps 3 and 4 are done.

To go back again: set `landing.authority` to `agents` through a pull request and `orbit land stop`.

## What changes for agents that day

Sessions read the setting from the main checkout when they start. A session started before the switch keeps merging
its own pull request; one started after it hands off. Both are safe while the lander runs: it takes only open pull
requests that carry `ready-to-land` (ops/land.mjs). The standing grant (`batches/STANDING-GRANT.md`) already names the `lander` handoff, so
BATCH runs under it work again from that day.

## Agent decisions

Agent decision (2026-11-11, yolo): make the return to the lander an operator task that waits on T-MWBJ85R4J7EA alone. Why: the setting is safe only with a lander running, which only the operator can start, and that task is the first point at which the lander is no slower than agents merging for a lone pull request. Alternatives: let T-MWBJ85R4J7EA set the authority back when it lands (rejected: an agent's merge would point every new session at a lander that is not running, the state measured at 459 minutes); make it wait on the whole lander series (rejected: the last three tasks soften a hold and a stop and do not decide whether the lander is faster, so the wait is the operator's choice, written in the steps).

Agent decision (2026-11-11, yolo): add this task to the initiative EN-MWBIJKL3KCMK as its twenty-first member. Why: the initiative's title is to settle the landing path, and with the setting on `agents` its lander tasks change nothing on this repository until this step is taken. Alternatives: leave it beside the initiative like the merge queue trial (rejected: the initiative would close with the fixed lander never switched on or the choice never recorded); fold it into T-MWBJ86O7B52P, the last lander task (rejected: that task is an agent's and could then never close on an agent's work).

Operator decision (2026-12-04): close WONTFIX; keep landing.authority: agents auto-merge without a GitHub Merge Queue. Catch-up merges fell 45 -> 5 after #1155, and 6-worker drains land cleanly without pinned-PR stalls.
