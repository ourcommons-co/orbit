---
id: EN-MVI04POXB495
title: "Lane ceiling 2 in Orbit's program grant, earned by the controller: a conflict signal halves it and admission holds a second lane at five live Claude sessions"
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 3
depends_on: [EN-MVI04P87CVFC, EN-MVI04PCHPZOI, DO-MVI04PKUHINR]
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`laneLimit` (chain/program-model.mjs) gains a fifth signal kind: a `health` event whose `code` contains `conflict` halves the limit once per stage, like the four existing kinds, and repeated conflict events in one stage halve it once. A named test 'a conflict health event halves the lane limit' in tests/program-state.test.mjs, red before the change."
    check:
      command: "grep -q 'a conflict health event halves the lane limit' tests/program-state.test.mjs && node --test tests/program-state.test.mjs tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit chain headroom` reads a new value, the count of live Claude Code sessions for the user on the machine (the implementer names the source in the pull request; an unreadable count is unknown, never zero), and admission holds a lane with code `headroom-sessions` only when admitting it would make two or more lanes occupied and the count is at or above five; the first lane is never held by it, and an unknown count holds nothing. Named cases in tests/headroom.test.mjs and tests/program-boundary.test.mjs with injected readers."
    check:
      command: "grep -q 'headroom-sessions' tests/headroom.test.mjs && grep -q 'headroom-sessions' tests/program-boundary.test.mjs && node --test tests/headroom.test.mjs tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Only when this task's 'Operator approval' section quotes the operator's dated words: `.orbit/config.json` `chain.programGrant.terms.atMost` and batches/PROGRAM-GRANT.md say `limits.lanes` at most 2, the grant quoting those words as the 2026-10-08 widening of `unattended_mints` is quoted; `orbit chain program check` accepts a fixture program with `limits.lanes: 2` and two disjoint lanes and refuses `limits.lanes: 3` (tests/program-check.test.mjs); tests/batch-briefs.test.mjs still finds every term in the grant text."
    check:
      command: "grep -q '\"limits.lanes\": 2' .orbit/config.json && node --test tests/program-check.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "batches/PROGRAM-GRANT.md states the promotion criteria and the demotion rules (below), including that a grant edit reaches new programs and `rebase`s only, a live program's ceiling drops through `rebase` with `lanes: 1` or STOP; docs/PROGRAM.md section 6 lists the conflict signal and `headroom-sessions`, its four 'pins limits.lanes to 1' sentences are reworded with the date, and the Decisions table gets a dated row."
    check:
      command: "grep -q 'headroom-sessions' docs/PROGRAM.md && grep -q 'rebase' batches/PROGRAM-GRANT.md && ! grep -q 'pins .limits.lanes. to 1' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Change 1 of docs/plans/program-throughput/PLAN.md, its step 5, last: it depends on the metrics (EN-MVI04P87CVFC), the
per-stage boundary (EN-MVI04PCHPZOI, whose blocks freeze closes the two-lane race) and the brief's two-lane cut
(DO-MVI04PKUHINR).

**Why.** The lane controller is already an AIMD reducer (`laneLimit`, chain/program-model.mjs:60): plus one after a
clean stage whose peak occupancy was at least half the limit, halved once per stage on a throttle, a usage-limit, a
headroom hold or a surface mismatch. Orbit's grant pins `limits.lanes` to 1 (.orbit/config.json
`chain.programGrant.terms.atMost`, batches/PROGRAM-GRANT.md), so for Orbit's programs it can never grow. Little's law
on CI as the drum (about eight PR runs an hour, 20 to 30 minute units, 1.2 to 1.5 publications per PR) puts useful
WIP at two lanes, three at most (resource-limits note, "Size WIP from the bottleneck"; RI-S005-BOUND_EVERY_QUEUE;
JCIP-12B-EMPIRICAL_SIZING_OF_BOUNDS). WIP limited early, then raised once the infrastructure is proven
(ESF-05C-WIP_LIMIT_THEN_MAXIMIZE); autonomy widened in stages on recorded reliability, with the change in the
operator's hands (BAAA-13-PROGRESSIVE_DELEGATION; BAAA-03A-ADAPTIVE_AUTONOMY_SUGGESTIONS;
LLMF-05B-AUTONOMY_DEPLOYMENT_MODES).

