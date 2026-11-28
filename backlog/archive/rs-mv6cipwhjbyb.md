---
id: RS-MV6CIPWHJBYB
title: "Delivery baseline from the programs that have run: cost per accepted unit, CI attempts per pull request, first-pass share, time between units and the flake share"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/delivery-baseline.md exists with the sections Sources and method, Units, Measures, Against 2026-10-08-1, What the data cannot say, Recommendation and Repository claim checks, and docs/research/delivery-baseline.json holds the per-unit rows it is computed from (at least 20 units, each with its task id, kind, points, origin, provider, start, end, cost or tokens, CI attempts, first-pass and the source of every field, with unknown where a record is absent and never zero). Every number in the report traces to a row or a named source. Both files are sanitised (no project, person or home folder). The check proves the headings and the rows exist; the substance is reviewed in the pull request."
    check:
      command: "f=docs/research/delivery-baseline.md; test -f $f && node -e 'const r=require(\"./docs/research/delivery-baseline.json\"); if (!Array.isArray(r.units) || r.units.length < 20) process.exit(1)' && for s in 'Sources and method' 'Units' 'Measures' 'Against 2026-10-08-1' 'What the data cannot say' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: Measures reports, in the words the delivery and calibration reports defined, cost per accepted unit at observed overhead, first-pass share of accepted units, CI attempts per pull request, CI queue delay, time in units and between units by cause, and the flake share, each split by task kind and by origin where the records carry them, and names which parked experiment each figure permits or still blocks."
    check:
      command: "f=docs/research/delivery-baseline.md; grep -qi 'cost per accepted unit' $f && grep -qi 'first-pass share' $f && grep -qi 'CI attempts' $f && grep -qi 'between units' $f && grep -qi 'flake' $f && grep -qi 'origin' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. The task changes research docs and backlog files only; no code, no test, no template."
    check:
      command: "npm test"
      expected_exit: 0
---

Four research reports measured Orbit's delivery on one docs-only program, 2026-10-08-1, and each ended the same way:
change nothing until baseline A is captured (docs/research/delivery-evaluation-baseline.md:264,
docs/research/prefix-stability-follow-up.md:243, docs/research/bounded-model-routing.md:193, and
docs/research/program-calibration.md:262, "re-read the next program"). Baseline A was never captured. Five programs
have run since (batches/2026-10-08-2, 2026-10-11-1, 2026-10-11-2, 2026-10-11-3 and 2026-10-13-1), none was re-read,
and the parked experiments stayed parked: prefix-stability's C, bounded-routing's D, acceptance-evidence's audit R and
the delivery baseline's fixture cases C1 to C12. The design-map pilot NF-MV66KDY2QYDS measures its Q&A probe against
this baseline, so it waits on this task.

