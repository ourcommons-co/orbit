# Cursor: backlog-polish

- Runs: backlog-polish-2026-10-06 (unit 1), backlog-polish-2026-10-06-r2 (unit 2, ended `external`)
- Plan finished: no unit is left for a batch run. Do not start another run on this plan.

## Unit 1: chain-tests

- T-MUVYS2RONGP4: closed. `tests/helpers/chain-project.mjs` now drops every inherited CHAIN_* variable before the
  chain modules load and points CHAIN_REPO_ROOT at its fixture (it used `??=`, so an agent's value won). Its
  `chainEnv(extra)` builds every child env in plan-check, start and run tests. `tests/chain-isolation.test.mjs`
  runs those three files with a launched agent's variables aimed at a scratch repository and checks it is untouched.
- Found: none.

## Unit 2: installed-behind

- T-MUVZ3RZRJP6W: closed outside the run by PR #40 (merge b8be109), which landed while run r2's unit 2 agent
  worked. The unit's own PR #39 duplicated it and was closed unmerged.

## Unit 3: backlog-preview

- T-MUVZAAOTUCQ5: closed outside the batch by PR #44 (merge e796409).

## Unit 4: ac-progress

- T-MUVZAARE8429: dispatched from the backlog by the operator on 2026-10-06, outside the batch.

## For later work

- `npm test` is true inside a chain agent: run it as-is, with no `env -u` around it. A red local suite is real.
- A new chain test that imports chain modules imports `./helpers/chain-project.mjs` first and spawns through
  `chainEnv()`.
- Before starting a batch run, check that none of its tasks is dispatched elsewhere: units 2 and 3 of this plan
  were landed in parallel, and run r2 lost its only unit to that.
