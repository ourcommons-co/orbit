---
id: T-MW1M7LVN3VRQ
title: Compare the drain against a program on matched task sets and decide whether programs retire
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on:
  - T-MW1M7LR0RHTS
blocked_reason: null
unblock: { kind: decision, effort: hard }
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-investigate-adapting-programs-or-retiring-in-fav.md", session: bf035935-94f4-4ba5-b7d8-e20a5800b28d }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/drain-vs-program.md has Method, Results, Evidence and Decision sections; its substance is reviewed in the pull request, not proven by the check. Method says that no matched task sets were drawn and why (the operator's waiver), names the two recorded runs it compares with how they differ, the concurrency each actually ran at (the drain's `--workers` and the program's `limits.lanes`), and the reproducible queries for each measure. Results tabulate, per recorded run and labelled unmatched: landed tasks per elapsed hour, operator intervention minutes, CI wait minutes per task, DIRTY and BEHIND merges per task, cost per landed task (USD for Claude, tokens for Codex), each with its sample size; a measure a run cannot supply says `unknown`, never 0."
    check:
      command: "test -f docs/research/drain-vs-program.md && grep -q '^## Method' docs/research/drain-vs-program.md && grep -q '^## Results' docs/research/drain-vs-program.md && grep -q '^## Evidence' docs/research/drain-vs-program.md && grep -q '^## Decision' docs/research/drain-vs-program.md && grep -q 'workers' docs/research/drain-vs-program.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Evidence cites, by drain id and the paths under its state folder, the drain that resumed after its process was killed, with the `attempts.jsonl` or `report.json` rows that show it, and says plainly, with the rows, that a member blocked on an out-of-scope dependency and a task minted by a drain agent that folded in have not happened in a real drain. Decision records the operator's line (`Operator decision (YYYY-MM-DD): ...`) on whether programs retire, stay, or the trial extends, including the waiver of those two events, and for each of T-MW0M9CJ9YSMX (its cohort is 'the next program') and EN-MW1E5UMS3FSL (its join starts at `programEnded`) says what changes; retirement work itself is minted as separate tasks named in the Decision, not done here."
    check:
      command: "grep -q 'Operator decision' docs/research/drain-vs-program.md && grep -q 'T-MW0M9CJ9YSMX' docs/research/drain-vs-program.md && grep -q 'EN-MW1E5UMS3FSL' docs/research/drain-vs-program.md && grep -q 'attempts.jsonl' docs/research/drain-vs-program.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.988778, session: cf102337-c9b8-4446-beb8-980a2b6251f4, usage: { input: 39, cache_creation: 162986, cache_read: 2773168, output: 56505 }, context_pct: 19.4 }
---

The brainstorm's throughput comparison was uncontrolled: ten programs against two days of headless dispatch, with
different providers, task mixes, completion definitions and elapsed-time denominators (Socrates on the note,
accepted). It supports a hypothesis, that programs land fewer tasks per hour because they cap parallelism, not a
settled cause. This task runs the matched comparison and carries the operator's decision; programs stay available
until it reports. No code changes: the drain (T-MW1M7LR0RHTS) and programs run as built, and the operator starts
both (dispatch and program starts are the operator's, AGENTS.md).

Measures, from docs/research/delivery-baseline.md's definitions where they exist: landed tasks per elapsed hour
(window from first launch to last landing), operator intervention minutes (interventions logged by the program;
for the drain, routes and operator edits during the window), CI wait per task (`pr-opened` to merge for a program
unit; PR opened to merged for a drain task, from gh), DIRTY and BEHIND merges per task (`Merge remote-tracking
branch 'origin/main'` commits on the branch, the count T-MW01MNX6XX1B uses), cost per landed task from
`evidence.json` (T-MW1M7LKNZNLS) and the program's `unit-end`. Sources: `<state>/drain/<id>/` and
`<state>/programs/<id>/`, `<state>/chain/<run>/log.jsonl`, `backlog_cli.mjs actuals --json`, `gh pr list`.

The evidence section is the retirement bar Socrates set: restart, a blocked out-of-scope dependency and a fold-in
must each have happened in a real drain, not only in tests, before programs are retired. If the operator decides to
retire, the Decision names the follow-up tasks (retire the PROGRAMS menu, mark docs/PROGRAM.md retired, re-point
T-MW0M9CJ9YSMX's cohort and EN-MW1E5UMS3FSL's trigger, keep the program records readable for Einstein) as found
work minted under yolo rule 5.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): replace programs with a drain loop over the backlog.
- Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work.
- Operator decision (2026-11-04): "moving base" means PRs going behind or dirty against `main` while several agents land at once, needing a merge of `main` before landing. Consequence: it is the cost of parallel landing, not a program defect; programs avoid it by running nearly serially, and any faster design inherits it.

Tests that prove it: the docs kind's greps above; tests/scan.test.mjs guards that the report names no project,
person or home folder (cite drains, programs and runs by id, state paths relative to `<state>`).

## Decisions (2026-11-05)

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).

Agent decision (2026-11-05, yolo): reword AC1 and AC2 to what the operator's decision leaves true, with their checks unchanged. Why: as written they ask for matched sets and two evidence rows that do not exist, and their greps would pass on a report that implied otherwise. Alternatives: leave the wording and mark them done (rejected: the marks would claim evidence nobody has); leave the task open (rejected: the operator chose to retire now, which closes the question this task carries).

Agent decision (2026-11-05, yolo): report the recorded drain and program side by side, labelled unmatched. Why: the operator decided on these records and they are all there is; labelled, they inform without claiming a comparison. Alternatives: report the drain alone (rejected: it hides the program figures the decision weighed against); draw matched sets anyway (rejected: no arm will run them).

Agent decision (2026-11-05, yolo): count DIRTY and BEHIND merges both by the task's literal string and by any `origin/main` merge. Why: agents also write `Merge origin/main into <branch>`, so the literal count misses most of them, while keeping it stays comparable with T-MW01MNX6XX1B. Alternatives: literal only (rejected: it undercounts 10 merges as 4 on the drain); wide only (rejected: it loses the comparison the task named).
