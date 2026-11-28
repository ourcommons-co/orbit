# Program 2026-10-21-3, stage `runtime-fixes`: end-stage report

Stage outcome asked for: four units land in order on Codex `gpt-6.1-sol`:
- the planning launch skips a spent program id
- the program REPORT.md keeps absolute paths out
- a fired waiter whose wake throws leaves a waiter and a logged reason
- chain start, program start and program ready share one yolo grant rule

Result: **four of four units accepted, in plan order**, in one run, `2026-10-21-3-runtime-fixes-0-1`. It started
at about 23:04Z and ended `plan-complete` at 00:34:16Z on 2026-10-22. There were five CI publications for four
pull requests, with one fix round (#575) and no flake. There was no health episode, hold, freeze, re-plan, route,
skip or mid-stage boundary. The stage ends `clean: true`. All four tasks are closed, with actuals filled at this
stage end. **This is the program's last stage.**

## Units

| Unit | Id | Task | PR | Merge | Final ci-ok run, head | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | spent-program-id | BF-MVHW7IBMSAM0 | #571 | 456a05c | 39691653400, 1c6241f, success | 1 | 12 min 17 s | accepted, task closed |
| 2 | report-relative-paths | BF-MV6XK85RAA29 | #573 | f4f2a8b | 39693794667, ec5ec64, success | 1 | 19 min 7 s | accepted, task closed |
| 3 | waiter-wake-throws | BF-MVGHVB6CKJTP | #574 | da4495d | 39696559052, 62e9abb, success | 1 | 24 min 43 s | accepted, task closed |
| 4 | one-yolo-grant-rule | T-MV8MN3WS0FPS | #575 | c6dc06a | 39699633473, 6ed1587, success | 2 | 26 min 52 s | accepted, task closed |

Skipped, superseded or unfinished units: none. Each `unit-accepted` carries `ci: success`, the merge SHA above and
`ci_attempts` equal to the Publications column. Each `surface-check` has `outside: []`, and each pull request body
carries the final-ci marker. There were four agent launches for four units, all Codex `gpt-6.1-sol`, with no
recovery launch. One supervisor (Claude).

Non-unit pull requests merged during the stage, both from this program's boundary:
- #570, the legibility stage end. It needed one flaky rerun of T-MVI5X8OOE3AN's macOS test.
- #572, that flake's evidence added to T-MVI5X8OOE3AN.

## CI publications

| PR | Publications | Causes (from the body's CI attempts list) |
|---|---|---|
| #571, #573, #574 | 1 each | first (green) |
| #575 | 2 | first 39698619913 (red: the extraction renamed the standalone `yolo-limits` refusal identifier, which the playbook's source inventory spec reads; that spec test was not in the local affected list for chain/start.mjs); fix round 39699633473 (green), which kept the literal identifier and added the spec to tests/fixtures/review-coverage-extra/yolo-grant.json |

That is 5 publications over 4 PRs, 1.25, with no flake. **Standing decision 1 was not invoked.** The fix round
has the same cause as routing's two (#554, #556): a test that inventories the whole source was not in the affected
list. The unit added the row for this case itself.

## Cost and time against the appetite share

The Codex units are token-metered (`token_only`), so they draw no program dollars. Their usage, from each
session's `agent-usage`:

| Unit | Input | Cache read | Output |
|---|---|---|---|
| 1 | 116,316 | 4,557,696 | 18,605 |
| 2 | 132,309 | 8,034,688 | 36,768 |
| 3 | 209,548 | 13,190,144 | 42,884 |
| 4 | 155,690 | 12,171,520 | 41,402 |
| **Stage** | **613,863** | **37,954,048** | **139,659** |

| Item | USD |
|---|---|
| Supervisor (Claude) | 0.78 |
| Unit-end boundaries during the stage | none |
| **Stage, known dollars** | **0.78**, plus the Codex tokens above |
| This stage-end and program-end boundary | unknown when written; capped at 8 |
| Appetite share (400 × 4 / 24) | 66.67 |
| Variance, known dollars | −65.89, or at most −57.89 with this session at its cap |

The legibility stage-end session (USD 4.11), which also started this stage, is counted in that stage. Wall clock
from `stage-start` (23:04:07Z) to the run's end was 1 h 30 min.

## Section 11 metrics

From `metrics.stages["runtime-fixes"]`, read with the dev copy's code at c6dc06a.

| Metric | Value |
|---|---|
| accepted_units | 4 |
| cost_per_accepted_unit | USD 0.19 (supervisor only: Codex units count 0 known dollars) |
| window | 23:04:07Z to 00:35:07Z, 1.52 h |
| **accepted_units_per_hour** | **2.638** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 1, ended 0, and the only boundary in the window is this live session |
| first_pass_share | 1 (episodes); actuals first-pass 3 of 4 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations, plan_churn | none, 0 |
| cache_rate | 0.984 |
| usage_coverage | runs 1/1, launches 4/4 |

2.64 accepted units per hour matches the comparison set's top (2026-10-20-2, 2.626, Codex) and affected-loop-2
(2.61).

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-3-runtime-fixes-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at c6dc06a.

| Transition | PR | A | A baseline | B | B baseline | C | C baseline | D | D baseline | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #571 | 73 | 107 | 35 | 56 | 16 | 25 | 42 | 58 | 166 | 246 |
| 2 to 3 | #573 | 97 | 107 | 39 | 56 | 19 | 25 | 38 | 58 | 193 | 246 |
| 3 to 4 | #574 | 67 | 107 | 48 | 56 | 24 | 25 | 36 | 58 | 175 | 246 |
| 4, last | #575 | 33 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 3 transitions | | 79 | 107 | 41 | 56 | 20 | 25 | 39 | 58 | 178 | 246 |

The handover sub-phases (means of 3) were: end_to_handover 1 (baseline 23), handover_to_usage 12 (11),
usage_to_accepted 22 (9), accepted_to_launch 6 (13), start_to_ack 1 (5), ack_to_backlog 37 (53), backlog_to_unit 0
(0) and end_to_run_ended 29 (57, last row only).

Reading: every transition is under the baseline (mean −68 s), and every phase is at or under it except
usage_to_accepted (+13 s). With no found work, no successor waited at a pending-boundary gate, which is why D
(39 s) is the lowest of the program's stages. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-21-3-runtime-fixes-0-1 --unit <n>`. Each carries `harness: codex`, `pr`, `ci_attempts`, `first_pass` and
  `outcome: accepted`:
  - BF-MVHW7IBMSAM0 (1), BF-MV6XK85RAA29 (2), BF-MVGHVB6CKJTP (3), T-MV8MN3WS0FPS (4; `ci_attempts` 2,
    `first_pass: false`).
- **Routed, transferred, superseded, minted, found:** none.

## Decisions, alternatives and rulings

- None needed for the units. No unit-end carried found, routed or minted work.
- **Flaky rerun on #570** (the legibility stage end, during this stage):
  - **Decision:** rerun the failed macOS job once.
  - **Why:** the single failure matched T-MVI5X8OOE3AN's signature on a diff that touched nothing near it.
  - **Alternatives rejected:** a fix round (there was nothing in the diff to fix), and leaving the PR red (the
    stage report must land).
  - **Follow-up:** the evidence landed in #572.

## Risks and questions

- These changes reach programs only after the next `orbit update` (the installed copy is behind origin/main):
  - the spent-id skip and the relative REPORT.md paths (#571, #573)
  - the waiter's logged wake failure (#574)
  - the shared yolo grant rule (#575)
  This program's own REPORT.md is written by the installed copy's `program report`, so BF-MV6XK85RAA29's fix does
  not apply to it. The report is checked by hand for absolute paths before it lands.
- **Whole-source inventory tests outside the affected list** caused this program's fix rounds in #554, #556 and
  #575. T-MVIH59CAZTX8 (intake) addresses static-safety. The other inventory tests are named in the program report
  as the same class.
- No question for the operator from this stage.

## Dependencies, surfaces, reasons

- All four units stayed inside the lane's predicted surfaces. No sibling lane, nothing to freeze or notify.
- No stage follows.

## Next

`program next` ends the program: all five stages are ended. The program report and settlement follow at this
boundary.

## Intake

### critical

- none

### minted-not-admitted

- T-MVI5X8OOE3AN — ops-load 'final caller retains ownership when release cannot read the process table' times out waiting for the surviving descendant on macOS
- T-MVI8KFKHNEDC — worktree-claim claims a worktree its Bash call created even when the call fails
- T-MVIAADD8LA9H — boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found
- T-MVIBO5MM77QI — stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean
- T-MVIBO5UDCNG2 — base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree
- T-MVICZO3ZWZCK — actualsOf clears first\_pass for the unit a test-failure health line was about, not only its restart unit
- T-MVIH59CAZTX8 — orbit test affected selects tests/static-safety.test.mjs for an added runtime file
- T-MVIHGGWJV3OV — orbit test affected misses launcher execution tests for chain/launch.mjs

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- none
