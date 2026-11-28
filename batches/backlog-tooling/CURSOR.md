# backlog-tooling cursor

Run 2026-10-11-2-tooling-0-1 (program 2026-10-11-2, stage `tooling`). Last unit done: 3 (`close-actuals`).

## Done

- Unit 1, BF-MV3FHH31U321: DONE (PR #165). Ops → REFRESH watches its close-out PR's checks once a minute.
- Unit 2, EN-MV3G8P9YASX6: DONE (PR #166). New tasks carry `origin` (`originOf()`); `list --json` carries it.
- Unit 3, EN-MV3G8QA2MB3H: DONE. `backlog_cli.mjs done <id>` in a batch agent writes one line
  `actuals: { run, unit, model, pr, cost_usd, cycle_minutes, ci_attempts, first_pass }` from the run log (and the
  program log for first_pass), leaving out what it cannot know. An agent's close comes before its unit-end, so it
  has run, unit, model and the cycle so far. `done <id> --run <run> --unit <n>` (no CHAIN_* needed) refills it after
  the unit ends, merging into the block of the same run and unit. Exported for unit 4: `actualsOf()`,
  `ACTUALS_FIELDS`, `actualsErrors()`, `chainUnit()`. `list`/`show --json` carry `actuals` (null when absent).

## Tooling changes the next agents run on

- AGENT.md section 3 step 7: `unit-end` also takes `ci_attempts` (CI runs the PR took, from `gh run list`; leave it
  out when that fails). It is optional in run.mjs's contract; an older unit-end without it still validates.
- chain/briefs/PROGRAM.md, "Surfaces and acceptance": the boundary session runs `done <id> --run --unit` for each
  task an accepted unit closed, and lands the actuals through its pull request.
- `done` with no CHAIN_* writes nothing new, as before. Lint checks `actuals`; tasks without it still lint clean.
  No command, task id or file format changed incompatibly.

## Found, not minted (plan `mint: none`)

- tests/ops-ui.test.mjs "live tab status: a Codex tab follows its rollout…": a timing flake (unit 2). It did not
  recur in unit 3's two full runs.

## Left

Units 4-10 as planned. Unit 4 (EN-MV3G8QEMXMRP) may start: its dependency EN-MV3G8QA2MB3H is DONE. At unit 8's
refresh, drop EN-MV3G8QSBO9V3 if EN-MV3G8QJ8BX2P (unit 6) or EN-MV3G8QNSBZ72 (unit 7) is not DONE. Dropped so far: none.
