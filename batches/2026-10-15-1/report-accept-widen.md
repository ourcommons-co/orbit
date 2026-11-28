# Program 2026-10-15-1, stage `accept-widen`: end-stage report

Plan `batches/p5-accept-widen/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 6 units, one run
(`2026-10-15-1-accept-widen-0-1`). Stage started 2026-10-15T22:02:46Z, its run ended `plan-complete` at
2026-10-16T02:02:03Z (about 4.0 hours). All 6 units accepted; none skipped, superseded or unfinished. This is the
program's last stage.

## Units

| Unit | Task | PR | Merge | CI (ci-ok run) | CI attempts |
|---|---|---|---|---|---|
| 1 code-side acceptance | NF-MV7I001HTHP9 | #376 | 41abf12 | actions run 38818395616 | 1 |
| 2 program check on unlanded plans | BF-MV5XYJI7UHQK | #377 | 1631957 | actions run 38822928728 | 1 |
| 3 shared-surface class | EN-MV5XYOVRE0ZZ | #378 | aafa23b | actions run 38827711022 | 1 |
| 4 intervention event | EN-MV6CIQAEFI1F | #379 | f2d9d95 | actions run 38830761378 | 1 |
| 5 forecast overhead and first-pass label | EN-MV6CIQEYYNCM | #381 | adbd071 | actions run 38834325038 | 1 |
| 6 worktree-guard successor | BF-MV5XYPV4LOSM (routed, not closed) | #382 | 933948e | actions run 38837003111 | 1 |

Each pull request was read with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: MERGED, every check
SUCCESS (`backlog` SKIPPED by its path filter). Every `unit-accepted` carries `ci: success`. Actuals for the five
closed tasks were filled by `backlog_cli done --run 2026-10-15-1-accept-widen-0-1 --unit <n>` and land with this
report.

## Tasks

- Closed: NF-MV7I001HTHP9, BF-MV5XYJI7UHQK, EN-MV5XYOVRE0ZZ, EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM.
- Routed: BF-MV5XYPV4LOSM, class ops (access), by unit 6's agent in #382. AC1 asks which refusing case of
  `standing()` locked the continued session out, with the incident's lock reason, hook `session_id` and old pid,
  and a regression test that fails on the parent commit. The agent's real-git fixtures show the same-id
  continuation already holds on the parent code; only a changed id with the old process alive is refused, which
  no successor rule can safely prove. The boundary verified the evidence claim: this machine holds no records of
  the adopting project's 2026-10-12/13 program (checked at the `survive` boundary). #382 lands the investigation,
  the `Cause:` paragraph and two characterisation tests, and changes no runtime code. AC3 (an operator claim,
  `orbit wt claim`, instead of a manual `git worktree unlock`) does not depend on the incident evidence; it is
  the likely remedy once the operator either supplies the evidence or revises AC1 to accept the fixture evidence.
- Transferred: none.
- Found: unit 1 fixed a test-helper false positive (an `accept` in the checkout path read as an fzf action) in its
  own PR; unit 3 and unit 6 reported recurrences of the open flake tasks T-MV9BHCOQA6VR and T-MV46V1SL0M3S. Nothing
  minted, nothing found-held.

## Cost and time against appetite

- Appetite share: USD 48 (6 of 15 units).
- Settled for the stage: USD 1.43, the run's Claude supervisor; the six Codex agent sessions are token-only
  (USD 0). Boundary leases 5 to 7 of this stage settled USD 1.68, 0.19 and 1.69; this boundary (lease 8) is
  unsettled at writing. Variance: about USD 43 under the share.
- Time: about 4.0 hours for 6 units, against the appetite's 55 to 65 minutes a unit (5.5 to 6.5 hours): 1.5 to 2.5
  hours under.

## Metrics (section 11)

- Cost per accepted unit: USD 0.24 (supervisor USD only).
- Cycle time per unit: 2,685 s, 2,419 s, 2,786 s, 1,956 s, 2,101 s, 1,809 s; median about 2,260 s (38 min).
- First pass: 6 of 6 units green on the first CI attempt.
- Rework: 0 retries, 0 skipped, 0 health episodes.
- Conflicts: 0. Surface mismatch: 0 (surface check for `2026-10-15-1-accept-widen-0-1` read #376 to #379, #381,
  #382; every file lies in chain/**, ops/**, plugin/**, bin/orbit, docs/**, tests/**, backlog/** or
  batches/p5-accept-widen/**).
- Escalations: ops 1 (BF-MV5XYPV4LOSM, open). Plan churn: 0. Cache rate 0.985. Usage coverage: 1 of 1 run, 6 of
  6 launches.
- Clean: yes (the run ended `plan-complete`, `throttled` 0, no admission hold, the surface check is empty).

## Decisions and rejected alternatives

- After unit 1 (lease 6): accepted the found item as resolved in #376 (test-only, inside the surfaces) rather than
  minting a task for work already landed.
- After unit 3 (lease 7): a run `decision` named the four open flake tasks (T-MV9BHCOQA6VR, T-MV46V1SL0M3S,
  T-MV72Z1BV9W7Q, T-MV73DGN4B35J); unit 6 relied on it when the probe-timing flake recurred and CI passed first
  time.
- Accepted unit 6's ops route as made, rather than re-planning a retry (no agent can reach the incident evidence)
  or closing the task on fixture evidence (AC1 requires the historical cause and a parent-failing test, and a
  program never changes a criterion).
- Stage-end is again recorded through the operator: the yolo rule-bypass guard still refuses the boundary's write
  into the state dir (BF-MV99IN272TUE open, routed ops). The boundary landed this report here and held the
  program. Alternatives rejected as before: writing the file another way (works around a guard); logging
  `stage-end` with a path outside the state dir (`program report` refuses it).

## Open risks and questions

- BF-MV99IN272TUE: until it lands, every program's stage-end under yolo needs the operator; three times in this
  program.
- BF-MV5XYPV4LOSM and RS-MV5XYQXD91FS both wait on the adopting project's incident records from 2026-10-12/13,
  which are not on this machine.
- The four open flake tasks above cost units local suite noise in every stage; the program file deferred them to
  the next program.
- Code-side acceptance (#376), the shared-surface class (#378), the intervention event (#379) and the forecast's
  observed overhead (#381) landed after the operator's last `orbit update` (3db62f9); they reach the next program
  only after another `orbit update`.

## Dependencies changed

None in the plans. No task of this program is left open except the two ops routes above.

## Next

1. The operator copies this file to `<main>/.orbit/programs/2026-10-15-1/report-accept-widen.md`, runs
   `orbit chain program log 2026-10-15-1 stage-end --json '{"stage":"accept-widen","units_done":6,"cost_usd":1.431497,"clean":true,"report":"report-accept-widen.md"}'`
   and releases the boundary's hold with
   `orbit chain program wake 2026-10-15-1 --release 98d55b91-741a-4af5-8aad-837c05773cc2`.
2. `program next` then answers `end` (`program-complete`); the next boundary runs `orbit chain program report
   2026-10-15-1`, lands REPORT.md with the Intake section, and settles.
3. Headroom at this boundary: Claude 5h 13% (resets 2026-10-16T04:30:00Z), Claude 7d 18% (resets
   2026-10-19T18:00:00Z), Codex 7d 6% (resets 2026-10-22T06:13:31Z).

## Intake

### critical

- none

### minted-not-admitted

- BF-MV99IN272TUE — A yolo program boundary cannot write the stage-end report into the program state dir: the rule-bypass guard refuses writes in the main checkout
- EN-MV91WATQ5OAR — PROGRAMS pane and program status show a program's logged holds: reason, scope, stage, task and the wake --release command
- EN-MV934L4P5YYA — Program status view: word-wrapped layout at the preview width, spacing between stages, lanes and units, and each unit's dependency edges
- EN-MV934L92FOGL — Program status view refreshes only when the program or its runs changed, not every three seconds
- T-MV9BHCOQA6VR — Investigate Program status change-probe CLI timing failure under concurrent suite load

### found-held

- none

### operator-minted

- BF-MV9K2JO7RYGX — memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path
- BF-MV9K6KI91DJR — MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send
- CH-MV9F0FMK9U1X — A main run skips the matrix when the merge commit's tree equals the pull request head's tree, and base-verdict reads that run as tree-equal, not as a matrix run
- CH-MV9F0FMRN54S — macOS runs on main pushes and merge groups only; the Ubuntu shards are the pull request's ci-ok, with zsh installed so the static-safety zsh check still runs there
- CH-MV9F0FMXJBYP — The Ubuntu jobs run on a self-hosted ephemeral Linux runner chosen by the CI\_RUNNER repository variable, with the provisioning doc and a check script for the box
- CH-MV9LQ8JDTX5F — The Ops shell layer's other vared prompts ask through \_ops\_vared
- DO-MV9GSKK9M00L — Document the measured CI workflow for an adopting project, including platform coverage and conditional remote capacity
- EN-MV91Y77KWK0A — PROGRAMS list shows each program's state, so a stopped, complete or dead program is told apart from a live one
- EN-MV9AVSEKQUN6 — Base verdict treats a tip as green when it differs from a green merged pull request head only under backlog/, so a backlog-only merge no longer costs the next unit a full main CI wait
- EN-MV9FDO59O055 — One full test suite at a time per machine: orbit load run holds the heavy slot with program units first, the briefs run the suite through it, and load check warns when git maintenance is left on
- EN-MV9GSKJYWB8L — The unit's local loop runs the affected tests and the pull request's ci-ok run is the suite-green evidence: the briefs stop running the full suite on the agent's machine
- NF-MV9GSKK3617S — CI records each closed task's criterion checks as a revision-bound, non-gating run artefact: the acceptance-evidence audit runs on every pull request
- RS-MVA7HZQGJ4PK — Measure validation after local suite coordination and CI deduplication, then decide whether extra remote capacity is needed
- T-MV910BJ6GA3F — Run orbit update once stage survive of program 2026-10-15-1 lands, then release the program hold that waits for it
- T-MV96CYLRJKBE — PROGRAMS header and menu row count a program's logged holds among waiting reasons

### claimed-blocking-but-rejected

- none
