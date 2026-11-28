---
id: T-MW1M6DF4ALAQ
title: Design the Router's Ops pane before minting its execution tasks
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
tags: [ui]
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/plans/router-ops-pane.md exists and is indexed in docs/README.md. Every interface it names that is not built is marked **proposed**; every current claim names a real command, path or key."
    check: { command: "test -f docs/plans/router-ops-pane.md && grep -q 'proposed' docs/plans/router-ops-pane.md && grep -q 'router-ops-pane.md' docs/README.md", expected_exit: 0 }
  - id: AC2
    done: true
    text: "Review item: the plan's 'Operator decisions' section records the operator's answer to each open question in this task, or marks it deferred with what would settle it. Its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^## Operator decisions' docs/plans/router-ops-pane.md", expected_exit: 0 }
  - id: AC3
    done: true
    text: "Review item: the plan's 'Pane design' section specifies the staged pane (rows, what each shows when empty, keys, placement, confirmation for a write), reproducing the locked mock from the seedling note, and says the spec is handed to Claude Design through T-MW1QPL9D683J's handoff record (`orbit ui-design handoff`), with Refero references if a signed-in session researched them, else why not. Its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^## Pane design' docs/plans/router-ops-pane.md", expected_exit: 0 }
  - id: AC4
    done: true
    text: "Review item: the plan's 'Telemetry' section specifies the launch log's fields, location, retention and privacy, the read-only report command, each metric with its source and its unknown state, and how EINSTEIN reads it. Its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^## Telemetry' docs/plans/router-ops-pane.md", expected_exit: 0 }
  - id: AC5
    done: true
    text: "Review item: the plan's 'Leftovers' section reports the result of running docs/ROUTER.md's 'Using the Router' steps by hand on a fixture project, and each leftover below is settled or assigned. Its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^## Leftovers' docs/plans/router-ops-pane.md", expected_exit: 0 }
  - id: AC6
    done: true
    text: "Review item: the plan's 'Proposed execution tasks' section lists the execution tasks the seedling minted (T-MW1QPL50NFJN, T-MW1QPL9D683J, T-MW1QPLDL0KH9, T-MW1QPLHR3EW7) with kind, points and dependencies, fixes each name they mark **proposed**, and records what is deliberately deferred. Its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^## Proposed execution tasks' docs/plans/router-ops-pane.md", expected_exit: 0 }
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.497471, session: 953a5f9e-bacf-4590-a835-912bb1ac6eb3, usage: { input: 43, cache_creation: 317987, cache_read: 5176516, output: 95905 }, context_pct: 34.8 }
---

The Router is only reachable through `orbit router` commands, and the operator wants a real Ops function. Before any
execution task is minted, the operator wants a research, plan and design session to settle what the pane is. This task
produces that design as `docs/plans/router-ops-pane.md`. It changes no behaviour and mints no execution tasks.

The operator's vision, 2026-11-04, verbatim:

> should we surface the router in the ops panel as an actual UI function rather than some hidden command? I suspect it
> wont get used much initially, but my vision is for one day to have a pane for the router where you can enable /
> disable the whole thing, choose which models are on the router, add new models, test harness functionality, and view
> data about how the router is operating (usage levels, error rates, rework incidents required, harness misfires, other
> stuff you think might be helpful to log + surface, especially for EINSTEIN)

## Seedling outcome (2026-11-04)

The seedling ran (session 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a; note ~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md)
and settled the open questions below. The plan this task writes is derived from that note's Decisions and its "Pane
mock (locked)"; the execution tasks are already minted and depend on this task, so none dispatches before the plan
merges. The spec is handed to Claude Design for the design assets through T-MW1QPL9D683J's handoff record, and the
assets come back to that task's agent for implementation (docs/UI-DESIGN.md, "Permission and handoff boundaries").

Operator decision (2026-11-04): the pane's first job, in priority order: (1) show whether the Router is in automatic
mode or not, and whether it is actually working; (2) surface every failure to route correctly; (3) show which models
are currently available to be routed to, with enable/disable one by one; (4) later, diagnostic data (which models are
under- or over-routed, which are not up to scratch, token efficiency), with the metrics derived later.

Operator decision (2026-11-04): no docs-first sequencing; build the pane and the log.

Operator decision (2026-11-04): the end state is the Router enabled essentially permanently; the pane's status
indicator exists to say if and when it is failing, not to act as a toggle. How a mode change is tested on a branch is
undecided ("idk").

