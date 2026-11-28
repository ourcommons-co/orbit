---
plan_version: 1
batch: backlog-polish
title: "Isolate the chain tests, flag a stale installed copy, and make BACKLOG readable with criterion progress"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/backlog-polish/CURSOR.md
workspace:
  worktree: ".claude/worktrees/backlog-polish-unit-{unit}"
  branch: "feat/backlog-polish-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 4
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: chain-tests
    title: "Isolate the chain tests from a chain agent's CHAIN_REPO_ROOT"
    scope:
      tasks: [T-MUVYS2RONGP4]
    acceptance:
      - "Every acceptance criterion of T-MUVYS2RONGP4 holds and its check commands pass."
      - "T-MUVYS2RONGP4 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: installed-behind
    title: "Warn everywhere Orbit runs when the installed copy is behind origin"
    scope:
      tasks: [T-MUVZ3RZRJP6W]
    acceptance:
      - "Every acceptance criterion of T-MUVZ3RZRJP6W holds and its check commands pass."
      - "T-MUVZ3RZRJP6W is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: backlog-preview
    title: "Make the BACKLOG preview easy to read, and open a task's full view on enter"
    scope:
      tasks: [T-MUVZAAOTUCQ5]
    acceptance:
      - "Every acceptance criterion of T-MUVZAAOTUCQ5 holds and its check commands pass."
      - "T-MUVZAAOTUCQ5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: ac-progress
    title: "Track acceptance-criterion progress on the task's branch and show it in BACKLOG"
    scope:
      tasks: [T-MUVZAARE8429]
    acceptance:
      - "Every acceptance criterion of T-MUVZAARE8429 holds and its check commands pass."
      - "T-MUVZAARE8429 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# backlog-polish

Four open agent tasks on Orbit's backlog, one per unit, in an order where each unit's base already holds what it needs:

1. **chain-tests** (T-MUVYS2RONGP4) first: it touches only tests and makes `npm test` green inside a chain agent, so
   every later unit of this run sees a true local suite instead of a false red to explain away.
2. **installed-behind** (T-MUVZ3RZRJP6W): the installed-copy behind check, its Ops row, a SessionStart hook and
   `orbit update --check`.
3. **backlog-preview** (T-MUVZAAOTUCQ5): the BACKLOG preview and full view.
4. **ac-progress** (T-MUVZAARE8429) last: it depends on unit 3's preview, and it changes the tooling this run uses
   (the backlog CLI's task format and `chain/briefs/BACKLOG-UNIT.md`).

## Traps

- **A run is live beside this one.** backlog-review's last unit (T-MUV5TF88XFS5, kind templates) may still be open when
  this run starts. It makes `backlog_cli.mjs lint` require `kind` and `covers` on every open task and tags this
  plan's four task files. If it lands first, rebase over it. A task file it tagged is still closed only through
  `done`. A criterion you add or change must then satisfy the new lint. Do not rewrite these tasks' criteria.
- **Unit 2 and unit 3 both edit docs/OPS-MENU.md** (the UPDATE row, then the BACKLOG section). Unit 3 rebases over
  unit 2's doc change. Keep the row ordering unit 2 sets (UPDATE after the numbered rows, like NOT LANDED).
- **Unit 3 lays its preview out with the type code and per-type counts** that backlog-review's unit 3 already landed
  (T-MUV5SC56O328). Build them in, not around them.
- **Unit 4 changes BACKLOG-UNIT.md**, the brief each later agent reads from the freshly pulled base. It is the last
  unit, but keep the change additive anyway: an agent that skips marks still closes its task. It also overlaps
  kind-templates in `backlog_cli.mjs` rowOf and lint. Whichever lands second rebases over the other, and a criterion's
  `done` and `covers` must both pass through.
- **Unit 2's SessionStart hook runs in every Claude session**, this run's agents included. It must read only the cache
  and never block or fail session start. Tests use a fixture installed copy and origin, never `~/orbit`, and nothing
  runs `orbit update`.
