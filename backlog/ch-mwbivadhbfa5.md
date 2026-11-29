---
id: CH-MWBIVADHBFA5
title: Register an owned Mac as the macOS runner and set CI_MACOS_RUNNER
type: CH
status: WONTFIX
owner: operator
stream: implement
kind: docs
points: 2
depends_on: [CH-MWBIV9V2KUIT]
blocked_reason: null
unblock: { kind: external, effort: hard }
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/macos-owned-runner.md records the switch: the date `CI_MACOS_RUNNER` was set, the output of `node ops/macos_runner_check.mjs --json` on the machine, the first scheduled and the first requested `test-macos-full` run on it (run id, duration, result) beside the hosted medians, the queue wait observed, and the estimated hosted macOS dollars for the seven days before and after from `orbit land costs` or the Actions meter. If the operator decides against an owned runner, the same file says so and why, and this task closes WONTFIX."
    check:
      command: "test -f docs/research/macos-owned-runner.md && grep -q 'CI_MACOS_RUNNER' docs/research/macos-owned-runner.md"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "docs/BATCH.md says which runner the repository uses as of that date, and `.orbit/config.json` sets `chain.headroom.macosConcurrency` to the number of owned runners, in place of the 50 it holds for hosted runners today."
    check:
      command: "jq -e '.chain.headroom.macosConcurrency | type == \"number\" and . >= 1 and . < 50' .orbit/config.json"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: interface, ref: "node ops/macos_runner_check.mjs --json" }
    - { kind: doc, ref: docs/BATCH.md }
  outputs:
    - { kind: doc, ref: docs/research/macos-owned-runner.md, ac: [AC1] }
    - { kind: path, ref: .orbit/config.json, ac: [AC2] }
  effects:
    writes: [docs/research/macos-owned-runner.md, docs/BATCH.md, .orbit/config.json]
    changes: [ci-workflow]
  capabilities:
    required: [gh-api, macos-only, node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added.

Nothing has been done: the repository has no self-hosted runner and no `CI_MACOS_RUNNER` variable, and
`.orbit/config.json` still holds `macosConcurrency: 50`. The prerequisite CH-MWBIV9V2KUIT is DONE, so the check
script (ops/macos_runner_check.mjs) and the procedure in docs/BATCH.md exist, and the workflow already reads the
variable for the full macOS job.

**The operator's step:** provide a dedicated or rebuildable Mac, register it under one exclusive label in a runner
group limited to this repository, and set the variable. Those need hardware and a repository setting. An agent can
open the concurrency change, ask for and watch the run on `main`, and write the research note from the run ids.

Both checks fail today. AC2's check accepted any value but 50, a deleted number included; it now requires a
number from 1 to 49. docs/research/macos-owned-runner.md is created by this task. `.orbit/config.json` is on
the Router's high severity list, hence `consequence: high`. EN-MWBIJKL3KCMK waits on this task and on
T-MWBO8P55M6AP as its last two members.

The operator's half of the owned runner: provide the machine, register it and set the repository variable. An agent
cannot do any of it (a purchase or a spare machine, a physical install, a repository setting), so this task is
skipped by a drain and waits for the operator.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## Steps

The procedure is docs/BATCH.md, 'Switching on an owned macOS runner' (written by CH-MWBIV9V2KUIT). In short:

1. A Mac that can stay on, with an account used for nothing else, or a machine rebuilt for the purpose.
2. Register it to the repository with one exclusive label, in a runner group restricted to this repository.
3. On it, from a fresh checkout: `node ops/macos_runner_check.mjs`. Fix what it names.
4. Set `chain.headroom.macosConcurrency` in `.orbit/config.json` through a pull request.
5. `gh variable set CI_MACOS_RUNNER --body <label>`, then request one full run on `main` and watch it.
6. Record the result in docs/research/macos-owned-runner.md. To go back: `gh variable delete CI_MACOS_RUNNER`.

## What it is worth

About $141 a month of hosted macOS at the pace measured 2026-11-06 to 2026-11-11 ($52 scheduled, $89 requested;
estimates from job minutes), once CH-MWBIV9JIE0RZ has taken the Darwin subset off landing. It also ends the late
scheduled starts (4 to 8.5 hours in that window), which is what makes agents request full runs by hand
(T-MWAJ5WWUXXIW). Against it: the machine, its upkeep, and version tags that wait whenever it is offline.

An agent can write the record in step 6 from the run ids once the operator has done steps 1 to 5.

## Agent decisions

Agent decision (2026-11-11, yolo): mint the operator's step as its own task after the two agent tasks. Why: it needs hardware and a repository setting, so it would otherwise block the tasks an agent can finish, and schedule-only placement already removes half the spend without it. Alternatives: fold it into CH-MWBIV9V2KUIT (rejected: that task could then never close on an agent's work); leave it as a line in the plan (rejected: an initiative's delivery map shows only tasks, and the operator asked for the owned runner as one of two acceptable outcomes).
