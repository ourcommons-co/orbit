# Standing grant (fixture)

A plan inside these terms needs no authorisation.md of its own.

## What puts a plan outside it

- `authorisation.merge` other than `coordinator`, `authorisation.migrations` other than `none`,
  or `authorisation.mint` other than `none`.
- `limits.budget_usd_per_agent` above 60, `handover.pct` above 60,
  `limits.ack_timeout_minutes` above 10 or `limits.hang_minutes` above 45.
- `limits.unit_cap` above 8 or `limits.wall_clock_hours` above 24.
