---
id: BF-MVEL4ZMG9VV5
title: Walk the operator through the validation-after-optimisation report and agree the path forward
type: RS
status: DONE
owner: agent
stream: plan
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    text: "Review item: docs/plans/validation-delivery/next-steps/PLAN.md has sections for what the report proved, disproved and left unmeasured, each claim citing the report, its JSON or a run/PR id; its substance is reviewed in the pull request, not proven by the check."
    check: { command: "f=docs/plans/validation-delivery/next-steps/PLAN.md; grep -q '^## Proved' $f && grep -q '^## Disproved' $f && grep -q '^## Not measured' $f", expected_exit: 0 }
  - id: AC2
    done: true
    text: "Review item: PLAN.md has a Paths compared section that weighs, at least, fixing the report's defects first, doing discrete fixes and moving the rest into a program flow, and zooming out to further investigation first. It ends with the chosen path and why; its substance is reviewed in the pull request."
    check: { command: "f=docs/plans/validation-delivery/next-steps/PLAN.md; grep -q '^## Paths compared' $f && grep -q '^## Chosen path' $f", expected_exit: 0 }
  - id: AC3
    done: true
    text: "PLAN.md records each scoping answer the operator gave in the session as a dated 'Operator decision (YYYY-MM-DD): ...' line."
    check: { command: "grep -qE '^- Operator decision \\(2026-[0-9]{2}-[0-9]{2}\\): ' docs/plans/validation-delivery/next-steps/PLAN.md", expected_exit: 0 }
  - id: AC4
    done: true
    text: "Review item: PLAN.md has a Qualification readiness section that says ready or not ready, against the report's preconditions (selected improvements, BF-MV99IN272TUE, a reviewed finite launch plan). The plan goes on to sequence the qualification program only if it says ready; if not, it names the evidence still missing. Its substance is reviewed in the pull request."
    check: { command: "grep -qE '^## Qualification readiness: (ready|not ready)' docs/plans/validation-delivery/next-steps/PLAN.md", expected_exit: 0 }
  - id: AC5
    done: true
    text: "A cross-provider Socrates critique (reviewer codex, since the session runs on Claude) of the draft PLAN.md is saved next to it as SOCRATES.md, with each finding's disposition in DISPOSITIONS.md, before the pull request is opened."
    check: { command: "d=docs/plans/validation-delivery/next-steps; grep -q '^# Socrates (codex)' $d/SOCRATES.md && test -s $d/DISPOSITIONS.md", expected_exit: 0 }
  - id: AC6
    done: true
    text: "Every task id PLAN.md names exists in backlog/ or backlog/archive/, so each follow-up it selects is a real minted task (or, if it chose a program draft, that draft's file exists and is named in PLAN.md), and the backlog lints clean."
    covers: docs-accurate
    check: { command: "f=docs/plans/validation-delivery/next-steps/PLAN.md; for id in $(grep -oE '\\b(AR|DB|BF|NF|EN|CH|DO|RS|T)-[A-Z0-9]{12}\\b' $f | sort -u); do n=$(echo $id | tr A-Z a-z).md; test -f backlog/$n || test -f backlog/archive/$n || { echo missing $id; exit 1; }; done; node ops/backlog_cli.mjs lint", expected_exit: 0 }
  - id: AC7
    done: true
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    covers: suite-green
    check: { command: npm test, expected_exit: 0 }
---

**Dispatch on Fable 5.1 (`claude-fable-5-1`) at high effort, in an interactive tab.** This is a conversation with the
operator first, and a plan second. A headless dispatch cannot do it.

The CI uplift's fifteen manual tasks (docs/plans/validation-delivery/RUNBOOK.md, "Task inventory": #1
EN-MV9FDO59O055 through #15 DO-MV9GSKK9M00L, with 6a/6b/7a) produced
`docs/research/validation-after-optimisation.md`, its JSON and
`validation-after-optimisation-options-comparison.md`. Their decision is **insufficient evidence for release
qualification**:
- setup and post-merge duplication fell;
- no full-suite PR reached ci-ok under five minutes, and landed C3 has a median of 729 s against the baseline's 663 s;
- execution and repeated validation dominate, at 1.70 attempts per accepted PR against the 1.35 gate;
- queues are not the bottleneck.

The operator wants to understand what that proves, disproves and leaves unmeasured, and then choose how to spend the
next effort. Possible routes include fixing the defects and failing fixtures it found, doing discrete fixes first and
moving the rest into a program flow, or zooming out to the further investigation the report points to before
committing.

How to work:

1. Read the report, its JSON and comparison, the RUNBOOK (especially "Work left outside this scope" and "Deferred
   follow-up: short qualification program"), `docs/plans/validation-delivery/validation-decision/` (PLAN.md, S2
   final and dispositions) and the closed tasks #1–#15 in `backlog/archive/`.
2. Answer the operator's questions first. Ask your own, and do further reading or research where the evidence is
   thin. Do not run benchmarks or extra full suites to manufacture observations, as the report forbids.
