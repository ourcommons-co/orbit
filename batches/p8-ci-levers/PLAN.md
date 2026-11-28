---
plan_version: 1
batch: p8-ci-levers
title: "CI levers: the coverage map for the CI files, scan/adopt/propagation once per job, shard 1's overhead, the macOS parallelism line, the program.test split and its timing refresh"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p8-ci-levers/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p8-ci-levers-unit-{unit}"
  branch: "feat/p8-ci-levers-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: coverage-map-ci-paths
    title: "Map the CI workflow and the CI test helpers in the review-coverage map"
    scope:
      tasks: [CH-MVGJES6CDW07]
    acceptance:
      - "Every acceptance criterion of CH-MVGJES6CDW07 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVGJES6CDW07 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The new paths are keys of tests/fixtures/review-coverage.json, the map the installed copy's `orbit test affected` already reads from the worktree (ops/test_affected.mjs), so the stage's later units select their tests without an `orbit update`; nothing under ops/ changes. Of the task's two forms, a second map would need a change to ops/test_affected.mjs that the installed copy does not have until the operator updates it, which the program never asks mid-stage."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: scan-adopt-once
    title: "Run scan, adopt and propagation once per CI job, not again inside the functional suite"
    scope:
      tasks: [CH-MVFUHYDFAKQ8]
    acceptance:
      - "Every acceptance criterion of CH-MVFUHYDFAKQ8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVFUHYDFAKQ8 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before."
      - "The task's choice (named steps kept and the three files left out of the functional selection, or the named steps dropped) is recorded per platform in the task file and in docs/BATCH.md with its reason, and docs/BATCH.md's lines on the shard selection and on macOS running the complete suite say what now runs where. The gate study's two whole-glob claim checks (docs/research/gate-reachability.md, Repository claim checks) are updated to the new selection in the same pull request."
      - "The exactly-once count is over the suite steps: the three named acceptance steps (scan, adopt, propagation) and the functional selection. The two isolated performance-budget steps, which re-run one named test each of tests/ops-tokens.test.mjs and tests/backlog-cli.test.mjs under `ORBIT_PERF_CHECK`, stay as they are and outside the count, and the tests/ci-workflow.test.mjs case names them as budget steps rather than ignoring them."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: shard1-overhead
    title: "Weight Ubuntu shard 1's fixed step overhead in the shard partition"
    scope:
      tasks: [CH-MVFUHYHNNFCR]
    acceptance:
      - "Every acceptance criterion of CH-MVFUHYHNNFCR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVFUHYHNNFCR is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The recorded overhead is taken from ordinary runs whose tested tree holds CH-MVFUHYDFAKQ8's change (at least that unit's own pull request run), each named by run and job id; with one such run the record says it is one observation. Runs from before that change measure the old step layout and are not its source."
      - "tests/fixtures/ci-timings.json's `source`, `duration_ms` and `ceilings` are unchanged: the snapshot refresh is unit 6 (CH-MVGKI0G4ST0U). If the overhead is recorded in that file, it is a separate top-level key, which the refresh keeps as it is."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: macos-parallelism
    title: "Print the macOS runner's availableParallelism and Node's default test concurrency"
    scope:
      tasks: [CH-MVFUHYUBL1CI]
    acceptance:
      - "Every acceptance criterion of CH-MVFUHYUBL1CI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVFUHYUBL1CI is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The pull request body quotes the line as its own first macOS job printed it, with the job id: that reading is what the task is for."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: split-program-test
    title: "Split tests/program.test.mjs so no one file sets the shard balance"
    scope:
      tasks: [CH-MVFUHYQ30XDT]
    acceptance:
      - "Every acceptance criterion of CH-MVFUHYQ30XDT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVFUHYQ30XDT is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before."
      - "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before."
      - "tests/fixtures/ci-timings.json is unchanged: unit 6 (CH-MVGKI0G4ST0U) refreshes it from this pull request's own run, and the pull request body names that run id (the first successful ordinary run on the final head) for it."
      - "If tests/program.test.mjs is renamed or removed, every entry that names it as a runtime file's covering test (tests/fixtures/review-coverage.json, docs/REVIEW.md) names the split file that now holds those tests, so `orbit test affected` and tests/review-inventory.test.mjs still find it."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: timing-refresh
    title: "Refresh the CI timing snapshot from the split's own run"
    scope:
      tasks: [CH-MVGKI0G4ST0U]
    acceptance:
      - "Every acceptance criterion of CH-MVGKI0G4ST0U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVGKI0G4ST0U is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The source run is the one unit 5's pull request body names; if that run is not a successful ordinary run of the split's final head, the pull request says why and uses the one that is."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p8-ci-levers

