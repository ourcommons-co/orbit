# Program 2026-10-23-1, stage `ops-features`: end-stage report

Stage outcome asked for: seven units land on Opus 5.5 once Claude's weekly window allows admission. The brand
follows docs/STYLE.md, and the ended-program view shows the routed list first.

Result: **six of seven units accepted and six tasks closed; unit 2 skipped** because its task, NF-MV3IAFK5FX90,
was already DONE before the program began. The run was `2026-10-23-1-ops-features-0-1` on `claude-opus-5-5[1m]`,
admitted with Claude 5h at 2 % and 7d at 76 %. It ran from 10:49Z to 14:26:42Z and ended `plan-complete`.

Unit 7 (#684) landed the ended-program view: its completion view replaces the live fields, and "Routed to you" heads
it, taking its open items from the status's `surfaced` list. The brand units' parts that remained were unit 3 (#680,
the Agent Deck icon) and NF-MV3IAFK5FX90, whose wordmark landed in ac8abca before the program.

Every surface check is empty, the run ended `plan-complete`, and nothing held or throttled, so the stage is
`clean: true`. It is the program's first stage with dollar-metered units.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Agent USD | Disposition |
|---|---|---|---|---|---|---|---|
| 1 | EN-MV3IAG6AWQ82 | #679 | 21586e2 | 40089406036, a8dc017, success | 1 | 8.74 | accepted, task closed |
| 2 | NF-MV3IAFK5FX90 | none | none | none | none | 0.88 | skipped: task DONE before init, dropped at start |
| 3 | EN-MV3IAFOHJG2B | #680 | aeb8a17 | 40091913755, 5c33d70, success | 1 | 5.07 | accepted, task closed |
| 4 | NF-MV8S57RUSFLF | #681 | c0176b4 | 40094484811, 93b4f9b, success | 1 | 6.66 | accepted, task closed |
| 5 | NF-MV64MQQ8N2H1 | #682 | 098db55 | 40096947800, 23d81fe, success | 1 | 5.57 | accepted, task closed |
| 6 | NF-MVFZLFHGDP7F | #683 | 00e25ce | 40099674072, 44224ef, success | 2 | 7.61 | accepted, task closed |
| 7 | T-MVIS4RQR05C7 | #684 | 6c1624e | 40101586245, 378e9a5, success | 1 | 5.80 | accepted, task closed |

Agent USD is per unit. `unit-end.cost_usd` is cumulative within a session, and units 2-3 and 4-7 each shared one
session: three launches ran seven units. #683's fix round was a test that asserted the speech lock's release on the
speaker's own log line (tests/tab-speech.test.mjs:195).

**Unit 2.** `chain start` listed NF-MV3IAFK5FX90 under DROP: it has been DONE since ac8abca (2026-10-23T00:38Z). The
agent still logged `unit-start` with `tasks: []` and `unit-end` with `pr: null`, which left an executed but
unaccepted unit that `next` waited on. The lease-23 boundary logged `unit-skipped` (reason `task-closed`). The task
was planned because `backlog_cli.mjs ready` reports DONE tasks ready (T-MVMA2B445FR0). The missing brief path is
minted here as T-MVMHTTQI4RG8.

## CI publications and the rolling window

- **This stage:** 7 publications over 6 PRs, **1.17**.
- **Rolling window, the last ten accepted units** (#673-#676, #679-#684): 12 publications, **1.20**.
- **Program so far** (73 accepted units): 84 publications, 1.15.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Opus 5.5, three sessions) | 40.32 (8.74; 5.95 for units 2-3; 25.63 for units 4-7) |
| Supervisor (in `run-ended.cost_usd` 42.28) | 1.96 |
| Boundary during the stage (lease 23, unit 2's skip) | 4.12 |
| **Stage, known** | **46.40** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 7 / 83) | 101.20 |
| Variance, known | **−54.80 (−54 %)** |

The plan's forecast for Opus units was USD 2 to 7 each, USD 14 to 49 for seven. The six accepted units averaged
USD 6.58 of agent time, inside the range. The program's forecast now reads USD 7.04 per accepted unit (interval 5.57
to 7.61, 6 samples), USD 70.45 for the 10 open units, with no breach. The design-map stage-end session (USD 1.51),
which started this stage, is counted there. The program has settled USD 111.01 of 1200. Wall clock from
`stage-start` (10:48:56Z) to `run-ended` (14:26:42Z) was 3 h 38 min.