3. Write `docs/plans/validation-delivery/next-steps/PLAN.md`: proved / disproved / not measured, paths compared,
   chosen path, qualification readiness and the operator's decisions.
4. Weigh the open work this effort left. That covers:
   - fixture tasks minted 2026-10-17/18: BF-MVBQBCTS9FW7, BF-MVC2RIQE4V7R, BF-MVC2RIVBAL7X, BF-MVCBI89SXSQ7,
     T-MVCBNBORMWYQ, BF-MVD9FJJZGLYK, BF-MVDFWPHUUV2J;
   - T-MV72Z1BV9W7Q (#412's open task), T-MV46V1SL0M3S, BF-MV8253FXXRAX and RS-MV6CIQ15LUIL;
   - BF-MV99IN272TUE (option D), EN-MV9GSKJYWB8L (BLOCKED) and CH-MV9F0FMXJBYP (DEFERRED);
   - the comparison's unminted options A1, A3, A4, A5, F, C3/C4, and the operator calls B, E, macOS placement and the A2 receipt.
5. What the session hands over is the agent's judgement, made from what it learns. It may be discrete minted tasks
   (mint each with the backlog CLI from its kind template, in this branch), a program draft under `batches/` (never
   launched), or something else that suits. PLAN.md names it, and the minted tasks or draft land in the same PR.
6. Run the Socrates critique on the draft (`node ops/socrates.mjs --reviewer codex --file <PLAN.md> --context .`),
   save it and its dispositions, revise the plan, and then land it.

This task does not:
- fix any defect;
- change CI, a gate or a test;
- release EN-MV9GSKJYWB8L;
- buy capacity;
- start a program.

Operator decision (2026-10-19): the deliverable is the agent's call, made from what it learns: discrete minted
tasks, a program draft or something else, whichever path it judges suitable.
Operator decision (2026-10-19): plan through to the qualification program only if the agent is satisfied it has
enough information. This is a critical requirement: if we aren't ready, we don't force it.
Operator decision (2026-10-19): a cross-provider Socrates critique reviews the plan before it lands.

## Decisions

The plan is docs/plans/validation-delivery/next-steps/PLAN.md; these lines repeat its agent decisions.

- Agent decision (2026-10-19, yolo): hand over discrete minted tasks plus one planning task for a later program, not a program draft now. Why: a program draft written before D and the snapshot refresh land would plan against a configuration and backlog that will change, and its finite limits belong to its own reviewed launch. Alternatives: draft the fixture program under batches/ now (rejected: it could not run until D lands and would need re-planning); mint every option at once (rejected: A3 to A5's value depends on the post-A1 floor).
- Agent decision (2026-10-19, yolo): qualification readiness is "not ready". Why: none of the report's three preconditions holds, no observed configuration met five minutes, and every observed macOS job alone exceeded it. Alternatives: plan the qualification stage conditionally now (rejected: the operator asked not to force it, and its content depends on decisions not yet made); call it ready after phase 1 (rejected: phase 1 does not establish that five minutes is reachable).
- Agent decision (2026-10-19, yolo): put the most active local flake first and the rest in a program. Why: BF-MVD9FJJZGLYK failed two of the last four failing local suites, and every later unit's suite is exposed to it, while three of the remaining fixture tasks have never been seen failing. Alternatives: fix all fixtures first (rejected: no effect on speed, the gate or the 1.70); defer every fixture to the program (rejected: phase 1's own suites would keep meeting the most active one).
- Agent decision (2026-10-19, yolo): return BF-MV99IN272TUE to agent work in this pull request. Why: its ops route asked the operator to unblock a program that has since ended, and its body names the fix as agent work once unrouted. Alternatives: leave it routed (rejected: no agent picks up a needs_operator row); close it (rejected: every yolo program's stage-end still meets the refusal).
- Agent decision (2026-10-19, yolo): leave T-MV72Z1BV9W7Q's closure to its own dispatch. Why: the report asks for a separate verified closure, and this task's earlier hosted-evidence closure was reverted, so its acceptance should be reviewed on its own. Alternatives: close it here from the three green local suites (rejected: mixes another task's acceptance into a planning pull request); leave it unsequenced (rejected: it is a few minutes of verified work).
- Agent decision (2026-10-19, yolo): after the Socrates critique, split the timing-snapshot refresh (CH-MVEN9TDHONJA) out of F and make the program and the gate measurement wait on the refresh, not on F. Why: the critique showed F's ceiling cannot police the pull request that slows a test, so it should not hold up the chain, while the refresh is what keeps the post-A1 shards balanced. Alternatives: keep the refresh inside F (rejected: the chain would wait on an open design question); drop F (rejected: nothing else makes suite growth visible at all).
- Agent decision (2026-10-19, yolo): after the critique, name BF-MVEMUCI6SKGA as a launch condition of the fixture program rather than a dependency of its planning task. Why: planning can proceed while the provenance fix is in review, and the launch is where overlapping pull requests start to depend on it. Alternatives: make it a planning dependency (rejected: lengthens the chain for work that does not need it yet); leave it in prose only (rejected: the critique found the prose and the task's dependencies disagreed).