**Promotion criteria, written into the grant.** Three consecutive programs with every stage `clean: true`, zero
recorded operator interventions, and the attempts-per-PR window at or under 1.35 by cause: programs 2026-10-20-2,
2026-10-21-1 and, if it ends clean, 2026-10-21-2. The controller still starts every program at one lane and earns
the second on a clean stage.

**Demotion must reach the judge.** Admission reads `limits.lanes` from the program's recorded snapshot
(chain/program-model.mjs:356), not from the grant file, so a grant edit changes new programs and `rebase`s only, and a
live program's ceiling drops through `rebase` with `lanes: 1` or STOP. A merge conflict between two lanes' pull
requests is a fifth signal kind (AC1), not grant prose (the Socrates critique's finding 6).

**Shared pools.** The 429 knee counts concurrent Claude sessions on the account: one to four sessions saw 429s in
under 1% of session-minutes, six or more in 14% (resource-limits note, "Two throttles"). Two lanes, two supervisors
and a boundary are five, and any operator tab is a sixth, so admission holds the second lane at five live sessions
(AC2), reserving the operator's own capacity (BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE;
RI-S003-UNBALANCED_CAPACITIES_RESILIENCE). GitHub's pool is shared with every session on the account; the member
poll's GraphQL floor (chain/briefs/AGENT.md:311) and headroom's 20% warning are the limit response (critique
finding 5).

## Operator approval

Granted by the operator on 2026-10-22, on the handoff note that laid out the promotion evidence (four programs:
2026-10-20-2, 2026-10-21-2 and 2026-10-21-3 clean on every stage, 2026-10-21-1 unclean on one stage for a 12-second
admission hold, zero interventions in all four, 2026-10-21-3 at about 1.2 publications per pull request) and the
choice between granting now and waiting one more clean program: "for EN-MVI04POXB495 I approve the increase in the
handover note". Quoted in batches/PROGRAM-GRANT.md as the 2026-10-08 widening is; `.orbit/config.json`
`chain.programGrant.terms.atMost` `limits.lanes` is 2 from that date.

Before the widening, AC1, AC2 and the AC4 text that does not depend on the ceiling landed in unit 5 of run
2026-10-21-3-throughput-0-1, with the grant and config at 1 and the task routed `ops` / access.

## Agent decisions

Agent decision (2026-10-21, yolo): the live-session count reads Claude Code's per-process registry (`<CLAUDE_CONFIG_DIR or ~/.claude>/sessions/<pid>.json`), counting records whose pid is alive. Why: one record per session, interactive and `claude -p` alike, the source ops/tab_status.mjs already trusts; helper processes (the daemon, its pty helpers, `claude agents`) have no record. Alternatives: count `claude` processes with `ps` (rejected: the desktop daemon and its helpers are `claude` processes too, so the count overcounts and shifts with every new helper subcommand); count Orbit's own status-line records (rejected: covers only sessions running Orbit's status line).

Agent decision (2026-10-21, yolo): `judgeHeadroom` takes the occupied lane count and warns `headroom-sessions` itself, so `next`, the member start and the pane share one judge; the pre-flight and the CLI pass no count and never warn it. Why: keeps docs/PROGRAM.md section 6's one-judge rule and the first-lane exemption in one place. Alternatives: warn at five sessions regardless of lanes and drop it for the first lane in `laneHeadroom` (rejected: the pre-flight and `orbit chain start` would refuse a single run on it); a check in `evaluateProgram` only (rejected: the member start's own admission would admit what `next` held).

Agent decision (2026-10-21, yolo): the grant number changes only with the operator's quoted words in this task, and an agent unit without them routes the grant line as access. Why: the program brief says never to invent a standing grant or widen its limits, and the operator asked for the tasks to be minted, not for the widening itself. Alternatives: mint the task with the widening as plain agent work (rejected: an agent would widen its own grant); make the whole task operator-owned (rejected: AC1 and AC2 are ordinary agent code, inert at one lane, and `ready` would drop the task from the next program).

## Tests that prove it

- tests/program-state.test.mjs: 'a conflict health event halves the lane limit', beside the existing `laneLimit`
  cases, plus the once-per-stage case (AC1).
- tests/headroom.test.mjs: the session count with an injected reader, an unreadable count as unknown (AC2);
  tests/program-boundary.test.mjs: admission holding the second lane at five and never the first.
- tests/program-check.test.mjs: `limits.lanes: 2` with two disjoint lanes accepted, 3 refused (AC3).
