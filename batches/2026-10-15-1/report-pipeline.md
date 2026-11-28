# Program 2026-10-15-1, stage `pipeline`: end-stage report

Plan `batches/p5-pipeline/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 4 units, one run (`2026-10-15-1-pipeline-0-1`).
Stage started 2026-10-15T08:51:38Z, its run ended `plan-complete` at 12:49:55Z (about 4.0 hours). All 4 units
accepted; none skipped, superseded or unfinished.

## Units

| Unit | Task | PR | Merge | CI (ci-ok run) | CI attempts |
|---|---|---|---|---|---|
| 1 member-boundary-gate-race | BF-MV6A8E55ZZS4 | #366 | 62fe3fe | actions run 38712313980 | 1 |
| 2 own-open-pr-claim | BF-MV5ILF35PXD3 | #367 | a1fa2bb | actions run 38718785098 | 1 |
| 3 handover-at-queue | NF-MV6MG0V3W85G | #368 | a8ac0dc | actions run 38729097396 | 1 |
| 4 time-cap-recovery | BF-MV552KQA5NE6 | #370 | 4b06e1a | actions run 38735774424 | 1 |

Each pull request was read with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: MERGED, every check
SUCCESS (`backlog` SKIPPED by its path filter). Every `unit-accepted` carries `ci: success`. Actuals for the four
closed tasks were filled by `backlog_cli done --run 2026-10-15-1-pipeline-0-1 --unit <n>` and land with this report.

## Tasks

- Closed: BF-MV6A8E55ZZS4, BF-MV5ILF35PXD3, NF-MV6MG0V3W85G, BF-MV552KQA5NE6. BF-MV552KQA5NE6 met its criteria
  in full (one prepared Codex CI handover recovered at the time cap); the unit's agent recorded that the retained
  MERGED waits make the superseded outcome false, so the plan's alternative acceptance was not used.
- Routed: none. Transferred: none.
- Found and minted: T-MV9BHCOQA6VR (unit 1, program slot 5, landed in #366): the Program status change-probe timing
  assertion (tests/ops-program-watch.test.mjs:654) failed once under the full concurrent suite. Intake, not
  admitted. No found-held.
- Outside the program during the stage: #369 (seven CI and validation tasks minted from a brainstorm) landed on
  `main`; operator mints, never admitted mid-program, read at program end as Intake.

## Cost and time against appetite

- Appetite share: USD 32 (4 of 15 units).
- Settled for the stage: USD 1.43, the run's Claude supervisor; the four Codex agent sessions are token-only
  (USD 0). Boundary leases 2 and 3 of this stage settled USD 0.35 and 0.43; this boundary (lease 4) is unsettled at
  writing. Variance: about USD 29 under the share.
- Time: about 4.0 hours for 4 units, against the appetite's 55 to 65 minutes a unit (3.7 to 4.3 hours): on plan.

## Metrics (section 11)

- Cost per accepted unit: USD 0.36 (supervisor USD only).
- Cycle time per unit: 2,478 s, 2,314 s, 5,294 s, 2,550 s; median about 2,514 s (42 min). Unit 3 (pipelining, 5
  points, 17 files) was the longest.
- First pass: 4 of 4 units green on the first CI attempt.
- Rework: 0 retries, 0 skipped, 0 health episodes.
- Conflicts: 0. Surface mismatch: 0 (surface check for `2026-10-15-1-pipeline-0-1` read #366, #367, #368, #370;
  every file lies in chain/**, ops/**, plugin/lib/autonomy.mjs, docs/**, tests/**, backlog/** or
  batches/p5-pipeline/**).
- Escalations: none this stage. Plan churn: 0. Cache rate 0.984. Usage coverage: 1 of 1 run, 4 of 4 launches.
- Clean: yes (the run ended `plan-complete`, `throttled` 0, no admission hold, the surface check is empty).

## Decisions and rejected alternatives

- After unit 1 (lease 3): no freeze; a run `decision` named the known suite flakes (T-MV9BHCOQA6VR,
  T-MV72Z1BV9W7Q, T-MV73DGN4B35J) so a later unit would not stop on test-failure for them. None of units 2 to 4
  needed it (each passed CI first time).
- The program file's open risk on NF-MV6MG0V3W85G AC5 (does a held successor stop landing on `wait` alone?) is
  answered in #368, so no product question was routed: chain/briefs/AGENT.md now has the agent re-run
  `orbit chain run boundary $RUN --unit n` before pushing and again before requesting merge, and on
  `successor-held` save its work in a same-unit handover and exit; the supervisor recovers the earlier pull
  request first.
- Stage-end is again recorded through the operator, not the boundary: the yolo rule-bypass guard still refuses the
  state-dir write (BF-MV99IN272TUE is open and routed ops). The boundary landed this report in the worktree and held
  the program. Alternatives rejected as at stage `survive`: writing the file another way (works around a guard);
  logging `stage-end` with a path outside the state dir (`program report` refuses it at program end).

## Open risks and questions

- The installed copy was updated mid-stage, to a1fa2bb (unit 2's merge), although the program file asked for no
  update while this stage was in flight. Units 3 and 4 still ended clean. The installed copy now lacks #368
  (pipelining) and #370 (time-cap recovery); stage `accept-widen` runs under whatever the installed copy holds
  when it starts.
- With pipelining installed, a unit that logs `unit-end` with `merge_sha: null` and `queued_files` stays pending
  until a boundary logs `unit-accepted` (decision row 9), so each queued unit costs a boundary session until
  NF-MV7I001HTHP9 (stage `accept-widen` unit 1) lands code-side acceptance. The `accept-widen` plan has no
  `scope.paths`, so its units fall back to the lane surfaces, overlap, and keep the MERGED wait: pipelining does not
  change how that stage runs.
- T-MV9BHCOQA6VR, T-MV72Z1BV9W7Q and T-MV73DGN4B35J remain open flakes that can cost a later unit a CI rerun.

## Dependencies changed

The one planned edge, NF-MV6MG0V3W85G → NF-MV7I001HTHP9, is satisfied: pipelining is DONE. The six `accept-widen`
tasks (NF-MV7I001HTHP9, BF-MV5XYJI7UHQK, EN-MV5XYOVRE0ZZ, EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM, BF-MV5XYPV4LOSM) exit 0
from `backlog_cli ready` on 4b06e1a.

## Next

1. The operator copies this file to `<main>/.orbit/programs/2026-10-15-1/report-pipeline.md`, runs
   `orbit chain program log 2026-10-15-1 stage-end --json '{"stage":"pipeline","units_done":4,"cost_usd":1.428832,"clean":true,"report":"report-pipeline.md"}'`
   and releases the boundary's hold with
   `orbit chain program wake 2026-10-15-1 --release 27bf7780-1908-4aeb-bab6-026afda6abeb`.
2. Recommended, not required: `orbit update` before that wake, so stage `accept-widen` runs under the pipelining
   and time-cap recovery this stage landed.
3. Stage `accept-widen` (`batches/p5-accept-widen/PLAN.md`, 6 units, Codex `gpt-6.1-sol`) as planned. Headroom at
   this boundary: Claude 5h 16% (resets 2026-10-15T13:30:00Z), Claude 7d 7% (resets 2026-10-19T18:00:00Z), Codex 7d
   2% (resets 2026-10-22T06:13:31Z). No exception plan.
