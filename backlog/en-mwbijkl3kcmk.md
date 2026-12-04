---
id: EN-MWBIJKL3KCMK
title: "Shorten the pull request pipeline: land the audit's fixes, then settle the landing path"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
tags: [initiative-closure]
points: 1
depends_on:
  - T-MWB6SYI2NK2T
  - BF-MWBIW8OHJFBQ
  - CH-MWBIV9JIE0RZ
  - T-MW3D1IG4VN7T
  - NF-MWBGD08LSJCB
  - BF-MWBGD10V1483
  - T-MW2ALAIIIM2N
  - T-MWBJ84XK43LQ
  - EN-MWBGD0IN4P79
  - T-MWBJ858KUJXC
  - T-MWBJ85R4J7EA
  - T-MWBJSKG0V1O2
  - T-MWBJ865HC7E2
  - T-MWBJ86O7B52P
  - CH-MWBIV9V2KUIT
  - T-MWAJ5WWUXXIW
  - T-MW5LI08KRDUP
  - T-MW1G3UHXXI25
  - EN-MW1S8FDF8MPS
  - CH-MWBIVADHBFA5
  - T-MWBO8P55M6AP
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once its drain's report says complete.
    check:
      command: "for f in t-mwb6syi2nk2t bf-mwbiw8ohjfbq ch-mwbiv9jie0rz t-mw3d1ig4vn7t nf-mwbgd08lsjcb bf-mwbgd10v1483 t-mw2alaiiim2n t-mwbj84xk43lq en-mwbgd0in4p79 t-mwbj858kujxc t-mwbj85r4j7ea t-mwbjskg0v1o2 t-mwbj865hc7e2 t-mwbj86o7b52p ch-mwbiv9v2kuit t-mwaj5wwuxxiw t-mw5li08krdup t-mw1g3uhxxi25 en-mw1s8fdf8mps ch-mwbivadhbfa5 t-mwbo8p55m6ap; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: backlog/ch-mwbivadhbfa5.md }
    - { kind: path, ref: backlog/t-mwbo8p55m6ap.md }
    - { kind: doc, ref: docs/plans/pr-pipeline.md }
  outputs:
    - { kind: path, ref: backlog/en-mwbijkl3kcmk.md, ac: [AC1] }
  effects:
    writes: [backlog/en-mwbijkl3kcmk.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

Still open: 19 of its 21 members are DONE. A spec block was added; no check was changed.

The two left are both the operator's: CH-MWBIVADHBFA5 (register an owned macOS runner) and T-MWBO8P55M6AP (return
landing to the lander, or decline). Both were reviewed on 2026-11-27 and say what the operator's step is.
T-MWBO8P55M6AP may close as WONTFIX, which AC1 accepts. The member list in `depends_on` and the list below agree;
none is missing.

Nothing is left besides the close, once both members close: `node ops/backlog_cli.mjs done EN-MWBIJKL3KCMK`. AC1
reads the members' statuses and fails today, as it should. Its text says the initiative "closes once its drain's
report says complete"; the text below says the operator dispatches these by hand, not by a drain, so read that
sentence as "once every member is closed".

The work that follows [the pull request pipeline audit](../docs/research/pr-pipeline-audit-2026-11.md): a pull
request took 7 minutes from open to merge at the median in early October and 34 by 2026-11-10, a quarter of them
failed a check of the body's format, and on its one live day the lander started nine runs to land nine pull requests
while eight more were merged by hand after 459 minutes. The plan is
[docs/plans/pr-pipeline.md](../docs/plans/pr-pipeline.md).

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

Landing, since 2026-11-11: the lander was stopped at 00:01 UTC that day while `landing.authority` still said
`lander`, so nothing could land. The operator then set `landing.authority` to `agents` while the lander is fixed, and
each agent merges its own pull request once `ci-ok` passes. The way back is the operator's T-MWBO8P55M6AP (the plan
page, "Before anything lands").

The operator dispatches this initiative by hand (2026-11-11), not by a drain. `orbit drain <this id> --check` still
shows which members are free and writes nothing; CH-MWBIVADHBFA5 and T-MWBO8P55M6AP are the operator's.

Members, in the order the plan expects them to land: T-MWB6SYI2NK2T, BF-MWBIW8OHJFBQ, CH-MWBIV9JIE0RZ, T-MW3D1IG4VN7T, NF-MWBGD08LSJCB, BF-MWBGD10V1483, T-MW2ALAIIIM2N, T-MWBJ84XK43LQ, EN-MWBGD0IN4P79, T-MWBJ858KUJXC, T-MWBJ85R4J7EA, T-MWBJSKG0V1O2, T-MWBJ865HC7E2, T-MWBJ86O7B52P, T-MWBO8P55M6AP, CH-MWBIV9V2KUIT, T-MWAJ5WWUXXIW, T-MW5LI08KRDUP, T-MW1G3UHXXI25, EN-MW1S8FDF8MPS, CH-MWBIVADHBFA5.

