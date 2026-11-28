---
id: CH-MVFXPHQSKJDS
title: "CI evidence collector: the ten most recent ordinary pull request runs as a table and JSON, with first-attempt ci-ok, last test job, attempts and dependency-edge delays"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node tests/helpers/ci-evidence.mjs [--last 10] [--repo <owner/name>] [--exclude <branch glob>]... [--json]` prints, for the N most recent ordinary pull request runs (event pull_request, the test jobs executed rather than skipped, no excluded branch), one row per run: run id, pull request, created-at, first-attempt seconds from run creation to the ci-ok verdict, the last test job to finish and its lead over the next, attempts, flaky red (attempt 1 red in a test job and a later attempt green on the same head), and every dependency-edge delay over 60 s (a job created more than 60 s after the last of its needs completed, named with its edge and seconds); then p50 and p90 of the verdict seconds, the flaky-red count and the delay count over the window. The analysis is a pure function over the Actions API's run and jobs JSON, proved by tests/ci-evidence.test.mjs over recorded fixtures (docs/research/gate-reachability.json's shape, plus a fixture with a delay and one with a flaky retry); only the fetch shells out to gh. It names no repository: the repository comes from --repo or `gh repo view`."
    check:
      command: node --test tests/ci-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/BATCH.md names the collector beside the suite timing advisory as the way to read the restated release gate's criteria (verdict p50 and p90, flaky reds, dependency-edge delays) and the 1.35 attempts-per-PR rule's window, and docs/research/gate-reachability.md's measurement-tooling note points to it."
    check:
      command: grep -q 'ci-evidence' docs/BATCH.md && grep -q 'ci-evidence' docs/research/gate-reachability.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-1, unit: 1, model: gpt-6.1-sol, cycle_minutes: 27 }
---

The restated release gate for EN-MV9GSKJYWB8L (its decision of 2026-10-20) reads the ten most recent ordinary pull
request runs: first-attempt `ci-ok` p50 and p90, flaky reds, dependency-edge delays and platform evidence. Nothing in
the repository produces that reading. The program records `ci_attempts` and first-pass share (docs/PROGRAM.md §8.1,
§11) but neither delays nor publications by cause, and docs/research/gate-reachability.json was collected by hand
with two scratch scripts, now kept beside the study as docs/research/gate-reachability.collect.mjs and
gate-reachability.timeline.mjs. Without a collector, the evidence is the operator at a terminal with `gh api`.

**Definitions** (keep them as the gate study and the handover use them):
- *Ordinary run*: a full-suite pull request run not made to measure (`--exclude` names measurement branches, such as
  RS-MVFUHYLZKKV2's). Backlog-only and verified-reuse runs, whose test jobs skip, do not count.
- *Verdict seconds*: first attempt, run `created_at` to the `ci-ok` job's `completed_at`.
- *Flaky red*: attempt 1 failed in a test job and a later attempt of the same run succeeded (same head), so no code
  changed between red and green.
- *Dependency-edge delay*: a job whose `created_at` is more than 60 s after the latest `completed_at` among the jobs
  it `needs` (the workflow's graph: scope → the test jobs, backlog and reuse-verified → ci-ok). The one observed so
  far was GitHub-side (#443's run 39280507122: scope's steps done at 15:46:42, job closed 15:50:29).
- *Last test job and lead*: the test job with the latest `completed_at` on attempt 1 and its seconds over the next.

**Seeds.** docs/research/gate-reachability.collect.mjs (per job and attempt: functional and whole seconds, CI_TIMING
rows, run created to ci-ok) and gate-reachability.timeline.mjs (each job's start and end relative to run creation, the
last finisher and its lead). Keep their per-file and timeline output reachable behind flags or leave them as they are;
the new helper's job is the ten-run table.

**Where it runs.** First unit of the fixture-reliability program (RS-MVEMUCUXKJ21), so the stage's end session can
print the table into the stage report; the morning after, the operator reads the gate from it; afterwards, the 1.35
attempts-per-PR window after EN-MV9GSKJYWB8L lands.

## Tests that prove it

- tests/ci-evidence.test.mjs: the pure analysis over recorded Actions JSON fixtures: verdict seconds, last job and
  lead, attempts, a flaky red detected only when a later attempt is green on the same head, a delay detected on the
  scope → test edge and not on an edge under 60 s, p50 and p90, and the exclusion of skipped-matrix and excluded-branch
  runs.
- The docs greps in AC2.

Agent decision (2026-10-20, yolo): report first-attempt delays and finish times and inspect later same-head attempt metadata for flaky retries. Why: the gate's observations are first-attempt, while GitHub carries earlier job executions into retry lists with rewritten creation times. Alternatives: analyze retries' raw creation times (rejected: confuses manual wait with scheduling stalls); omit later attempts (rejected: loses flaky-red evidence).

Agent decision (2026-10-20, yolo): fetch each selected PR's full publication history and resolve merged PRs through commit associations. Why: a ten-run window hides older publications, and merged Actions runs have empty pull_requests arrays. The raw ratio includes cancellations; the separate ten-accepted-unit cohort comes from program unit records and PR CI-attempt causes. Alternatives: count only window runs (rejected: undercounts attempts per PR); infer numbers from branch names (rejected: names do not identify PR numbers).

Agent decision (2026-10-20, yolo): revalidate the full suite with only CHAIN_REPO_ROOT removed from its test child after recording the first local red. Why: the named base-verdict fixture fails reproducibly with main !== trunk under the inherited launcher variable and passes when only that variable is removed; the suite's code and assertions stay the same. Alternatives: retry with the inherited environment unchanged (rejected: repeats the demonstrated deterministic failure); fix base-verdict within this collector unit (rejected: expands beyond the assigned task).
