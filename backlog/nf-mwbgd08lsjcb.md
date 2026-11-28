---
id: NF-MWBGD08LSJCB
title: Report a repository's pull request pipeline health with orbit pr audit
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit pr audit --json` prints one row per ISO week with: pull requests opened and merged; open-to-merge minutes at p50, p75 and p90; pull requests reopened; pull requests that merged the base in; pull-request runs total, failed and cancelled; failed runs shorter than `--quick-minutes` (default 3); and failed heads counted by failing job. The test 'pr audit reports weekly time to merge and failures by job' in tests/pr-audit.test.mjs runs ops/pr_audit.mjs as a child process with a stub `gh` on PATH that replays recorded pages, and asserts the printed JSON."
    check:
      command: "grep -q 'pr audit reports weekly time to merge and failures by job' tests/pr-audit.test.mjs && node --test tests/pr-audit.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: behaviour-test
    text: "It runs on any repository: `--repo <owner/name>` and `--since <date>` need no `.orbit/config.json`, and with neither it reads the current checkout's `origin`. Where the pull requests carry `ready-to-land:` pins and `landed:` comments it reports pin-to-landed minutes per week; where they carry none it prints `unknown` for that column, never 0. The test 'pr audit runs outside an adopted project and reports unknown without pins' covers both."
    check:
      command: "grep -q 'pr audit runs outside an adopted project and reports unknown without pins' tests/pr-audit.test.mjs && node --test tests/pr-audit.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The report ends with what the audit itself cost: the GitHub API points spent, and the pool's remaining count and reset time, read from the rate-limit endpoint before and after the sweep. It refuses to start, with exit 2 and the remaining count in the message, when the pool holds fewer points than `--reserve` (default 1000). The test 'pr audit reports the API points it spent and refuses under the reserve' covers both."
    check:
      command: "grep -q 'pr audit reports the API points it spent and refuses under the reserve' tests/pr-audit.test.mjs && node --test tests/pr-audit.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    done: true
    covers: behaviour-test
    text: "A read that fails or is cut short (a non-zero `gh` exit, a page of the run list at GitHub's 1,000-result cap) fails the audit with exit 1 and names the query; it never prints a partial table as complete. The test 'pr audit fails on a failed or capped read' covers a failed page and a capped window."
    check:
      command: "grep -q 'pr audit fails on a failed or capped read' tests/pr-audit.test.mjs && node --test tests/pr-audit.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/AGENT-REFERENCE.md's request → command table and `orbit help` name `orbit pr audit`; docs/LAND.md's batch record table lists `landed_at`, which the record already carries; changelog.d/nf-mwbgd08lsjcb.md says what the next `orbit update` adds."
    check:
      command: "grep -q 'orbit pr audit' docs/AGENT-REFERENCE.md && grep -q 'landed_at' docs/LAND.md && test -f changelog.d/nf-mwbgd08lsjcb.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: docs/research/pr-pipeline-audit-2026-11.md }
    - { kind: path, ref: docs/research/pr-pipeline-audit-2026-11.json }
    - { kind: path, ref: ops/land_path.mjs }
  outputs:
    - { kind: interface, ref: "orbit pr audit", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: docs/AGENT-REFERENCE.md, ac: [AC5] }
  effects:
    writes: [ops/pr_audit.mjs, bin/orbit, tests/pr-audit.test.mjs, lib/operator-help.mjs, docs/AGENT-REFERENCE.md, docs/LAND.md, changelog.d/nf-mwbgd08lsjcb.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: standard
  consequence: low
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 8.253822, session: db20e33e-726b-4d22-863c-ca48aabb2531, usage: { input: 1380, cache_creation: 178282, cache_read: 7422327, output: 56376 }, context_pct: 21 }
---

Make the pull request pipeline audit of 2026-11-11 one command, so the next reading costs a command and not a
session, and so a change to the pipeline can be judged by the same numbers before and after.

## Why

docs/research/pr-pipeline-audit-2026-11.md found that Orbit's median time to merge rose from 9 to 21 minutes between
the weeks of 2026-10-19 and 2026-11-02, and that one cause, a pull request body failing the design-map record lint,
accounted for 162 of 234 failed pull-request runs. Nothing in Orbit reports either number. The audit took about
270 GraphQL points and a set of one-off jq programs; its aggregates are in
docs/research/pr-pipeline-audit-2026-11.json, which is the shape to reproduce.

It must work on a repository that has adopted Orbit and on one that has not: the comparison repository in the audit
lands through GitHub's merge queue, and the same weekly table was what showed its catch-up merges falling from 42%
of pull requests to 15% once the queue was on.

## What it reads

- Pull requests, with their timeline (reopened events, commits with more than one parent, merge-queue events) and
  comments: GraphQL `pullRequests`, 50 a page; 25 with a lighter field set when a page times out.
- Workflow runs: REST `actions/runs`, in date windows small enough to stay under the 1,000-result cap. A capped
  window is an error, not a short count: the audit's first pass lost 42 runs this way.
- Per-head check runs for failed heads: GraphQL `statusCheckRollup`, to name the failing job.
- The rate-limit endpoint, before and after.

## Decisions carried from the audit

- Runs are joined to pull requests by head SHA where the pull request's commits are known, not by branch name: reused
  branch names made runs-per-pull-request unusable in the audit.
- The run list shows only a run's latest attempt. Say so in the output; do not present re-run failures as counted.
- The lander's batch record already carries `landed_at` (ops/land_path.mjs, `markLanded`); pin-to-landed comes from the
  pin and `landed:` comments so it also works from a machine that never ran the lander. docs/LAND.md's record table
  does not list the field yet.
- `orbit land costs` (docs/LAND.md, "Cost and execution accounting") already reports, for the last 30 or so runs of
  the test workflow, executed jobs by category (pre-screen, batch, main reuse, main full, scheduled macOS, retries)
  and pin-to-receipt latency per landed pull request, from the lander's own records. This command does not repeat
  that: it is the weekly, per-pull-request view (time to merge, reopens, catch-ups, failures by job) that works with
  no lander record and in a repository with no lander. Where both can answer, as with pin-to-landed minutes, the two
  must agree on the same pull requests; say so in the test for AC2 if a fixture carries both.
- No fleet-wide GitHub API usage log is asked for here. The audit found no recorded rate-limit hit and read the pool at
  185 of 5,000 used; reporting the audit's own cost is the proportionate step.

## Tests that prove it

- tests/pr-audit.test.mjs: ops/pr_audit.mjs as a child process on a scratch folder with a temporary HOME and a stub
  `gh` first on PATH that replays fixture pages (tests/helpers/ops-fixture.mjs, `withoutOrbitEnv`). One named test per
  criterion, as above.
- The failure cases name the audit's own boundary: a failed page, a capped run window, a pool under the reserve.
- Assert the printed JSON and the exit code, never a private field or the stub's call count.

Related: T-MW2ALAIIIM2N and EN-MWBGD0IN4P79 (the body lint), T-MW01MNX6XX1B (merge queue trial), T-MW3D1IG4VN7T (CI
reduction), T-MW1G3UHXXI25 (`ci_attempts` in BATCH), T-MW5LI08KRDUP (timing snapshot).

## Agent decisions

Agent decision (2026-11-11, yolo): the command reports what its own sweep cost the GitHub API pool, and no fleet-wide API usage log is minted. Why: the audit found no recorded rate-limit hit, the pool read 185 of 5,000 used, and the measured burn is Actions money. Alternatives: mint a log of every `gh` call Orbit's tools make (rejected: no evidence the pool is a constraint, and it touches every caller); leave API cost out of the command (rejected: a sweep that reads every pull request should say what it took from a shared pool).

Agent decision (2026-11-11, yolo): the command works in any repository `gh` can read, and no separate adopter-guidance task is minted. Why: Orbit installs no workflow in an adopter, so a measurement an adopter can run is the general form of the advice; the merge-queue numbers are in the report for a project to weigh. Alternatives: a docs/ADAPTER.md task recommending GitHub's merge queue (rejected: the comparison repository's time to merge did not fall under the queue, so the evidence does not support a blanket recommendation); an Orbit-only command reading `.orbit/land` (rejected: leaves adopters without the numbers).

Agent decision (2026-11-11, yolo): pull-request runs are every workflow's runs on `pull_request` events, with no `--workflow` filter. Why: the REST run list filters by event and not by workflow name, and the failing-job count already names the job. Alternatives: a `--workflow <name>` client-side filter (rejected: a flag whose absence changes the totals silently); only the `test` workflow as the audit did (rejected: names an Orbit workflow in a general command).

Agent decision (2026-11-11, yolo): runs are read in fixed `--window-days` windows (default 3), and a window over the 1,000-result cap is exit 1 naming the window, not a retry on a halved window. Why: the boundary the test names stays visible, and the message says which flag to lower. Alternatives: halve a capped window and go on (rejected: hides the cost and the cap from the reader); one window for the whole range (rejected: Orbit's own history held 1,042 runs in five days).

Agent decision (2026-11-11, yolo): failed heads count every check run that failed or timed out, shard suffix removed and `ci-ok` included. Why: dropping `ci-ok` names an Orbit job in a general command, and the gate's own count is a readable number. Alternatives: leave `ci-ok` out as the audit did (rejected: Orbit-specific); keep shard suffixes (rejected: the audit's numbers strip them, and the command must compare with them).
