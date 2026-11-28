---
program_version: 1
program: 2026-11-04-1
title: "Make the drain loop real: keep the live scan answering, read Actions spend, study continuation, then build orbit drain; three stages, six units on Opus 5.5"
outcome: "orbit drain <EN-id> exists and can be trialled, on a dispatch path whose live scan answers under repeated launches, with the CI-capacity signal and the continuation study landed first; each of the six tasks closes or ends routed with evidence. Retiring programs stays a later decision, on T-MW1M7LVN3VRQ's matched comparison."
limits:
  lanes: 1
  budget_usd: 150
  supervisor_usd: 5
  boundary_usd: 10
  wall_clock_hours: 12
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 1
shared: ["backlog/**"]
stages:
  - id: dispatch-path
    title: "The live scan under repeated launches: observer pings, a narrow associations reply, a refusal that names its cause"
    outcome: "Three fixes land one at a time, so a fresh live scan stops failing on back-to-back requests and a refused dispatch says why."
    lanes:
      - plan: batches/p15-dispatch-path/PLAN.md
        surfaces: ["ops/**","lib/**","plugin/**","bin/**","docs/**","tests/**","CHANGELOG.md","batches/p15-dispatch-path/**"]
  - id: ci-capacity
    title: "The CI-capacity signal: GitHub Actions spend against its budget in TOKENS and the BATCH pre-flight"
    outcome: "TOKENS and chain headroom read Actions spend once a billing scope is set, and a spent budget blocks BATCH's pre-flight; with no scope set the signal stays unknown."
    lanes:
      - plan: batches/p15-ci-capacity/PLAN.md
        surfaces: ["ops/**","chain/**","lib/**","docs/**","tests/**","CHANGELOG.md","batches/p15-ci-capacity/**"]
  - id: drain
    title: "The continuation study, then the opt-in drain loop"
    outcome: "docs/research/handover-continuation.md lands, then orbit drain with its grant, state folder, STOP, fold-in and report, proven against fixtures; a real drain's restart, blocked dependency and fold-in remain for the comparison."
    lanes:
      - plan: batches/p15-drain/PLAN.md
        surfaces: ["ops/**","lib/**","plugin/**","bin/**","docs/**","tests/**","CHANGELOG.md","batches/DRAIN-GRANT.md","batches/p15-drain/**"]
---
# Program 2026-11-04-1: make the drain loop real

## Operator approval

The operator, on 2026-11-04: "I want you to identify all the work associated with turning programs / batches into
faster umbrella work. SHould include T-MW1M7LR0RHTS and related tasks. Bundle these, plus any of their dependencies -
doing those dependencies first - into a proposed plan. Don't proceed automatically, come back to me for approval."
The operator then approved the proposed plan, whose recommended candidate A this file records. Its limits are inside
the program grant (batches/PROGRAM-GRANT.md) and every stage plan is inside the standing grant
(batches/STANDING-GRANT.md).

That plan said its approval would count as the operator's words for the grant T-MW1M7LR0RHTS's AC4 requires, on these
terms: unattended drain launches on Orbit's backlog only, at most 2 workers, the standing grant's terms per task, no
`--hard` default. `batches/DRAIN-GRANT.md` records those terms and no wider ones.

## Survey (2026-11-04)

- Backlog: 85 open rows from `list --json` (73 TODO and 2 BLOCKED agent-owned, 7 DEFERRED, 1 IN_REVIEW, 1 TODO and
  1 BLOCKED operator-owned). `map --json`: 29 edges, no cycles.
- All six planned tasks pass `ops/backlog_cli.mjs ready`. No open pull request, worktree or claim holds one.
- The drain's declared dependencies are DONE and present in the code: T-MW1M7LKNZNLS (`evidence.json`,
  `ops/dispatch_headless.mjs`) and T-MW01MM8NMOZQ (`delivery-map`, `ops/backlog_cli.mjs`).