Agent decision (2026-11-04, yolo): the pane offers no mode switch, and a non-main source may only lower the mode (automatic → shadow → fixed), never raise it; raising always takes a merged pull request. Alternatives: main checkout's mode only (rejected: removes the way to trial `shadow` on a branch before merge); a pane key that commits the mode (rejected: a git write path in Ops for a switch the operator never intends to flip).

Operator decision (2026-11-04): checks (gates) may be recorded and withdrawn from the pane, behind `[y/N]`, with the
evidence reference pre-filled from the owning task; the agent-session refusal still applies.

Operator decision (2026-11-04): the launch log keeps every raw line forever, size-rotated, never age-pruned; ids and
codes only, no prompts, diffs or briefs; rollups cached at two grains (7 days, all time). Privacy is not a concern;
product optimisation is the goal.

Operator decision (2026-11-04): no predictor task is minted; the G4 experiments (D4, E3, E4) decide after D5.

Operator decision (2026-11-04): the locked design is the future-state pane (the Router working), with today's state
as its empty rendering; terse rows with plain labels; the models table is the centre (7-day share, first-pass, rework,
cost per task); checks, quota detail and a glossary sit behind keys.

Operator decision (2026-11-04): the spec is handed to Claude Design for the design assets, to be passed back to the
task agent for implementation. Placement CONFIG beside YOLO. Deliberately deferred: adding new models (code change to
`MODELS` until D4 defines a trial for new entrants); the harness-test key (needs a probe); the predictor; cost per task
for Codex and Mirror (T-MVX0S2Z3WX97); an EINSTEIN read-stamp on the report.

Open question 2 ("on the Router") resolves to: per-machine exclusion (off) plus a qualification record (proven); no
per-project list. Open question 7 (placement): CONFIG, always visible. The leftovers stay this task's to settle in the
plan; the worktree-config leftover is assigned to T-MW1QPLHR3EW7 and the headless-shadow leftover to T-MW1QPL50NFJN.

## How to run this session

This is a conversation with the operator, and the open questions below are theirs. Under yolo, an execution session may
not ask design questions, so a plain BACKLOG dispatch would answer them for the operator. Run it where questions are
allowed: SEEDLING with a `#ui` topic naming this task (`ORBIT_SESSION_ROLE=scoping` keeps its questions, and the `#ui`
word makes it UI-scoped, so Refero and Claude Design apply: docs/UI-DESIGN.md). SEEDLING is read-only and leaves an idea
note, so a following session writes the plan from that note and closes this task. A session that cannot ask the operator
records each question as deferred, with a recommendation, and does not decide it.

## What is established (checked in the code, 2026-11-04)

**Landed:** PR #1064 (`orbit router gate record|show`, the store, launch sites reading it) and PR #1075 (the
"Using the Router" docs and the `no-decision` fix). The design baseline is
docs/superpowers/specs/2026-11-02-model-routing-design.md; gates are in docs/plans/model-routing.md, "Gates and
activation".

**Automatic cannot route today, whatever the gates say:**

- `.orbit/router/qualifications.json` has no writer, so `orbit router request` reports it unknown and nothing is
  eligible. `incumbents.json`, `exceptions.json` and `approved-bounds.json` have no writer either (`STORES` in
  lib/router/request.mjs names who should write them).
- G2 waits on T-MW1GHX9PVIFT; G3 and G4 on T-MW1GHXV4PHD3.
- No dispatch path writes a decision file: only the launch sites read `router-decision.json` and `ORBIT_ROUTER_DECISION`.
  Beam is not selectable (T-MW1EB25ZHDKA; Mirror has no qualified adapter).

**Constraints on the pane:**

- Ops rows are in `sections` in ops/menu_sections.mjs (CONFIG holds TOKENS, LOAD, KEEP AWAKE, TERMINAL, YOLO). A cursor
  move may not start node, with a 25 ms budget for the handler (docs/OPS-MENU.md, "Grouped Ops menu").
- docs/OPS-MENU.md's EINSTEIN section is the nearest pattern: actions beside a redrawn preview page, with unknown shown as
  unknown. The ops-view kind requires pure functions over fixture rows, and a view that never writes to the repository.
- `router.mode` is committed in `.orbit/config.json`, so a switch that edits it means a pull request. launch-site.mjs
  reads `readConfig(root) ?? readConfig(main)`, so a worktree's own copy of the config decides that worktree's launches.
