---
id: T-MXAAXVHL1WFT
title: Hold a drain's High-tier pull request until the independent seat accepts its head
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW30UALEB0FT
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a session launched by a drain (ORBIT_DRAIN_ID set) in a project with the seat on, the rule guard refuses `gh pr merge <n>` (with or without --auto) while `orbit router severity` puts the pull request's head at High and the seat has no accept record for that exact head; it allows the same merge once an accept record for that head exists, and allows a Medium or Routine head without one. A session without ORBIT_DRAIN_ID, and a project with the seat off, are unchanged."
    check: { command: "node --test tests/drain-seat-hold.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A held High-tier member whose seat verdict is reject or unavailable (no eligible reviewer, a cap hit, an unreadable head) is reported blocked in the drain's REPORT.md and report.json with `seat_rejected` or `seat_unavailable`, naming the pull request and head, and shows as a drain escalation under Needs you in `orbit pm status --json`; an unavailable verdict never counts as accepted. A new push moves the head, so the old verdict no longer satisfies the guard."
    check: { command: "node --test tests/drain-seat-hold.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A High-tier member pull request this drain launched that merged with no accept record for its merged head (a harness without Orbit hooks, such as Mirror, or a merge outside the session) is listed in the drain report as `seat_bypassed`, so the hold never fails silently."
    check: { command: "node --test tests/drain-seat-hold.test.mjs", expected_exit: 0 }
  - id: AC6
    done: true
    covers: behaviour-test
    text: "Membership is durable, not only the caller's environment: the drain records each member's pull request in its state, and the guard and the loop treat a pull request as held when the drain's state names it, whatever ORBIT_DRAIN_ID the merging session has. A head that moves after a merge was queued (`gh pr merge --auto` on a Routine head, then a High-tier push) is caught: the loop disables the queued auto-merge (`gh pr merge --disable-auto`) for a member whose current head is High-tier without an accept record for that head, and reports `seat_rejected`, `seat_unavailable` or a wait; an accept record for an older head never authorises a newer one."
    check: { command: "node --test tests/drain-seat-hold.test.mjs", expected_exit: 0 }
  - id: AC7
    done: true
    covers: behaviour-test
    text: "Under `landing.authority: lander`, `orbit land` refuses to land a drain member whose pinned head is High-tier without an accept record for that head, and leaves it labelled with a `seat-hold` reason the drain report reads; under `agents` the guard and AC6 apply. Both paths are tested."
    check: { command: "node --test tests/drain-seat-hold.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md ('Landing, per authority') describes the High-tier hold, the three report reasons and what a worker does when held; docs/ROUTER.md's seat section says the seat holds High-tier drain work and is report-only elsewhere; a changelog fragment changelog.d/t-mxaaxvhl1wft.md says what changes for an adopter with the seat on and how to opt out."
    check: { command: "grep -q 'seat_rejected' docs/DRAIN.md && grep -q 'seat_bypassed' docs/DRAIN.md && grep -qi 'drain' docs/ROUTER.md && test -f changelog.d/t-mxaaxvhl1wft.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: interface, ref: "orbit router seat run and its private record store", from: T-MW30UALEB0FT }
    - { kind: interface, ref: "lib/router/severity.mjs tier of a change" }
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
  outputs:
    - { kind: interface, ref: "rule guard: drain High-tier merge refusal", ac: [AC1] }
    - { kind: interface, ref: "drain report reasons seat_rejected, seat_unavailable, seat_bypassed", ac: [AC2, AC3] }
    - { kind: interface, ref: "durable member PR record, queued auto-merge disabled on a moved High-tier head", ac: [AC6] }
    - { kind: interface, ref: "orbit land seat hold under lander authority", ac: [AC7] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
    - { kind: doc, ref: changelog.d/t-mxaaxvhl1wft.md, ac: [AC4] }
  effects:
    writes: [plugin/lib/rule-guard.mjs, ops/drain.mjs, ops/land.mjs, ops/drain_view.mjs, ops/pm.mjs, plugin/lib/autonomy.mjs, lib/router/seat.mjs, docs/DRAIN.md, docs/ROUTER.md, changelog.d/t-mxaaxvhl1wft.md, tests/drain-seat-hold.test.mjs, tests/rule-guard.test.mjs]
    changes: [plugin-hook, run-log, chain-brief]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { harness: antigravity, session: caa0fa96-235a-4d9b-b56e-1c8c3cadfb30 }
---

A drain is Orbit's co-operative swarm: up to 6 headless workers (batches/DRAIN-GRANT.md), each of which, under
`landing.authority: agents`, merges its own pull request once `ci-ok` passes (docs/DRAIN.md, "Landing, per
authority"). CI is the only check on that path. The independent seat (T-MW30UALEB0FT) is report-only by design. This
task makes the seat a holding gate for one case: a High-tier pull request (guards, hooks, CI, Router authority,
acceptance checks; `orbit router severity`, docs/ROUTER.md "Severity tiers") opened by a drain worker.

Operator decision (2026-12-05): in a drain, a High-tier PR waits for the independent critic seat's verdict before it lands, and a reject routes to the operator; Medium-tier and non-drain work stay report-only. This narrowly revises the 2026-11-05 decisions that the seat reports only and that a signal holds work only on outcome evidence; under the 2026-11-05 rule that reports stay hidden "until its signal holds work", the held High-tier verdict is no longer hidden from the operator. Reason: the swarm multiplies landed output (up to 6 workers, self-merge on CI alone), and both the pasted thesis (hard gates) and Google/MIT (a central check contains error propagation) point to a holding gate there. Considered: keep report-only everywhere; hold High and Medium everywhere.

Earlier decisions this keeps (quoted from ~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md):

Operator decision (2026-11-05): forced hand-off exists mainly to protect independence: a separate seat where a parent should not judge its own work, enforced at a gate Orbit owns.

Operator decision (2026-11-05): use three severity tiers in place of the flat signal list. High, control surfaces: guards, hooks, CI and gates, Router authority, acceptance checks changed in a task file, a test deleted. Medium, hard to undo or wide reach: migrations, install and update paths, defaults and contracts adopters depend on, a new package, a task with 3+ dependents. Routine: everything else, any model, CI and contract checks only. High and Medium get the hidden seat, and High is first to hold if outcomes support it. A task with 3+ `depends_on` is logged only. Considered: keeping `depends_on` as a Medium seat, two tiers only.

Agent decision (2026-12-05, yolo): enforce the hold at the rule guard (`plugin/lib/rule-guard.mjs`, run by Claude's plugin hook, `codex/hooks/pre-tool.mjs` and the Antigravity pre-tool hook), keyed on ORBIT_DRAIN_ID, which `ops/drain.mjs` already sets for every dispatch: that is "a gate Orbit owns" across three harnesses. Mirror runs no Orbit hooks, so AC3's `seat_bypassed` report is the backstop rather than a refusal. The hold applies only where the project has the seat on; with it off the worker would wait on a verdict that never comes. Alternatives: a required CI status check (rejected: needs provider credentials in CI, which the seat task already weighed); a brief line telling the worker not to merge (rejected: guidance, not a gate Orbit owns).

Left to the implementer, recorded as agent decisions in the pull request: who starts the seat on a held head (the
worker runs `orbit router seat run <pr>` and waits, or the drain loop starts it when it sees a High-tier open pull
request), and the worker's brief line for a held merge (plugin/lib/autonomy.mjs and the drain's dispatch note).

Agent decision (2026-12-07, yolo): start the seat cooperatively across both paths via `runSeat`'s per-(pr, head_sha) idempotency and lock—the drain loop starts `orbit router seat run <pr>` asynchronously whenever it sees an open High-tier or unreadable-tier member PR without a seat record (covering `lander`, moved heads after `--auto`, Mirror, and exited workers), while under `landing.authority: agents` a worker whose `gh pr merge` is refused as pending runs `orbit router seat run <pr>` once and retries `gh pr merge` (stopping without retry if rejected or unavailable). Why: the drain loop never calls `gh pr merge`, so under `agents` an accepted High-tier PR needs the worker to retry its merge after running the seat, whereas under `lander` or after a moved head the worker has already exited and only the loop can launch the seat. Alternatives: worker-only start (rejected: leaves `landing.authority: lander`, moved-head pushes after queued `--auto`, Mirror workers without hooks, and early worker exits without a seat run); drain-loop-only start without worker retry (rejected: under `landing.authority: agents` an accepted High-tier PR whose worker exited on the first refusal would sit unmerged until timeout because the drain loop never merges).

Agent decision (2026-12-07, yolo): deliver the held-merge worker guidance in both `plugin/lib/autonomy.mjs` (`yoloRules` Rule 4 when `ORBIT_DRAIN_ID` is set and `router.seat.enabled` is true) and `ops/drain.mjs` (`noteFor` when `router.seat.enabled` is true), keeping both byte-identical when the seat is off. Why: every drain worker gets the instruction regardless of whether YOLO or a project-custom `drain.note` is enabled, while projects with the seat off see zero brief churn. Alternatives: put the instruction only in `batches/DRAIN-NOTE.md` (rejected: `drain.note` is project-specific and optional, leaving adopters without guidance); put the instruction only in `plugin/lib/autonomy.mjs` (rejected: drain workers on non-Claude harnesses or without YOLO rely on `noteFor` for drain landing terms).

Socrates (Codex, 2026-12-05) challenged the first draft: "promising a holding gate that only sometimes holds", since
an env-keyed guard plus post-merge detection is auditing, not enforcement, and a head can move after auto-merge is
queued. Accepted: AC6 and AC7 add durable membership, the moved-head case and both landing authorities. Mirror stays
detect-only (AC3) because it runs no Orbit hooks; that limit must be stated in docs/DRAIN.md, not implied.

The seat stays hidden from the author: a held worker learns only that the head is held and why (reject or
unavailable), never the findings; the operator reads them through the routed escalation.

Tests that prove it: tests/drain-seat-hold.test.mjs drives the rule guard's real `judge()` entry over fixture seat
records and a stub `orbit router severity` on PATH, with a temporary HOME and `withoutOrbitEnv`; and runs `orbit
drain` as a child process on a scratch repository with stubs for `orbit dispatch`, `gh` and the seat, as
tests/drain.test.mjs does, to assert each report reason. Include the failure modes: an unreadable seat store, a
record for an older head, a severity command that fails. A tier that cannot be read fails closed: the guard treats it as High and the seat records
it unavailable (the seat task's AC3 already makes an `unknown` tier unavailable), so it reports `seat_unavailable`.
