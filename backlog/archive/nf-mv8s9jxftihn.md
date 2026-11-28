---
id: NF-MV8S9JXFTIHN
title: "Keep the project map current: distill tasks closed and pull requests merged since the last build"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV8S9J43MM98, NF-MV8S578P1Q6G]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map refresh --class project` distils only sources new or changed since the last build (tasks closed, PRs merged and research or memory files changed after the recorded build commit), merges them into the project map without re-distilling the rest, re-embeds incrementally and swaps the result in. A rebuilt or superseded unit replaces its predecessor by stable source identity. Tests cover a second refresh adding only new sources and a changed task replacing its units."
    check:
      command: node --test tests/design-map-project.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The refresh can run on a schedule (beside Einstein's schedule) or after a program ends, and skips when nothing changed; it obeys the provider headroom gate. A test covers the no-change skip and the gate."
    check:
      command: node --test tests/design-map-project.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the refresh, its schedule and its cost per run."
    check:
      command: "grep -q 'refresh --class project' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-project-map-0-1, unit: 3, model: "claude-fable-5-1[1m]", harness: claude, reason: "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)", pr: 687, cost_usd: 21.93, cycle_minutes: 84, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Last step of the project knowledge map (docs/research/project-knowledge-map.md): a project's history grows with every closed task and merged PR, and a map built once goes stale within a program. Refresh incrementally so the map follows the work at a small, bounded cost.

Agent decision (2026-10-15, yolo): incremental refresh keyed by source identity, rather than a nightly full rebuild. Why: most history never changes once written; a full rebuild re-spends the whole distil cost. Alternatives: full rebuild on a schedule (rejected: cost grows with history); distil at each task close inside the unit's own session (rejected: adds model turns to every unit and couples delivery to the map).

Agent decision (2026-10-24, yolo): the refresh diffs a fresh HEAD snapshot against the map's built catalog by stable identity (task ID, PR number, research or memory path), distils only the added and changed sources into the existing raw records, deletes the superseded raw records, republishes through the existing merge, re-embeds only the entries without a vector, and promotes the staged source set last as the commit point. Why: an interrupted run then leaves the served map, catalog and embeddings untouched, and a rerun recomputes the same diff and resumes from the raw records, with no separate build ledger to keep consistent. Alternatives: promote the catalog first and keep a build record to detect an unfinished publish (rejected: two sources of truth that can disagree after a crash); a second intake into a new sources folder per commit (rejected: citations of unchanged sources would move to the new commit and every unit would be distilled again).
Agent decision (2026-10-24, yolo): the refresh defaults to Haiku with a USD 10 cap per run, reads headroom once and skips (exit 0, `reason` in the ledger row) instead of waiting, for a scheduled and a manual run alike. Why: the acceptance corpus was distilled with Haiku, so one model keeps provenance uniform; a scheduled job that waits ten minutes per reading holds a launchd slot for nothing when the next tick retries anyway. Alternatives: Sonnet by default (rejected: the intake measured a 20x cost for the same corpus); wait on headroom as the intake does (rejected: a scheduled tick is the retry).
Agent decision (2026-10-24, yolo): a program's end starts the scheduled refresh only while the refresh schedule is on; the hook runs from `program-stop` in settlement and `program stop`, detached, and never holds the end up. Why: the schedule is the operator's opt-in to paid refreshes; a program end that spends provider budget without it would be unscheduled work. Alternatives: always refresh at program end when `projectMap.dir` is configured (rejected: configuring a map to serve it is not consent to spend on it); a step in the program brief (rejected: a chain brief change needs its own pairwise outcome comparison and depends on the boundary agent following it).
Agent decision (2026-10-24, yolo): Orbit's own map is served from a copy of the dated intake at `~/orbit-project-map-live`, named as `projectMap.dir` in `.orbit/config.json`, and refreshed there; the dated folder stays frozen. Why: the cursor named this unit for the swap, unit 4's evaluation needs a served map, and the acceptance record's hash and artifacts must not change under it. Alternatives: refresh the dated intake in place (rejected: its recorded hash would no longer describe it); leave the swap and config to the operator (rejected: briefs would keep naming the design map alone and the refresh would have no configured target).
Agent decision (2026-10-24, yolo): the launchd and cron scheduler moved out of `scheduleMain` into an exported `installSchedule` in `ops/einstein_schedule.mjs`, which both Einstein and the refresh call. Why: the restore-on-failure and replace-only-this-job rules are subtle and now exist once; Einstein's schedule tests pass unchanged. Alternatives: a copy of the scheduler in the refresh module (rejected: two copies of a launchctl dance to keep in step); a new `ops/scheduler.mjs` (rejected: another runtime file to inventory for a move that changes no behaviour).
## Implementation and verification record
- `ops/design_map_refresh.mjs` (routed from `orbit design-map refresh --class project`): HEAD snapshot into a scratch folder, diff against the built catalog by stable identity (`stableSourceKey` in ops/design_map_project.mjs), distil added and changed sources into the existing `raw/` with the intake's cap, isolation and resumable records, delete superseded raw records, republish through `runMerge` (atomic swap), embed only entries without a vector (`embedIncrementally`), then promote the staged source set and manifest as the commit point. Ledger `<map>/refresh-log.jsonl`; one headroom reading before the first provider turn, skip instead of wait.
- `refresh --class project schedule daily|weekly|off [--check]` installs a launchd agent or crontab line through `installSchedule`, extracted from ops/einstein_schedule.mjs; Einstein's 21 schedule tests pass unchanged. `program-stop` (chain/program-runtime.mjs `programEnded`, chain/program.mjs `stopProgram`) starts the scheduled refresh in the background while the schedule is on; 311 program tests pass with the hook.
- AC1 and AC2: tests/design-map-project.test.mjs drives the CLI on a fixture repository with a stub provider, stub headroom gate and stub embedding command: a second build adding only new sources (three added, one changed, four provider turns, four embedded texts, three vectors reused, superseded codes gone, lint green, a third run skipped as no change); the headroom skip and the schedule-off skip before any turn; the schedule preview on both platforms; the program-end trigger with an injected spawn. AC3: docs/DESIGN-MAP.md "Keeping the project map current", the Commands bullet and the intake's future-work line; docs/PROGRAM.md `program-stop`; docs/REVIEW.md and the coverage inventory name the new module.
## First refresh of Orbit's own map (2026-10-24)
- The served copy: `~/orbit-project-map-live`, copied from the dated intake with its `sources-final` catalog (the original `sources/` lacked `repository_id` and `repository_roots`, which `projectOutput` requires; the records are identical). Lint: 6,053 entries valid. Named as `projectMap.dir` in Orbit's `.orbit/config.json`.
- `orbit design-map refresh --class project --dir ~/orbit-project-map-live --model haiku --cap-usd 10` from the main checkout at `fad3ed1d` against the catalog's `140c898c`: 177 added sources, 2 changed, 0 removed, computed in 21.6 seconds including the merged pull request list; then `skipped` with `headroom: 7d 81%, 5h 20% (limits 80% and 90%)` before any provider turn. The ledger row is the run's record; no scratch folder remained and the served map is unchanged.
- Agent decision (2026-10-24, yolo): leave the real refresh skipped rather than raise `--max-7d` to pass the gate. Why: the headroom gate is the rule every Orbit provider spend follows, and this program's other agents draw on the same window; the pending delta runs unchanged once the window allows (`orbit design-map refresh --class project` from the main checkout). Alternatives: `--max-7d 85` for this one run (rejected: an agent lifting the gate to produce its own evidence); Sonnet or a smaller cap (rejected: the gate reads the window, not the run's cost).
- Expected cost of that pending run from the acceptance rate (USD 9.62 for 1,037 segments): about USD 1.7 for 179 segments, plus local embedding of the new entries.
