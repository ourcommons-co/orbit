---
plan_version: 1
batch: p7-fixtures
title: "Fixture reliability: the CI evidence collector, then the local-suite fixture fixes, the fired ones first and the tests/ops-ui.test.mjs units last"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p7-fixtures/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p7-fixtures-unit-{unit}"
  branch: "feat/p7-fixtures-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: ci-evidence-collector
    title: "CI evidence collector: the ten most recent ordinary pull request runs as a table and JSON"
    scope:
      tasks: [CH-MVFXPHQSKJDS]
    acceptance:
      - "Every acceptance criterion of CH-MVFXPHQSKJDS holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "CH-MVFXPHQSKJDS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
      - "The table also reports a job-close delay: a job whose completed_at is more than 60 s after its last step completed, named with the job and seconds. A fixture built from run 39280507122 (scope's last step ended 15:46:42, the job closed 15:50:29, docs/research/gate-reachability.md) proves it, since the dependency-edge rule alone misses that stall."
      - "For each pull request in the window the collector also reports every run and attempt that pull request published, not only the runs inside the window, so the 1.35 attempts-per-PR rule can be read from it; or docs/BATCH.md says the collector does not read that rule and names what does."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: launcher-guard-pgrep
    title: "Investigate the intermittent pgrep internal error in the launcher guard fixture"
    scope:
      tasks: [T-MV46V1SL0M3S]
    acceptance:
      - "Every acceptance criterion of T-MV46V1SL0M3S holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "T-MV46V1SL0M3S is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: file-opener-suite-load
    title: "Reproduce and remove the intermittent file-opener CLI test failure under suite load"
    scope:
      tasks: [BF-MV8253FXXRAX]
    acceptance:
      - "Every acceptance criterion of BF-MV8253FXXRAX holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MV8253FXXRAX is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: worktrees-hold-age-clock
    title: "Control the WORKTREES by-path hold age fixture across minute boundaries"
    scope:
      tasks: [BF-MVBQBCTS9FW7]
    acceptance:
      - "Every acceptance criterion of BF-MVBQBCTS9FW7 holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MVBQBCTS9FW7 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: load-wait-notice-clock
    title: "Control heavy-slot wait-notice holder ages across the 130-second boundary"
    scope:
      tasks: [BF-MVC2RIVBAL7X]
    acceptance:
      - "Every acceptance criterion of BF-MVC2RIVBAL7X holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MVC2RIVBAL7X is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: resident-startup-ack-drain
    title: "Drain pending resident fixture searches when startup acknowledgement fails"
    scope:
      tasks: [BF-MVCBI89SXSQ7]
    acceptance:
      - "Every acceptance criterion of BF-MVCBI89SXSQ7 holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MVCBI89SXSQ7 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: pty-teardown-drain
    title: "Drain the PTY master while reaping in the pty-run and ops-ui PTY harness teardowns"
    scope:
      tasks: [BF-MVEPBTQN4A6M]
    acceptance:
      - "Every acceptance criterion of BF-MVEPBTQN4A6M holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MVEPBTQN4A6M is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: phase-progress-clock
    title: "Control the phase-progress fixture clock across elapsed-second boundaries"
    scope:
      tasks: [BF-MVC2RIQE4V7R]
    acceptance:
      - "Every acceptance criterion of BF-MVC2RIQE4V7R holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "BF-MVC2RIQE4V7R is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: fzf-sibling-producers
    title: "Prevent sibling Ops Node producers from restoring fzf terminal modes"
    scope:
      tasks: [T-MVCBNBORMWYQ]
    acceptance:
      - "Every acceptance criterion of T-MVCBNBORMWYQ holds and its check commands pass, its suite-green criterion as standing decision 1 allows."
      - "T-MVCBNBORMWYQ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection)."
      - "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief."
      - "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p7-fixtures

The one stage of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md), planned by RS-MVEMUCUXKJ21. Nine units, one
task each, on Codex `gpt-6.1-sol` with `agent_minutes` 90, one after another. The plan's checks are the fast guards
(scan, review inventory, backlog lint); each task's suite-green criterion is the one local full suite, which CI
repeats. Handover stays at 60%, the standing grant's cap.

**Order.** The collector first (CH-MVFXPHQSKJDS): it shares no file with the fixture units and the stage's end
session needs its table. Then the two that fired in the manual window's local full suites, T-MV46V1SL0M3S (pgrep exit
3, #411's attempt 07) and BF-MV8253FXXRAX (the file-opener window, #412's attempt 08). Then the source-review finds
outside tests/ops-ui.test.mjs: BF-MVBQBCTS9FW7, BF-MVC2RIVBAL7X (the only member on tests/ops-load.test.mjs) and the
negative-path hygiene of BF-MVCBI89SXSQ7. Last, the three tests/ops-ui.test.mjs units, one after another:
BF-MVEPBTQN4A6M first, so a later ops-ui unit that hits its own PTY deadline reports it instead of a bare spawn
timeout; BF-MVC2RIQE4V7R; and T-MVCBNBORMWYQ, the product change in three Ops pickers, which also edits
tests/ops-backlog.test.mjs, where BF-MVFC51PRDC2J's flake lives.

**Strictly one unit at a time.** No unit has `scope.paths`, so the queued-handover gate falls back to the lane's
surfaces, and every pull request touches `backlog/` and `tests/` inside them: each successor waits for its
predecessor's merge. That serialises the shared test files and keeps one local full suite and one pull request CI
run in flight at a time, which the per-unit local-suite record and the CI sample need.

**What each unit records.** The acceptance lines above ask each pull request for its local full suites and its CI
attempts by cause; the stage's end session reads them beside the slot's own records (PROGRAM.md, "The stage
report").

**Known owners at planning** (for standing decision 1; a unit cites the task whose body names the failing test):

| Test | Owner |
|---|---|
| tests/run.test.mjs `launcher: reports no guard as none, and a guard it stopped as stopped` | T-MV46V1SL0M3S |
| tests/ops-open-file.test.mjs `CLI opens only allowed regular files as one literal argument and reports errors` | BF-MV8253FXXRAX |
| tests/ops-backlog.test.mjs `view writes nothing` | BF-MVFC51PRDC2J |

Ownership alone is not cause: the exception also needs the failure to match the owner's recorded symptom and the
failing test's file to be untouched by the unit's diff. A test whose owner has already landed in this stage is no longer owned by an open task: if it fails again, the
fix did not hold, and the ordinary rule applies.

**BF-MVFC51PRDC2J on CI** (standing decision 2). If a unit's CI attempt fails only on ops-backlog `view writes
nothing`, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under "CI attempts"
as a flaky retry, and appends a dated line to BF-MVFC51PRDC2J's body in its own pull request naming the run, the job
and the path the assertion printed. The rerun is not one of the two CI fix rounds, since no code changed.