- The stores under `.orbit/router/` are per machine. The mode is per repository. So one project's automatic can differ
  between machines.
- The roster is `MODELS` in chain/harnesses.mjs, which ships with Orbit. A pane can qualify a listed model on this
  machine; a new model is a code change unless a local roster is designed.
- `orbit router gate record` refuses inside an agent session by reading the environment (`agentSession`,
  ops/dispatch_review.mjs). It is not tamper-proof: the store is a file the same user can write.

**What each metric has today:**

| Metric | Source today |
|---|---|
| Usage, cost, cycle time | The routing ledger (`orbit backlog ledger`, docs/CONFIG.md), TOKENS account windows; T-MVX0S2Z3WX97 and BF-MVWZRR37RAYF are adjacent |
| Rework | The ledger's `first_pass`, `ci_attempts`, `refusals` |
| Harness misfires | Durable-plan receipts (`launchReceipt` in lib/router/launch.mjs: `confirmed`, `mismatch`, `unknown`), not rolled up anywhere |
| Holds | The supervisor's durable holds (lib/router/supervisor.mjs), not rolled up anywhere |
| Disagreement with fixed | The shadow logs; a headless run keeps none |
| Launch results (`automatic-unavailable`, `no-decision`, refusals) | Not logged: stderr only |

## Recommendation to test, not a decision

The research so far recommends stages. Challenge it in the session.

| Stage | What it adds | Needs first |
|---|---|---|
| 1. Read-only page | A ROUTER row under CONFIG: mode, gate table with expiries, what blocks automatic, the roster with each model's eligibility | Nothing |
| 2. Telemetry | One append-only local log of every launch's decision under `.orbit/router/`, a read-only `orbit router report --json` (**proposed**), and the data views | Stage 1 |
| 3. Controls | Record or withdraw a gate, choose which models are on the Router | A writer for the qualification stores |
| 4. Harness test and new models | Run a harness check from the pane, add a model | A probe Ops can run; docs/research/model-routing-probes.mjs is the place to start assessing |

Metrics suggested beyond the operator's list: fallback and hold rate with reason codes, shadow disagreement rate, decision
latency, eligibility exclusions by reason, gates expiring soon, and evidence coverage so unknown never reads as zero.

EINSTEIN keeps proposing problems and never changes routing: it would read the same report the pane reads.

## Open questions for the operator

1. **Enable and disable.** The research suggests a machine-local override that can only force `fixed`, never turn on
   `automatic`, with `automatic` itself staying a reviewed config change. Is that the right split, or should the pane
   commit the mode?
2. **What "on the Router" means.** A per-machine qualification, a per-project list, or both?
3. **Adding new models.** Keep it a code change, or design a local roster? What evidence must a new model bring?
4. **Recording gates from a pane.** The operator chose not to have their own judgment relied on to assess code
   (docs/research/router-d5-protocol.md), yet a gate record is the operator's statement. Should the pane show objective
   evidence and offer one confirmed key to record it? Should some gates be recorded from the evidence with no operator step?
5. **Harness test.** What does it exercise, what may it spend, and may it run only on request?
6. **Telemetry.** What may the log contain (task ids, never prompts or diffs?), how long is it kept, and does any of it
   leave the machine?
7. **Placement.** CONFIG, WORK, or a section of its own? Does the row stay visible when `router` is unset?
8. **Scope of the vision.** Which stages earn building now, given the operator expects little use at first?

## Leftovers from the docs and bug follow-up

To settle or assign in the plan's 'Leftovers' section:

- **The usage steps are not proven end to end by hand.** `orbit router request` was run for real. `orbit plan route`
  and the launch with `ORBIT_ROUTER_DECISION` are covered only by tests. Walk docs/ROUTER.md's steps on a fixture project
  and fix what the walk finds.
- **A malformed decision file.** `automatic` exits 2, so BATCH stops the unit and an interactive launch runs fixed, while a
  missing file now runs fixed everywhere. Is the difference still right?
- **Noise.** Every undecided `automatic` launch prints `no-decision`. Keep it, or count it in the log instead?
- **Worktree config.** A branch that changes `router.mode` changes its own worktree's launches. Should only the main
  checkout's mode count?
- **Headless shadow.** A headless run has no shadow log, so shadow comparison has a gap there.
- **Operator steps.** Run `orbit update` after PR #1075 on each machine. Record no pass until its evidence exists.

