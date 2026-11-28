---
id: CH-MVC5HJ6ROB1P
title: Refresh the CI timing snapshot from a C2 Ubuntu run and make runner parallelism and local per-file timings visible, with test selection, partitioning, concurrency, local ordering, platform placement and reuse unchanged
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/fixtures/ci-timings.json is refreshed from the CI_TIMING rows of both Ubuntu shards of one successful C2 pull_request run: run 39014715660 (PR #402) unless a test file has been added, removed or renamed since 157aada, in which case the most recent successful C2 Ubuntu run whose two shards cover every current file. source names that run_id, the PR head commit and the tested merge commit, the date, platform ubuntu-latest and the unit; duration_ms holds exactly one positive row per current tests/*.test.mjs and no other row, copied from the logs without rounding or editing. The file glob, ci-shard.mjs's partition() and the new-file median fallback are unchanged; the existing balance test (predicted totals within 1.3) passes on the refreshed snapshot."
    check:
      command: "node -e 'const fs=require(\"fs\");const d=JSON.parse(fs.readFileSync(\"tests/fixtures/ci-timings.json\",\"utf8\"));const k=Object.keys(d.duration_ms).sort();const c=fs.readdirSync(\"tests\").filter(f=>f.endsWith(\".test.mjs\")).map(f=>\"tests/\"+f).sort();process.exit(d.source.run_id!==38556100187&&JSON.stringify(k)===JSON.stringify(c)&&k.every(f=>d.duration_ms[f]>0)?0:1)' && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "tests/helpers/ci-shard.mjs's CI_SHARD line also carries parallelism, the integer os.availableParallelism() of the runner, and nothing else about the run changes: the same files, the same reporters, the same exit status. tests/ci-workflow.test.mjs's shard-command test asserts a positive integer parallelism in the printed line and fails on the parent commit."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "package.json's test script runs the same glob, tests/*.test.mjs, with the spec reporter pinned explicitly to stdout and tests/helpers/ci-timings.mjs as a second reporter to stdout, and with no --test-concurrency, ordering, shard or name-pattern flag. A test in tests/ci-workflow.test.mjs pins exactly that script and drives it in a scratch package with one passing and one failing file, redirected (not a terminal): exit status nonzero with the failure's assertion detail and the spec summary in the output and one CI_TIMING row per file, and exit status 0 for a passing-only run. The worker also runs the same comparison under a real pseudo-terminal (script -q, macOS) against the current script and records the result in the evidence file (exit status, failure detail, colour, summary); the coordinator's pre-mint probe of this arrangement on Node 26.3.0 is the reference."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: ".github/workflows/test.yml is byte-for-byte unchanged: its blob stays d41b1d41c63eb6244beb0c8b0fb284a80e8baa06, the C2 workflow (if another merged change has replaced it before dispatch, the worker substitutes the new main blob and records that as a decision). Test selection, Ubuntu sharding, macOS placement, reuse and the acceptance audit stay as they are, and every existing tests/ci-workflow.test.mjs and tests/base-verdict.test.mjs case passes unedited."
    check:
      command: test "$(git hash-object .github/workflows/test.yml)" = d41b1d41c63eb6244beb0c8b0fb284a80e8baa06 && node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's 'CI concurrency budget' says that the CI_SHARD line carries the runner's parallelism, that a local npm test prints CI_TIMING rows beside the spec output, and that a refresh replaces the whole snapshot from one run (naming its run and commits); nothing it says about selection, partitioning, macOS or reuse changes."
    check:
      command: grep -q 'parallelism' docs/BATCH.md && grep -q 'npm test' docs/BATCH.md
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "Review item: docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md opens with its configuration line (C3, the installed revision, the workflow blob id, side slot priority) and records from the jobs API and raw step logs of this task's own pull request run, separately: per Ubuntu shard the predicted total from CI_SHARD beside the observed functional-step duration; each job's whole duration and the job that bounded ci-ok; the acceptance-audit step duration on shard 1; total PR completion time (final push to ci-ok, and ci-ok to merge); the printed parallelism of both shards; and the before figures from run 39014715660 (predicted 327.6 s per shard; functional 536 s and 570 s; whole jobs 603 s and 600 s; audit 4 s). It has an empty 'Second sample' section for the coordinator to fill from #8's pull request run. It claims no saving: the about-17-second balancing difference from the pre-mint analysis is one sample under fixed durations, not a guaranteed saving or a bound."
    check:
      command: test -s docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md && grep -q 'C3' docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md && grep -q '39014715660' docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md && grep -q 'Second sample' docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md
      expected_exit: 0
  - id: AC7
    done: true
    covers: suite-green
    text: The whole suite passes on the final revision, once, through the installed slot (orbit load run --priority side -- npm test). No other full suite runs for measurement.
    check:
      command: npm test
      expected_exit: 0
---

**Purpose: refresh the measurement inputs and add visibility. This is not a speed change and must not alter what
the suite tests, in what order, how concurrently, or on which platform.**

Validation delivery runbook row 7a (docs/plans/validation-delivery/RUNBOOK.md, "F2" in the preserved proposal):
dispatched alone between #7 and #8; its merge starts configuration C3, and #8's pull request run is its second
sample. No `orbit update` and no activation checkpoint: the shard helper runs from the CI checkout and `npm test`
from each worktree.

## Why

`tests/fixtures/ci-timings.json` dates from run 38556100187 (2026-10-14). In PR #402's run 39014715660 (C2,
tested merge `dd2a335`, all success) the fixture predicted 327.6 s per Ubuntu shard while the same split measured
531.8 s and 566.1 s in per-file sums (functional steps 536 s and 570 s; whole jobs 603 s and 600 s; shard 1, which
also carries the acceptance audit, bounded ci-ok). It has no row for 7 of the 105 current files
(acceptance-evidence, design-map-dev, design-map-faithfulness, design-map-mcp, design-map-study, memory-init,
program-runtime), and several large files have grown (program 115 to 212 s, ops-ui 23 to 58 s, ops-tooling 1 to
36 s). The inputs that #14 (RS-MVA7HZQGJ4PK) and any later scheduling decision read are therefore stale.

