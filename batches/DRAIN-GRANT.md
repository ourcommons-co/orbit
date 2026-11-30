# Drain grant for Orbit's backlog

`orbit drain <EN-id>` (docs/DRAIN.md) starts headless agents on an initiative's tasks with nobody at a terminal.
AGENTS.md keeps dispatch the operator's, so a drain runs only under this recorded grant. `orbit drain` reads this
file from the main checkout (`drain.grant` in `.orbit/config.json`), records its sha256 as `grant_sha256` in the
drain's `drain.json`, copies it beside that file as `authorisation.md`, and refuses to start without it.

**Granted by the operator on 2026-11-04**, by approving the plan of program 2026-11-04-1
(batches/2026-11-04-1/PROGRAM.md, section "Operator approval"). That plan said its approval would count as the
operator's words for this grant, on these terms and no wider ones:

- unattended drain launches on Orbit's backlog only;
- at most 6 workers (widened from 2 on 2026-11-30 by operator approval: "increase to 6 since we have removed so much memory waste ... Its a cap obviously, and so we need to trust that the drain will be designed not to cause clashes or races.");
- the standing grant's terms per task;
- no `--hard` default.

## What a drain may do

- Launch `orbit dispatch <id> --headless` for the tasks in its scope, on this repository's backlog (`backlog/`)
  and no other: the members of the initiative named on the command line, and the tasks its own agents minted
  (origin `{ by: agent, via: drain, drain: <id> }`).
- Run at most 6 workers at once. `drain.grant.terms.atMost.workers` in `.orbit/config.json` pins that number, and
  `orbit drain --workers <n>` above it refuses. A wider drain needs the operator's dated words in this file,
  quoted.
- Give each task it dispatches these terms: the task's agent opens its pull request, closes its task in that pull
  request, and routes what it could not finish to the operator. Its landing follows `landing.authority` in
  `.orbit/config.json`, read by the drain at each launch and written into the task's note (docs/DRAIN.md):
  - under `agents` (or with no `landing.authority`), the agent merges its pull request to `main` itself once its
    `ci-ok` check passes, and never pins it for a lander. This is the operator's merge approval AGENTS.md asks for,
    for the tasks a drain dispatches only, as the terms above approved on 2026-11-04;
  - under `lander`, the agent pins its tested head and applies `ready-to-land`, and never merges: `orbit land`
    lands it (docs/LAND.md).

  The standing grant's other terms per run (batches/STANDING-GRANT.md, "What a run may do") hold, apart from its
  landing step, which is the one above. A merge reaches `main` of the dev copy; a machine's installed copy changes
  only when the operator runs `orbit update`.
- Record its limits and carry on. `--budget-usd`, `--wall-clock-hours` and the fold-in bound warn when they are
  reached and stop nothing. `--hard`, which makes them stop new launches, is the operator's to pass for one
  drain: nothing sets it by default.

## What it does not give

- Nothing about minting beyond what a dispatched task already has: an agent of a drain mints found work only as
  the task brief's "Found work" section and the repository's rules allow (in a yolo session, `orbit yolo rules`).
- No drain on another repository's backlog, and no program or batch run: those have their own grants.
- No standing approval for the loop to commit or open a pull request. Without `--land-routes` it does neither.
  Passing `--land-routes` is the operator's separate approval for that invocation to commit and push only the
  twice-failed tasks' backlog routes and those of tasks that failed once and were not continued, and open
  one combined pull request in the loop's own worktree from `origin/<base>`. A later start may catch up an
  interrupted report before launching and update the same open routes PR. It leaves existing routes alone and touches no failed agent's worktree. This does not widen
  the standing grant: unattended callers must not add the flag on its behalf.
- The loop still merges nothing. The route pull request is the operator's to merge, or a later grant's.

The `STOP` file in a drain's state folder is the operator's switch: no new launch starts, and live runs finish.

## Never, under any grant

No production write, no force push, no `--admin`, no `orbit update`, `install.sh` or change to the installed copy.
Under `landing.authority: lander`, no worker merge: pinned pull requests go to the lander.

## Route publication decision

Agent decision (2026-11-08, yolo): keep route publication outside the standing grant and require explicit `--land-routes` approval per invocation. Why: this preserves the existing grant's scope and makes publication opt-in. Alternatives: widen the standing grant automatically (rejected: it would imply approval for unattended publication); omit route publication entirely (rejected: it would leave twice-failed tasks absent from the operator's backlog views).