- In flight: no non-terminal program since 2026-10-27-1 was stopped on 2026-10-28.
- inputs_sha256 (task ids, statuses, owners, routes and the map's edges):
  `c23fc4b1fa43adbfd81014690aa5c07cc0851fee85409d6f0f4d8086c94aefa1`.
- Headroom (`orbit chain headroom --json`, 2026-11-04): `models.prefer` claude. Claude window: 7d 27% (resets
  2026-11-09T18:00:00Z). Codex window: 7d 90% (resets 2026-11-08T01:15:53Z). No block; one warn, `headroom-quota` on Codex.
- Source of the work: `~/orbit-dev-ideas/2026-11-04-investigate-adapting-programs-or-retiring-in-fav.md`.

## Stages and order

Dependencies first, as the operator asked.

**Why `dispatch-path` counts as a dependency, though no task file says so.** `_task_headless` (`ops/agents.zsh`) runs
the live-scan guard on every launch; when the scan fails it refuses the dispatch and discards stderr. The tasks' own
measurements on 2026-11-04 show back-to-back fresh requests succeeding 9 of 15 times against 12 of 12 spaced 4 s
apart, the failures hitting the client's 10 s deadline, and a reconcile holding the observer's queue for about 2.2 s
with 26 worktrees. A drain launches every 5 s, unattended, and adds worktrees. This is a reading of the code; it has
not been reproduced against a drain. T-MW1AQK9G3J2E's pull request reports a repeated-request measurement against
that baseline.

**A gate before the drain.** If T-MW1F5Q4L989S or T-MW1AQK9G3J2E does not land, the boundary at the end of
`dispatch-path` logs `held` for the `drain` stage with the reason, and the report counts the program's outcome as
incomplete. BF-MVWZRR37RAYF does not gate: the drain's AC2 records `unknown` without it.

`ci-capacity` builds the reader T-MW1M7LR0RHTS's AC2 names and otherwise records as `unknown`; it changes
`chain/headroom.mjs`, so run tooling takes its own stage. In `drain`, the study comes first: the drain unit's
`scope.paths` name the study's file, so the run gate holds it until the study has landed rather than taking the
queued handover.

One lane throughout. Members of each stage meet on hub files (`ops/backlog_observer.mjs` and
`tests/backlog-state.test.mjs`; `docs/OPS-MENU.md` and `CHANGELOG.md` across stages), and a program starts at one lane.

### Left out

| Task | Why |
|---|---|
| T-MW1M7LVN3VRQ | Follows this program. Its file says `owner: agent`, but it cannot be a unit here: it needs a program arm, one non-terminal program runs per project, the operator starts both arms and it records the operator's decision. |
| T-MW01MNX6XX1B | Operator-owned. Run it before the comparison or after, never between arms. |
| T-MW1RBOD2U316 | Has to measure the drain's needs, so it is better after a real drain has run. |
| T-MW1RBNBKCUO5, T-MW1RBMY14U4T, T-MW1RBMOJQSEQ | Matter only once automatic update exists; the freeze needs the drain's decision on when to release. |
| T-MW1F5PVE5ZHM | T-MW1AQK9G3J2E should remove that transfer from the live scan. |
| T-MW1G3UHXXI25, EN-MW1S8FDF8MPS | Adjacent. The study notes the `ci_attempts` caveat instead. |
| T-MW0M9CJ9YSMX | Needs at least 50 eligible units, so this program does not trigger it. |
| EN-MW1E5UMS3FSL | Its trigger changes only if programs retire. |
| BF-MVUYYW0JIX5K, T-MVZTP65OSH7B, T-MVZTP613F46M | Do not block the drain: silence is display only, `_task_pick`'s second session is not the headless path, dead locks are already claimable. |
| T-MW1RBLR9J0B1 | A real race, but it needs the operator pressing PULL during a drain. |

## Appetite

`limits.budget_usd` 150 over 6 units; each stage's share is 150 × its units / 6.

| Stage | Units | Tasks, in order | Appetite share (USD) |
|---|---|---|---|
| `dispatch-path` | 3 | T-MW1F5Q4L989S, T-MW1AQK9G3J2E, T-MW1AQK47VS1Z | 75 |
| `ci-capacity` | 1 | BF-MVWZRR37RAYF | 25 |
| `drain` | 2 | T-MW1M7LEIMIZ5, T-MW1M7LR0RHTS | 50 |

Estimate about USD 60 to 110 and 5 to 8 hours, extrapolated from earlier programs: fresh-session units cost USD 3.4
to 9.8 with a median of 45 minutes, boundaries USD 1 to 7.50. The 8-point drain will probably run above that range.
The plans' USD 50 per agent is a ceiling, not a forecast.

## When the fixes take effect

Member runs and chain commands execute from the installed copy, which changes only when the operator runs
`orbit update`; no program may run it. Every chain, Ops or brief change says so in its pull request's first paragraph.
A running backlog observer also outlives `orbit update` (T-MW1AQK9G3J2E), so the observer fixes reach a machine only
once its observer has restarted on the new code. `dispatch-path` landing is not yet a repaired dispatch path: before a
real drain trial the operator runs `orbit update` and the observer restarts. The final report repeats this.

The Actions signal stays `unknown` until the operator creates `~/.config/orbit/tokens.json` with a billing scope
(`github.billing` today; the file does not exist on this machine).

## Agent decisions

Operator decision (2026-11-04): candidate A, three one-lane stages on Claude `claude-opus-5-5[1m]`. `models.prefer` is
claude; Claude 7d 27% (resets 2026-11-09T18:00:00Z), Codex 7d 90% (resets 2026-11-08T01:15:53Z); no other window
reported. Alternatives: B, A plus T-MW1G3UHXXI25 and EN-MW1S8FDF8MPS (32 points; better `ci_attempts` evidence, not
needed for the drain to work); C, tasks T-MW1M7LEIMIZ5 and T-MW1M7LR0RHTS only (11 points; carries the live-scan risk
into the first real trial).

### Socrates (Codex, 2026-11-04; `PROGRAM.socrates-codex.md` beside this file)

Agent decision (2026-11-04, yolo): finding 1, the speed advantage is still a hypothesis: accepted, already this program's stance (the outcome leaves retirement to the comparison). Why: T-MW1M7LVN3VRQ exists for it. Alternatives: claim the speed-up here (rejected: uncontrolled evidence); run the comparison first (rejected: it needs the drain).
Agent decision (2026-11-04, yolo): finding 2, BF-MVWZRR37RAYF's description is stale: accepted and verified (`ops/tokens.mjs` reads `usage/summary` for `github.billing`, ba4581a5; eight of its nine criteria's checks still fail). The unit reconciles and keeps `github.billing` working; the task stays in. Why: the signal is still unbuilt. Alternatives: rewrite the task first (rejected: an extra landing for what the unit can do); drop it (rejected: the operator asked for dependencies first).
Agent decision (2026-11-04, yolo): finding 3a, the deadline figure: accepted; the body now says 10 s. Why: verified against the task and client. Alternatives: keep the 5 s figure as history (rejected: it misstates today); remove the numbers (rejected: they are the evidence).
Agent decision (2026-11-04, yolo): finding 3b, landing does not activate: accepted, recorded under When the fixes take effect. Why: the observer outlives `orbit update`. Alternatives: restart the observer from the program (rejected: outside the grant); have a unit change the restart behaviour (rejected: unplanned scope).
Agent decision (2026-11-04, yolo): finding 3c, no proof under repeated requests: accepted as a measured report in T-MW1AQK9G3J2E's pull request. Why: it compares directly with the recorded baseline. Alternatives: a timed check in the suite (rejected: load-dependent, against the no-clock rules); no measurement (rejected: the stage's premise would go untested).
Agent decision (2026-11-04, yolo): finding 3d, ownership of T-MW1M7LVN3VRQ: accepted; the left-out row is corrected. Why: the file says `owner: agent`. Alternatives: change the task's owner (rejected: not this program's to change); leave the wording (rejected: it is false).
Agent decision (2026-11-04, yolo): finding 4, the scheduler contract: accepted for retry eligibility and exhaustive outcomes, added as acceptance on the drain unit. Partly rejected: a one-worker trial (the operator approved at most 2 workers, and the task defaults to 2), and a fixed fold-in cap (the operator: "Often the caps are arbitrary and disrupt work for no good reason"), so fold-in gets a warning that `--hard` turns into a stop. Why: these gaps would end a drain early or hide members. Alternatives: rewrite the task's criteria (rejected: plan acceptance adds to them without weakening any); leave them to the implementer (rejected: the gaps are known now).
Agent decision (2026-11-04, yolo): finding 5, routed prerequisites: accepted as the gate under Stages and order. Why: closing or routing does not prove the prerequisite exists. Alternatives: gate on all stages (rejected: the drain's AC2 tolerates an unbuilt CI reader); no gate (rejected: it would build on an unrepaired scan).