## Section 11 metrics

| Metric | Value |
|---|---|
| accepted_units | 6 (skipped 1) |
| cost_per_accepted_unit | USD 7.05 |
| window | 10:48:56Z to 14:28:44Z, 3.66 h |
| **accepted_units_per_hour** | **1.638** |
| **boundary_usd_per_accepted_unit** | **null** (launched 2, ended 1, this session live); the ended one gives USD 0.69 |
| first_pass_share, retries, surface_mismatches, conflicts | 1, 0, 0, 0 |
| escalations | none |
| plan_churn | 0 |
| cache_rate | 0.992 |
| usage_coverage | runs 1/1, launches 3/3 |

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-ops-features-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 6c1624e. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #679 | 78 | 38 | 27 | 366 | 509 |
| 3 to 4 | #680 | 57 | 57 | 24 | 31 | 169 |
| 4 to 5 | #681 | 86 | | | | 131 |
| 5 to 6 | #682 | 37 | | | | 68 |
| 6 to 7 | #683 | 57 | | | | 91 |
| Mean of 5 transitions | | 63 | 48 | 26 | 199 | 194 |

Reading:
- 1 to 2's D (366 s) is unit 2's empty start: the drop review, then the refresh, ended at once.
- From unit 4 on, the agent continued in its own session, so there is no launch (B, C and D unknown), and its
  totals of 68 to 131 s are the shortest of the program. Claude agents continue between units, and Codex hands
  over every unit.
- The zsh `status` assignment (T-MVLWPCI3M22F) cost at most the two launch starts, units 1 and 3, if it fired at all.

Each phase is an observation, not a measured effect.

## Tasks

- **Closed**, re-closed at this stage end with `backlog_cli.mjs done <id> --run 2026-10-23-1-ops-features-0-1 --unit
  <n>`: EN-MV3IAG6AWQ82 (1), EN-MV3IAFOHJG2B (3), NF-MV8S57RUSFLF (4), NF-MV64MQQ8N2H1 (5), NF-MVFZLFHGDP7F (6),
  T-MVIS4RQR05C7 (7).
- **Skipped:** unit 2 (NF-MV3IAFK5FX90, already DONE). **Routed, transferred, superseded:** none.

## Found work and mints

The three deferred unit-ends were reviewed at this stage end and are `boundary-considered`:

| Source | Ruling |
|---|---|
| Unit 1: the stranded-tasks fixture also inherits ORBIT_BASE and other ORBIT_* variables | **Widened BF-MVKGNJKJHR6O** (no duplicate): its body now asks to isolate every inherited ORBIT_* variable. Six units in five stages have worked around it |
| Unit 3: no brief or runtime path for a unit whose every task drops | **Minted T-MVMHTTQI4RG8** (slot 17) |
| Unit 7: a live boundary shows as gone | **Minted T-MVMHTTHM2JNQ** (slot 16). Reproduced live: lease 24's process started 2.4 s after its `since`, and `status` read `boundary_alive: false` while the session ran (chain/run.mjs:729's 2 s bound) |

Seventeen of 50 slots are used, and no discovery is unreconciled.

## Decisions

- Agent decision (2026-10-25, yolo): widen BF-MVKGNJKJHR6O for ORBIT_BASE rather than mint a sibling. Why: it is the same fixture and the same isolation fix. Alternatives: mint a separate task (rejected: two tasks for one environment scrub); leave it in the report (rejected: the fixer would scrub ORBIT_MAIN alone).
- Agent decision (2026-10-25, yolo): record ops-features as `clean: true`. Why: the controller's conditions hold; a `unit-skipped` is not among its signals. Alternatives: record false for the skip (rejected: it misstates the events); hold project-map for the empty-unit gap (rejected: the boundary can skip project-map's closed unit the same way).

## Risks and next

- **project-map's first unit will go the same way.** Its task, NF-MV8S9J43MM98, is DONE, so expect another empty unit
  and a skip until T-MVMHTTQI4RG8 lands.
- **The Claude window.** project-map and aristotle run on Fable (ten units, planned at USD 8 to 26 each). Claude's 7d
  window read 76 % at this stage's start and resets 2026-10-26T17:59:59Z. Admission reads it before each start.
- `program next` gives `stage-end`, then `stage-start` for `project-map`.
