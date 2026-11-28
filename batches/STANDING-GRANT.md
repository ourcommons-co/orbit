# Standing grant for Orbit's batch runs

A batch run on a plan inside these terms needs no `authorisation.md` of its own: `orbit chain start` records this
grant as the run's, as `main` holds it when the run starts (docs/BATCH.md, section 3.5). A plan outside them needs
the operator's own grant for that run, landed beside it as `authorisation.md`.

**Granted by the operator on 2026-10-05**, choosing "BATCH, agents merge" for Orbit's own backlog: each unit's agent
opens its pull request and hands its pinned head to the lander. The operator authorized this landing migration on 2026-11-10. A merge reaches `main` of the dev copy only; a
machine's installed copy changes only when the operator runs `orbit update`.

## What a run may do

- Each unit's agent pins its pull request head, applies `ready-to-land` and exits without polling or merging (`authorisation.merge: lander`,
  as the agent brief's section 3 describes): this is the operator's approval for the lander to fast-forward the tested batch, for the
  units of the run's plan only.
- Close the backlog tasks it finished, in the same pull request; route the ones it could not finish to the operator.

## What puts a plan outside it

These are pinned in `.orbit/config.json` (`chain.standingGrant.terms`), which `orbit chain plan-check` and the
pre-flight apply:

- `authorisation.merge` other than `lander`, `authorisation.migrations` other than `none`, or
  `authorisation.mint` other than `none` (found work is listed for the operator, not minted unattended).
- `limits.budget_usd_per_agent` above 50, `limits.unit_cap` above 10, `limits.wall_clock_hours` above 24,
  `handover.pct` above 60, `limits.ack_timeout_minutes` above 10 or `limits.hang_minutes` above 60.

## Never, under any grant

No production write, no force push, no `--admin`, no worker merge; only the lander fast-forwards a green tested batch, no `orbit update`, `install.sh`
or change to the installed copy.