What each chain is for:

- **The body check** (BF-MWBIW8OHJFBQ, T-MW2ALAIIIM2N, EN-MWBGD0IN4P79): accept the harmless record shapes and say
  what is wrong with a rejected one; let a corrected body pass without a new commit; check the body before it is
  published.
- **The lander**, in series because each rewrites the same two files (T-MWB6SYI2NK2T, T-MWBJ84XK43LQ,
  T-MWBJ858KUJXC, T-MWBJ85R4J7EA, then T-MWBJSKG0V1O2, T-MWBJ865HC7E2, T-MWBJ86O7B52P): read the newest check; test
  nothing it cannot land; land task files at once on the cheap path; land a lone pull request at once and batch only
  a queue; stop the review inventory forcing a batch of one; make a hold say what it needs; make a stop and a
  spending pause do less harm. BF-MWBGD10V1483 tells a session when it hands off to a lander that is not running.
  T-MWBO8P55M6AP, the operator's, sets landing back to the lander and starts it once the fixes are in.
- **macOS** (CH-MWBIV9JIE0RZ, CH-MWBIV9V2KUIT, CH-MWBIVADHBFA5): off landing and onto the scheduled full run; then
  an owned runner made safe to switch on; then the operator's switch.
- **What is not yet known** (T-MW3D1IG4VN7T, NF-MWBGD08LSJCB): how often the pre-screen misses what the full run
  catches, which decides the cheaper required check and a lane for tests and documentation; and a command that
  reports these numbers, so each change above is judged before and after.
- **The long tail** (T-MWAJ5WWUXXIW, T-MW5LI08KRDUP, T-MW1G3UHXXI25, EN-MW1S8FDF8MPS): a version when the schedule
  is late, a current timing snapshot, and recovery reruns that do not use up repair rounds.

Related and not a member: T-MW01MNX6XX1B, the operator's trial of GitHub's merge queue, which now holds the
comparison of batching queues.

## Agent decisions

Agent decision (2026-11-11, yolo): one initiative over the twenty tasks, with the research task a member and the merge queue trial named beside it. Why: the operator approved every option as one plan, the research decides two of them, and the trial is conditional on how the fixed lander measures. Alternatives: make the trial a member (rejected: the initiative could then close only on a repository setting the plan recommends against changing yet); two initiatives, fixes and investigations (rejected: the investigations feed the same landing path and a second tracker would split one order of work).

Agent decision (2026-11-11, yolo): order the lander's tasks in one series, after T-MWB6SYI2NK2T and CH-MWBIV9JIE0RZ. Why: each changes `landTick`, `compose` or the red rules in ops/land.mjs and ops/land_path.mjs and adds cases to the same test file, and a pull request with a superseded failed check cannot land at all until T-MWB6SYI2NK2T does. Alternatives: run them two at a time (rejected: conflicts in files every one of them rewrites, each costing a hand-back and a run); land the faster landing rule first (rejected: it would land pull requests at once on top of a lander that still tests batches it cannot land).

Agent decision (2026-11-11, yolo): leave the standing grant's `authorisation.merge: lander` unchanged while `landing.authority` is `agents`, and say in docs/BATCH.md and the plan that a BATCH run under it waits. Why: the grant is the operator's merge approval in the operator's words, the operator is dispatching this initiative by hand, and the term is right again the day the setting returns. Alternatives: change the grant and its pinned term to `coordinator` in the same pull request (rejected: an agent rewriting the approval it works under, for runs nobody has asked for); make plan-check refuse a `lander` handoff under `agents` (rejected: new guard code in a one-line settings change, and BF-MWBGD10V1483 already covers telling a session its hand-off reaches nothing).

Agent decision (2026-11-11, yolo): build no lane for tests and documentation, no grouping of minted tasks and no third-party queue in this initiative. Why: tests and documentation fail as often as runtime changes and one broke `main`; grouping saves about $2 in 16 days; and at 0.8 pull requests an hour no queue has anything to batch. Alternatives: build the lane now behind a setting (rejected: its saving depends on `main` skipping the full run too, which is the question T-MW3D1IG4VN7T answers); trial a vendor's queue beside the lander (rejected: an app with write access and a ruleset change, for a queue that did not form on the day measured).

Operator decision (2026-12-04): close as DONE; all 21 members are DONE or WONTFIX, with waived members retaining their reasons in their own files.