The data exists. `node ops/backlog_cli.mjs actuals --json` gives every closed task with its mint and close commits,
points, criteria churn, days open and, where the close recorded them, actuals with a first-pass flag. The committed
batches/*/PROGRAM.md and CURSOR.md records give stages, units, found work and re-plans. GitHub gives each pull
request's CI runs, attempts, durations and queue delay (`gh run list`, `gh pr list`, `gh api`). On the operator's
machine, `.orbit/programs` and `~/.claude/logs/orbit-sessions.jsonl` give run logs and session usage where they
still exist; a Codex unit's tokens come from its rollout as chain/codex.mjs reads them.

## What to do

1. **Collect one row per unit** of every batch run and program since 2026-10-05 for which any record exists:
   task id, kind, points, origin (operator, seedling, program or found), provider, start, end, cycle time, agent cost
   settled (Claude) or tokens (Codex), supervisor and boundary overhead where recorded, CI attempts on the pull
   request with each attempt's duration and created-to-started delay, first-pass (one attempt, no `test-failure`
   episode), automatic re-entries, found work minted, and whether a later bug task cites the task. Record the source
   of every field; absent is unknown, never zero.
2. **Compute the measures** the two reports defined, in their words: accepted units per elapsed hour; cost per
   accepted unit at observed overhead (program-calibration.md, Recommendation 3); first-pass share of accepted units;
   CI attempts per pull request and queue delay; time in units and between units by cause (boundary wait, headroom
   hold with the reading's age, supervisor gone, usage limit); and the flake share, where a flake is a red run whose
   re-run went green with no change. Split by task kind and by origin where the records carry them.
3. **Compare with 2026-10-08-1** (program-calibration.md:149-152: USD 2.70 to 6.48 per unit, 40 to 127 minutes,
   one CI attempt of 8 to 10 minutes, 4 h 10 min between units of 8 h 52 min) and say what changed.
4. **Say what the data cannot say**: no controlled task set, Codex cost as tokens only, interventions unrecorded,
   CLI versions unrecorded, and which of EN-MV6CIQ5VHRPR, EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM and EN-MV6CIQJHURDS would
   make the next capture repeatable.
5. **Write** docs/research/delivery-baseline.md and docs/research/delivery-baseline.json (the rows), with repository
   claim checks as the other reports carry them, and a Recommendation naming which parked experiments the baseline
   now permits, with the gate figures, and which it still blocks.

## Decisions

- Agent decision (2026-10-13, yolo): one report plus one JSON of rows, not a command. Why: the data comes from GitHub and machine-local files, so a command would be a feature with its own fixtures ahead of knowing what the measures look like, and the reports' claim checks keep the figures honest. Alternatives: an `orbit chain program baseline` command (rejected: a feature before the measures are known); a report alone (rejected: the pilot and later reports need rows to compute against).
- Agent decision (2026-10-13, yolo): Codex units are reported as tokens, never dollars. Why: chain/codex.mjs's rule, subscription tokens have no price. Alternatives: price them at a list rate (rejected: invents a cost); exclude Codex units (rejected: the largest program ran on Codex).
- Agent decision (2026-10-13, yolo): the baseline covers batch runs and programs since 2026-10-05, not only programs. Why: the delivery baseline's own inventory used both, and batch runs are most of the code units. Alternatives: programs only (rejected: four of the five are docs-heavy); the last program only (rejected: too few code units).

- Agent decision (2026-10-14, yolo): the collection ran as three scratch scripts (collect the run and program logs, fetch GitHub into a cache, join and compute), not committed; the report's Sources and method names every source and derivation so the rows can be recomputed. Why: AC3 allows research docs and backlog files only, and the task's own first decision rejected a command. Alternatives: commit the scripts under experiments/ (rejected: code, and a second place for the rules the report already states); a command (rejected: the task's own decision).
- Agent decision (2026-10-14, yolo): units whose run folder is gone (the batch runs of 2026-10-05 to 2026-10-10) are rows from GitHub alone, with start, phases and health marked unknown, rather than left out. Why: the task asks for every unit with any record, and their CI attempts and merge times are real; leaving them out would make the window three programs. Alternatives: logged units only (rejected: 44 rows, all on two providers' programs); reconstruct phases from CURSOR.md prose (rejected: no timestamps there, so the figures would be invented).
- Agent decision (2026-10-14, yolo): a flake is a red run re-run green on the same commit (GitHub attempt above 1), stated as a floor, with RS-MV6CIQ15LUIL's definition to replace it. Why: it is the only flake the records can see; a fixture that fails under load and passes in isolation leaves no GitHub trace unless re-run. Alternatives: count every red run as a flake (rejected: a real failure fixed by a commit is not one); wait for RS-MV6CIQ15LUIL (rejected: blocks the pilot that waits on this task).
- Agent decision (2026-10-14, yolo): the between-unit cause is read from the program events inside each gap (health code and response, boundary-pending, held, run-ended, replan), and the base-red delay, the time cap and the test-failure retry are reported as the three largest. Why: the calibration report's "by cause" table used the same events. Alternatives: a single between-units figure (rejected: AC2 asks for causes); the operator's notes (rejected: none exist for these programs).

## Related

- docs/research/delivery-evaluation-baseline.md (the baseline A checklist, lines 225 to 245), docs/research/program-calibration.md (the measures, lines 248 to 262, and Recommendation 3), docs/research/prefix-stability-follow-up.md and docs/research/acceptance-evidence.md (the parked experiments).
- NF-MV66KDY2QYDS (TODO): the design-map pilot, which measures its Q&A probe against this baseline.
- RS-MV6CIQ15LUIL (TODO): test reliability, which defines how a flake is counted; the two can run side by side and this report uses that definition when it has landed, or states its own.
- EN-MV6CIQ5VHRPR, EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM, EN-MV6CIQJHURDS (TODO): the telemetry the next capture needs.
