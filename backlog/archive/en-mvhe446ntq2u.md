---
id: EN-MVHE446NTQ2U
title: "Turnaround reading: per unit, the seconds from ci-ok to unit-end, to agent-launched, to agent-start and to unit-start, from the run log, the program log and GitHub, against program 2026-10-20-2's baseline"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node chain/turnaround.mjs <run-id> [--json] [--baseline <file>] [--ci-ok-file <file>]` prints, for every unit of the run that logged `unit-end` with a pull request, the four turnaround phases in seconds: `ci-ok` completed to `unit-end`, `unit-end` to the successor's `agent-launched`, `agent-launched` to `agent-start`, `agent-start` to `unit-start`, with the sub-marks the logs already hold (`handover-ready`, `agent-usage`, the program log's `unit-accepted`, `handover-complete`, `backlog-refreshed`), the total, and the mean of each column; a unit with no successor prints its first phase and the seconds to the program log's `run-ended`. It reads the run log from the runs directory (`CHAIN_RUNS_DIR`, default `<main checkout>/.orbit/chain`), the program log from `CHAIN_PROGRAMS_DIR` (default `<main checkout>/.orbit/programs`) and the `ci-ok` completion time from GitHub, matched to the unit's own pull request: the pull request number from the unit's `unit-end` (or `pr-landed`), its final head from `gh pr view <pr> --json headRefOid,mergeCommit`, then the successful `pull_request` run on the unit's branch (`workspace.branch` from run.json's plan snapshot) whose `headSha` is that head (`gh run list --branch <branch> --json databaseId,headSha,conclusion,event,attempt`), and the `ci-ok` job's `completed_at` from the attempt that succeeded (`gh api repos/<owner>/<repo>/actions/runs/<id>/attempts/<n>/jobs`); a run on another head, a later run or a failed attempt is never taken, and a unit with no such run prints `unknown` and the reason. `--ci-ok-file` replaces the GitHub reads with a JSON map of unit to completion time for offline readings. tests/turnaround.test.mjs drives the command over a fixture run log and program log with no network two ways: with `--ci-ok-file`, asserting the phases, the sub-marks, the means and the no-successor row; and with a stub `gh` on PATH that answers `pr view`, `run list` and `api` from fixtures, asserting the selection takes the final head's successful attempt and rejects a later run on another head. A missing event prints `unknown` for that phase rather than a number. With `--baseline`, each column is printed beside the baseline file's mean and the difference."
    check:
      command: node --test tests/turnaround.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "tests/fixtures/turnaround-baseline-2026-10-20-2.json holds program 2026-10-20-2's five transitions and unit 6's last row exactly as this task's table gives them (the command reproduces them from run `2026-10-20-2-ci-levers-0-1` where its logs exist; the pull request says whether it did). chain/briefs/PROGRAM.md's stage-end report section names the command for the turnaround reading, docs/PROGRAM.md section 11 says what the reading is and where its inputs come from, docs/REVIEW.md's inventory has the new runtime file's row, and tests/fixtures/review-coverage.json maps it to tests/turnaround.test.mjs."
    check:
      command: test -f tests/fixtures/turnaround-baseline-2026-10-20-2.json && grep -q 'chain/turnaround.mjs' chain/briefs/PROGRAM.md && grep -q 'chain/turnaround.mjs' docs/PROGRAM.md && grep -q 'chain/turnaround.mjs' docs/REVIEW.md && grep -q '"chain/turnaround.mjs"' tests/fixtures/review-coverage.json && node --test tests/review-inventory.test.mjs tests/program-brief.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-1-turnaround-0-2, unit: 1, model: gpt-6.1-sol, pr: 499, cycle_minutes: 12, ci_attempts: 3, first_pass: false }
---

Minted by RS-MVHCE7UMTBQU as unit 1 of the unit-turnaround program (batches/2026-10-21-1/PROGRAM.md). The
measurement comes first: the program's other units change the loop, and the stage report reads each later unit's
cycle against this baseline.

Agent decision (2026-10-21, yolo): retain original timestamp precision in JSON but subtract whole-second marks and round transition means. Why: this reproduces the task's baseline, including fractional program-log events. Alternatives: subtract exact fractional seconds (rejected: changes the supplied baseline); round each timestamp (rejected: shifts sub-marks and the last row).

**Why.** Program 2026-10-20-2's six units spent 20 % of the stage between a pull request's `ci-ok` and the next
unit's `unit-start` (docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md). That note was computed
by hand from the run log, the program log and GitHub. The stage report needs the same reading per unit, by phase,
without a hand computation, and the next program needs it again.

**The baseline**, read on 2026-10-21 from run `2026-10-20-2-ci-levers-0-1`'s log, program 2026-10-20-2's log and
GitHub (the `ci-ok` job's `completed_at` of each pull request's successful run). Times UTC on 2026-10-20; the
phases in seconds: A `ci-ok` to `unit-end`, B `unit-end` to the successor's `agent-launched`, C `agent-launched` to
`agent-start`, D `agent-start` to `unit-start`.

| Transition | PR | `ci-ok` | `unit-end` | `agent-launched` | `agent-start` | `unit-start` | A | B | C | D | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 to 2 | #477 | 11:42:19 | 11:43:24 | 11:44:07 | 11:44:38 | 11:45:31 | 65 | 43 | 31 | 53 | 192 |
| 2 to 3 | #478 | 11:59:44 | 12:02:21 | 12:03:22 | 12:03:49 | 12:05:08 | 157 | 61 | 27 | 79 | 324 |
| 3 to 4 | #479 | 12:20:19 | 12:22:09 | 12:22:57 | 12:23:18 | 12:24:11 | 110 | 48 | 21 | 53 | 232 |
| 4 to 5 | #480 | 12:35:53 | 12:37:26 | 12:38:16 | 12:38:41 | 12:39:26 | 93 | 50 | 25 | 45 | 213 |
| 5 to 6 | #481 | 12:59:14 | 13:01:03 | 13:02:21 | 13:02:44 | 13:03:43 | 109 | 78 | 23 | 59 | 269 |
| 6, last | #482 | 13:25:49 | 13:27:45 | `run-ended` 13:28:42 | | | 116 | 57 to `run-ended` | | | |
| Mean of five | | | | | | | 107 | 56 | 25 | 58 | 246 |

Phase B's sub-marks, in the same order of transitions: `unit-end` to `handover-ready` 10, 30, 16, 16, 44;
`handover-ready` to `agent-usage` 7, 12, 12, 12, 10; `agent-usage` to the program log's `unit-accepted` 11, 7, 8,
9, 11; `unit-accepted` to `agent-launched` 15, 12, 12, 13, 13. Phase D's: `agent-start` to `handover-complete`
(the ack) 2, 4, 5, 5, 8; `handover-complete` to `backlog-refreshed` 50, 75, 48, 40, 51; `backlog-refreshed` to
`unit-start` 1, 0, 0, 0, 0. Unit 6's run is its final head's (39429333411); its first run (39427993749) was red.

**What the phases contain**, from the Codex agents' logs and the chain code, so the reading is read right:

- A is the agent's poll latency (one-shot `gh run view` or `gh pr view` polls a minute apart, chain/briefs/AGENT.md
  section 3 step 6) plus its close-out turns after green: the final-head evidence `gh pr edit`, `gh pr view`,
  `gh run list` for `ci_attempts`, `orbit chain usage`, then `unit-end`. Each is a model turn.
- B is the agent's handover turns (the body, `orbit chain run handover`, `handover-ready`), its exit and the Codex
  monitor's `agent-usage` (chain/codex-agent.mjs, after the process closes), the supervisor's `next --wait` noticing
  the pid gone (a 5 s poll, chain/run.mjs `WAIT_POLL_MS`), the supervisor's turn to run `orbit chain program
  boundary $RUN --unit n` (the program log's `unit-accepted`, three GitHub reads), and its turn to run `orbit chain
  launch` (preflight, the fetch and fast-forward of the main checkout, the Codex start and its thread id).
- C is the agent's boot to its first event: Codex starting, the handover's five files read, the ack.
- D is the start-of-unit sequence of AGENT.md section 2: the gate (`run boundary`, `base-verdict` with its fetch,
  the open pull request check), `git worktree add`, `npm ci`, the backlog refresh (`list --json`, `show`, `ready`
  per scope task), the task file read, then `backlog-refreshed` and `unit-start`. Mostly model turns and `npm ci`.

**What to build.** A reader, not a measurement run: chain/turnaround.mjs, run as `node chain/turnaround.mjs
<run-id>` from a checkout (the stage-end boundary session runs it from its worktree after merging the base, so this
unit's change reads within the stage it lands in). Its GitHub reads are replaceable by `--ci-ok-file` so the test
and an offline reading need no network. Output: a Markdown table like the one above (the default) or `--json` (one
object per unit with every mark's timestamp, each phase and sub-mark in seconds or `unknown`, and the means). The
baseline file is committed as a fixture and the stage report prints each unit against it with `--baseline`.

**Where it reads in the stage.** The runtime (`orbit chain program report`, `program status`) is the installed
copy's and changes only at the operator's next `orbit update`, so the reading is a script the stage-end session runs
by path from its worktree, named in the program file; the PROGRAM.md brief line reaches the next program's boundary
sessions (the boundary worktree is cut once, at the program's first boundary, chain/program-runtime.mjs
`programWorkspace`, and the brief is read from it at launch).

## Tests that prove it

- tests/turnaround.test.mjs: the command as a child process over a fixture runs directory and programs directory
  (a run.json with a plan snapshot, a log.jsonl with the events above for three units, a program log with
  `unit-accepted` and `run-ended`) and a `--ci-ok-file`, asserting the table rows, the `--json` phases and
  sub-marks, the means, the last unit's `run-ended` row, `unknown` for a missing mark, and the `--baseline`
  differences against the committed fixture. Build the fixture under a temporary directory; never the operator's
  real runs directory (`withoutOrbitEnv` from tests/helpers/ops-fixture.mjs for the environment).
- The baseline fixture's values are the table above; the pull request says whether the command reproduced them
  from the live run `2026-10-20-2-ci-levers-0-1` (its logs live in the run root's `.orbit/chain` and
  `.orbit/programs`, where they exist).
