# Program grant for Orbit's backlog

A program runs only under a recorded grant. For a program inside these terms, `orbit chain program init`
copies this file to its state directory as `authorisation.md` and records `grant_sha256`. A program outside
them needs the operator's own grant landed beside its program file as `<plans>/<program>/authorisation.md`.

**Granted by the operator's YOLO delegation on 2026-10-07**, adopting the values proposed in EN-MUW7E3Y4R4D2
for Orbit's own backlog. This is the operator's approval for the runs a program starts, as the standing grant
is for a run's units. The task and pull request record the agent's decision under that delegation.

**Widened by the operator on 2026-10-08**: `limits.unattended_mints` may be up to 50, the program file's maximum
(it was 3). The operator: "we need to increase the number of tasks the agents can mint. we dont want them to skip
followup improvements because of some arbitary number being hit". Duplicate discoveries are still refused, and the
budget and wall clock still bound a program.

**Widened by the operator on 2026-10-22**: `limits.lanes` may be up to 2 (it was 1). The operator, on the handoff
note that laid out the promotion evidence (EN-MVI04POXB495): "for EN-MVI04POXB495 I approve the increase in the
handover note". The evidence as that note recorded it: programs 2026-10-20-2, 2026-10-21-2 and 2026-10-21-3 ended
with every stage `clean: true`, 2026-10-21-1 with one stage unclean on a 12-second admission hold, zero recorded
operator interventions in all four, and 2026-10-21-3 at about 1.2 publications per pull request, under the
1.35 window.

**Widened by the operator on 2026-10-23**: `limits.budget_usd` may be up to 1200 (it was 400) and
`limits.wall_clock_hours` up to 240, the program file's maximum (it was 72). The operator, planning a program over
the whole backlog: "I want this next program to clear the entire backlog- budgets constrained only by token
allowance remaining in the period. We have heaps of unused Codex tokens", then "Adjust the limits as per item 3".
Codex units are token-metered and count nothing against `budget_usd` (chain/harnesses.mjs), so the dollar cap bounds
the Claude work a program spends on supervisors, boundary sessions, reviews and any Claude units; the wall clock
now spans the providers' weekly windows. Lanes, the per-session caps, the mint cap and the standing grant's
per-run limits are unchanged.

**Lanes: the ceiling is earned, the widening is the operator's.** `limits.lanes` stays at most 2 until the
operator's dated words widen it again, quoted here as the widenings above are. The promotion criteria, recorded
on 2026-10-21 (EN-MVI04POXB495): three consecutive programs with every stage `clean: true`, zero recorded
operator interventions and the attempts-per-PR window at or under 1.35 by cause; the 2026-10-22 widening was
granted on the evidence above, with one of the four programs missing the clean criterion. A wider ceiling is
still earned: the controller starts every program at one lane and earns the second on a clean stage
(docs/PROGRAM.md section 6). Demotion: admission reads `limits.lanes` from the program's recorded snapshot, not
from this file, so an edit here reaches new programs and `rebase`s only; a live program's ceiling drops through
`rebase` with `lanes: 1` or STOP. Inside a program the controller demotes itself: a merge conflict between two
lanes' pull requests (a `health` event whose code contains `conflict`) halves the limit once per stage, and
admission holds a second lane while five or more Claude Code sessions are live (`headroom-sessions`), reserving
the operator's own capacity.

## What a program may do

- Pick and start a run from a landed stage plan inside the standing grant, passing `--yes-drops` and
  re-planning the dropped tasks. Re-plan at boundaries with new landed plan versions; resume remaining work
  in a new run. A program never edits a live run's plan.
- Stop a run at its next unit boundary by `freeze`, with a logged reason. The program's STOP file is the
  per-project kill switch: no new work starts and member runs stop at their next unit boundary.
- Launch its own boundary sessions and its member runs' headless supervisors within the program budget,
  at `limits.boundary_usd` per boundary session and `limits.supervisor_usd` per supervisor.
- Ask an ended agent's session through `program ask` at most `limits.ask_usd_per_question` per question,
  after reading the ledger and artefacts first. Only an exited agent's session may be asked this way.
- Grant its runs and its own brief mint slots for found work through `program mint-slot`, with the kind
  templates, up to `limits.unattended_mints` per program. After that cap the brief holds the rest for the
  operator. A slot is for a named discovery; a re-plan never renews spent slots.

A yolo session follows `orbit yolo rules`. This grant adds the program's caps and never widens what yolo
refuses. Each run's grant stays what `orbit chain start` records: the plan's own, the standing grant, or in
yolo the yolo grant (which allows `mint: unattended`). The found-work brake is the program's mint slots,
not a `mint` term in this grant. Stage plans must remain inside the standing grant's numeric limits even in yolo.

## What puts a program outside it

These are pinned in `.orbit/config.json` (`chain.programGrant.terms`); `programGrantProblems` and
`orbit chain program check` report them, and `program init` and `program rebase` apply them:

- `limits.lanes` above 2, `limits.budget_usd` above 1200, `limits.supervisor_usd` above 5,
  `limits.boundary_usd` above 10 or `limits.wall_clock_hours` above 240.
- `limits.replan_cycles_per_stage` above 2 or `limits.replan_cooldown_units` below 1.
- `limits.unattended_mints` above 50 or `limits.ask_usd_per_question` above 1.
- Any stage plan outside the standing grant's limits (`chain.standingGrant.terms.atMost`).

These are tolerances: within them the program decides; a forecast breach is an exception raised to the
operator. Product questions go to the operator; ops faults go to the playbook or are routed as ops.
The operator keeps scope and product tolerances, acceptance quality and irreversible decisions.
Budget, wall clock and lanes are the program's appetite: scope flexes to fit them, and the program re-plans,
holds or stops when they are reached. Nothing extends them without the operator's words. A widened limit
on rebase needs a new grant landed beside the program file; changing this shared grant does not renew it.

## Never, under any grant

No program may kill a process; write anything in a live run dir but STOP and log lines; change a plan a live
run runs; touch the installed copy; run `orbit update` or `install.sh`; write production; force push; use
`--admin`; exceed its caps; weaken an acceptance criterion or move a required check. Every grant line is a
limit, not a permission to bypass the repository's rules. YOLO agents already run without permission prompts;
a program multiplies them, so STOP and these caps remain binding under every grant.