The one stage of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md), planned by RS-MVGJYZIKS0QZ. Six units, one
task each, on Codex `gpt-6.1-sol` with `agent_minutes` 60, one after another. It is the first program on the
affected-test loop (EN-MV9GSKJYWB8L, #470): no unit runs the local full suite. Each unit runs `orbit test affected`
and the listed files, the plan's checks below, and its task's non-suite checks; the pull request's `ci-ok` run on
the final head is its suite-green evidence. The checks add tests/ci-workflow.test.mjs and
tests/ci-timings-budget.test.mjs to the fast guards (scan, review inventory, backlog lint), since every unit edits
the workflow, the partition or their inputs. Handover stays at 60%, the standing grant's cap.

**Order.** The task's order, which the shared files force:

1. CH-MVGJES6CDW07 maps the workflow, the shard helper, the timing snapshot and the CI helpers in the coverage map.
   Until it lands, `orbit test affected` selects nothing for the files units 2 to 6 edit, so each would learn of a
   failure only from CI.
2. CH-MVFUHYDFAKQ8 runs scan, adopt and propagation once per CI job, and updates the gate study's two whole-glob
   claim checks.
3. CH-MVFUHYHNNFCR weights shard 1's fixed overhead in the partition. It depends on 2, which changes that overhead.
4. CH-MVFUHYUBL1CI prints the macOS parallelism line. It depends on 2: both edit the macOS functional step.
5. CH-MVFUHYQ30XDT splits tests/program.test.mjs, the file that sets the shard balance.
6. CH-MVGKI0G4ST0U, minted by RS-MVGJYZIKS0QZ with `depends_on: CH-MVFUHYQ30XDT`, refreshes the timing snapshot from
   unit 5's own ordinary run, so the split files stop taking the median fallback weight.

**Strictly one unit at a time.** No unit has `scope.paths`, so the queued-handover gate falls back to the lane's
surfaces, and every pull request touches `backlog/` and `tests/` inside them: each successor waits for its
predecessor's merge. Units 2 to 4 share `.github/workflows/test.yml` and `tests/helpers/ci-shard.mjs`, units 3, 5
and 6 meet in the partition's inputs, and each unit's own pull request run is the first observation of its lever,
which a second run in flight would confound.

**No configuration freeze.** Program 2026-10-20-1 froze the workflow, the shard helper and the timing snapshot. This
stage changes them on purpose, one lever per unit. The lane's surfaces name `.github/**` and `tests/**` for that
reason. `ops/**` stays out: no member should need it, and unit 1's line keeps the map's reader unchanged, so an
`ops/` file in a merged diff shows as `surface-check.outside`.

**What each unit records.** Its pull request body's "CI attempts" list (the first attempt's `ci-ok` run id and every
later publication by cause). The per-job timings the stage report reads come from GitHub for each unit's first
attempt, gathered by the stage-end session, so no unit spends time or a commit on them. Unit 4 also quotes the
macOS line it adds, and unit 5 names the run unit 6 takes as its source.

**BF-MVFC51PRDC2J on CI** (standing decision 1). If a unit's CI attempt fails only on ops-backlog `view writes
nothing`, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under "CI attempts"
as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body. The
stage-end session appends those notes to BF-MVFC51PRDC2J in its own pull request, so the note costs no publication
in the unit's. The rerun is not one of the two CI fix rounds, since no code changed. Any other red, on CI or in a
targeted test, follows the agent brief.