## Sources for the session

Project map first, then design domains, as the task brief's design map step says. Read docs/ROUTER.md ("Using the
Router", "Operator modes", "Launch sites"), docs/plans/model-routing.md, docs/OPS-MENU.md (EINSTEIN, TOKENS, LOAD, YOLO),
docs/EINSTEIN.md and docs/UI-DESIGN.md.

## Tests that prove it

The checks above pair each section with a review item. Pinning a claim in the plan against the code goes in
tests/operator-docs.test.mjs only if the plan becomes something the operator reads to run Orbit; a plan of proposed
work does not need it. The execution tasks it proposes carry their own view, command and telemetry tests.

## Amendment (2026-11-05)

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what happens
after we implement."

The Router baseline's [2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments) and slices [S10–S17](../docs/plans/model-routing.md#s10) change three things
this plan must reflect:

- A check (gate) can be `excepted` by the operator instead of passed (S11). The pane shows `excepted` apart from `pass`,
  in the header count and on the checks page.
- A model can be granted by the operator instead of proven by a trial (S10). The models table shows a granted model
  apart from a proven one.
- "no predictor task is minted" is superseded: a rules predictor is S12. The seedling note's finding that only a gate
  trial can enable a model is superseded too: the operator's grant writes the qualification record.

## Agent decisions

Agent decision (2026-11-05, yolo): The failing rule. Automatic and either unavailable on every routed surface, or at least 3 problems in 24 hours. Why: the note left this to the plan, and the header must be one glance. Alternatives: any one problem (rejected: a single transient flips the alarm, and the Problems line shows it anyway); a rate over launches (rejected: small counts swing, and there is no data yet to choose one).

Agent decision (2026-11-05, yolo): The log needs a `router` key. Why: `orbit update` adds no file to a project that did not ask, and the opt-out needs no new key. Alternatives: log every adopted project, with an opt-out key (rejected: a new file and a new key for everyone); log only in shadow and automatic (rejected: loses the fixed baseline and leaves today's rendering empty).

Agent decision (2026-11-05, yolo): An unreadable line is skipped. Why: a launch line says nothing about any other line. Alternatives: void the records before it, as the gate store does (rejected: one torn write erases history the operator chose to keep forever); stop reading at it (rejected: the same, for everything after it).

Agent decision (2026-11-05, yolo): The ledger cache keys on `HEAD`, at most hourly, in the background. Why: the ledger is no file and a walk took 92 s. Alternatives: mtimes as the task said (rejected: there is no file); a walk per report (rejected: breaks the no-overhead rule).

Agent decision (2026-11-05, yolo): A 5-second dispatch bound over cached rows. Why: a dispatch should not wait a minute and a half for facts that change slowly. Alternatives: walk live (rejected: 92 s); always build in the background (rejected: every task's first launch would run fixed).

Agent decision (2026-11-05, yolo): `x` joins the checks page; grants stay in the terminal. Why: G2–G4 can now only be covered by exception, so a page with `r` alone could not do its job, while a grant is a form. Alternatives: no exception key (rejected: as above); a grant key too (rejected: too many fields for a `[y/N]`, and S10 has not landed).

Agent decision (2026-11-05, yolo): A malformed decision keeps the site difference under `automatic` only. Why: the unattended case should stop and the attended one should not. Alternatives: stop everywhere (rejected: a stale variable would block the operator); fixed everywhere (rejected: an unattended run would hide an Orbit bug).

Agent decision (2026-11-05, yolo): `no-decision` prints only for a launch carrying a task. Why: once dispatch decides, that line means something failed. Alternatives: always print (rejected: noise on every bare launch); log only (rejected: a failed dispatch would vanish from the tab where it can be seen).

Agent decision (2026-11-05, yolo): BACKLOG and headless launch the decision's harness; BATCH and bare launches limit the request to theirs. Why: a choice that starts nothing is not routing. Alternatives: always limit to the harness asked for (rejected: the Router could then never move work across harnesses, which the models table exists to show); leave the refusal (rejected: routine failures once S12 lands).

Agent decision (2026-11-05, yolo): Claude Design and the handoff record stay in T-MW1QPL9D683J. Why: the operator's seedling decision places them there and AC3 says so. Alternatives: run `/design` in this session (rejected: the assets would have no implementing task to return to); start a handoff record under this task (rejected: a second record for one design).