Re-partitioning #402's 105 rows predicts 549.0 s and 548.9 s. Under those fixed durations the balancing difference
is about 17 s, but that is one sample: hosted durations vary between runs, and shard 1's audit varied from 4 s
(#402) to about 80 s (#400), so no saving is claimed and none is a bound.

Ubuntu per-file sums roughly equal the functional step's wall time, while macOS's per-file sum is about 3.3 times
its wall time. Printing the runner's parallelism confirms or refutes the reading that Ubuntu files run nearly one
at a time; acting on it (test concurrency) is a separate, later experiment.

The sources are preserved in the configured ideas directory, folder
`rs-mva7-prelim-2026-10-17/f2-pr402-run-39014715660/` (raw logs of jobs 117344331903, 117344331929, 117344331936,
the run and jobs JSON, `analyze.mjs` and its output, the reporter probe, PROVENANCE.md, SHA256SUMS); this task
carries the facts it needs. The proposal is `PROPOSAL.md` §3 (F2) in the parent folder.

## Reporter arrangement (probed before minting)

Pinning `--test-reporter=spec --test-reporter-destination=stdout` beside the timing reporter does not rely on
Node's default reporter. On Node 26.3.0 / npm 11.16.0, with one passing and one failing file, the arrangement and
the current script both exited 1, both showed the assertion diff and the spec summary, both coloured output only
under a real pseudo-terminal, redirected and terminal alike; the new one added one `CI_TIMING` row per file, and a
passing-only run exited 0. No other Node major was installed to probe. CI never runs `npm test` (Ubuntu runs
`ci-shard.mjs`, macOS calls `node --test` with TAP and the timing reporter), and the acceptance audit matches the
command string `npm test` without reading `package.json`.

## Plan

1. Red first: extend the shard-command test to require `parallelism`, and add the `npm test` script test; both
   fail on the parent.
2. Refresh the fixture from the source run's two Ubuntu shard logs (`gh api repos/{owner}/{repo}/actions/jobs/<id>/logs`),
   all rows, no hand edits; confirm the current file set first (AC1).
3. Add `parallelism` to the `CI_SHARD` line; change the `test` script; one or two sentences in docs/BATCH.md.
4. Targeted checks, ShellCheck not needed (no shell file), the full suite once through the slot (AC7).
5. Push; from this PR run's jobs API and raw logs write the evidence file (AC6) before merging, then record the
   post-merge main run in its Landing evidence. Leave "Second sample" for the coordinator.

## Rollback

Revert the commit: the previous fixture, shard line and test script return. Nothing else reads the new field or
the local rows.

## Not in scope

The partition algorithm or its fallback; test selection; `--test-concurrency` (proposal F5); local suite ordering
(F4); macOS placement; reuse or base-verdict; splitting large test files or a third shard (F7); the acceptance
audit's placement on shard 1; weighting shards for non-test steps; BF-MVC2RIQE4V7R and BF-MVC2RIVBAL7X.

## Decisions

Agent decision (2026-10-17, yolo): check fixture coverage at refresh time in AC1 instead of adding a permanent test that every file has a row. Why: the documented median fallback exists so a new test file never needs a refresh first. Alternatives: a permanent coverage test (rejected: would force a refresh with every new test file); no coverage check (rejected: the refresh's completeness would go unproven).

Agent decision (2026-10-17, yolo): pin the spec reporter explicitly in `npm test` and send both reporters to stdout. Why: adding any reporter replaces Node's default, and an explicit spec keeps the output the operator reads today without depending on the default's terminal detection. Alternatives: timing rows to a file (rejected: invisible in the slot's output and a new artefact to manage); timing reporter only (rejected: loses readable failures).

Agent decision (2026-10-17, yolo): the coordinator fills the second sample from #8's pull request run. Why: that run happens after this task merges, and the operator asked for no extra full suite for measurement. Alternatives: hold this task open until #8 lands (rejected: blocks the chain); run an extra CI cycle (rejected: measurement-only work).

Agent decision (2026-10-17, yolo): inspect the implementation PR run and commit its evidence before enabling merge; record final-published checks and post-merge timings in the PR Landing evidence. Why: F2 explicitly requires evidence before merge, while future merge facts cannot be embedded in their own merged tree. Alternatives: immediate auto-merge (rejected: can land before evidence review); repeated evidence-only pushes to embed each new run (rejected: creates an endless measurement/CI cycle).
