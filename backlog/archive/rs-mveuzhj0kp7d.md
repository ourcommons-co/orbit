---
id: RS-MVEUZHJ0KP7D
title: Design and critique running the unit's local full suite alongside its pull request CI instead of before the push
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/overlap-local-suite.md exists with the sections Current order, Proposed order, What must still hold, Merge hold, Cost and saving, Critique and Recommendation, and a cross-provider Socrates critique of it is saved beside it with dispositions. Every brief, path and command it names exists. The check proves the headings exist; the substance is reviewed in the pull request."
    check:
      command: "f=docs/research/overlap-local-suite.md; test -f $f && for s in 'Current order' 'Proposed order' 'What must still hold' 'Merge hold' 'Cost and saving' 'Critique' 'Recommendation'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Minted by the reassessment in docs/plans/validation-delivery/next-steps/PLAN.md. The idea came from the session that
wrote that plan and has not been reviewed.

**The idea.** Today a unit runs its local full suite (about 11 to 12 minutes, longer when the machine-wide slot
queues it: A1's unit waited 22 minutes behind two other sessions' suites on 2026-10-19), then pushes, then waits about
12 minutes for PR CI. Both runs stay, but the unit pushes first and runs the local suite while CI runs, so the wait is
roughly the longer of the two instead of their sum. Nothing is removed, so this may not need EN-MV9GSKJYWB8L's gate,
which governs removing the local run. Whether that holds is a question for the study.

**What the study must settle.**
- **Merge hold.** Under yolo a unit queues `gh pr merge --auto` as soon as required checks exist, so a green `ci-ok`
  could merge the change before the local suite finishes, which would remove the local gate in effect. Design how the
  merge waits for the local result (draft until local green, or queue auto-merge only after it) and how a local red
  is handled after the PR is up.
- **What must still hold.** The suite-green criterion's command and evidence, the slot's serialisation and priority,
  the acceptance audit, the 1.35 reversal rule, and that a local failure on a known flake is still recorded and not
  waved through.
- **Where it lands.** Which briefs change (chain/briefs/AGENT.md, chain/briefs/BACKLOG-UNIT.md, ops/task_brief.mjs)
  and whether the change is the agent's or the operator's call under the rules in effect.
- **Cost and saving.** From recorded unit timings only, no runs made to measure.

The study recommends; it does not change a brief. If it recommends building, that is minted as found work.

## Tests that prove it

- Headings check (AC1) and the claim checks the document pairs with the briefs it names.
- The Socrates critique and dispositions beside the document.

Agent decision (2026-10-19, yolo): a study with its own critique before any brief change. Why: the idea is unreviewed, and the auto-merge interaction could quietly remove the local gate. Alternatives: change the briefs directly (rejected: an unreviewed change to every unit's acceptance flow); drop the idea (rejected: it is the only saving found that removes no validation).

Agent decision (2026-10-19, yolo): defer the briefs-only overlap rollout and mint RS-MVEWYU4JVWKT as a separate evidence-reuse study. Why: honest post-suite closure starts another full PR matrix, so the available safe flow loses the promised saving; the cross-provider critique identifies reuse as an unproved lead. Alternatives: change the three briefs now (rejected: leaves the yolo merge rule and final-head audit problem unsolved); discard the lead (rejected: safe reuse could also reduce existing serial closure reruns and deserves bounded analysis).

## Earlier validation and blocker (2026-10-19, before resumption)

AC1 passed: required headings, current-claim/source checks, a one-turn cross-provider Claude Socrates critique
and dispositions are in docs/research/overlap-local-suite.md and its adjacent files. Targeted operator-docs,
operator-help and scan tests passed 28/28.

AC2 failed: `orbit load run --priority side -- npm test` exited 1, with 2412/2413 tests passing, zero skips or
cancellations. The sole failure is tests/ops-load.test.mjs:399, the final holder.json absence assertion in the
serialization/priority/niceness case, matching the already-open BF-MVDFWPHUUV2J. Runtime and fixture are unchanged
in this task. Its captured callers all exited 0; the side holder remained without a released event, while the
later successful process snapshot showed no matching holder process/group. That does not establish what the
earlier release decision observed or prove a cause.

Durable summary and full-log hash: docs/research/overlap-local-suite.validation.json. The raw log and capture
remain under .orbit/reviews/ in this worktree. These are task validation records, excluded from the study's
timing sample. No duplicate bug is minted, no blind full-suite retry is made, and no hosted green substitutes
for AC2. Keep this task open, blocked on BF-MVDFWPHUUV2J, until valid full-suite evidence can be obtained after
the blocker is addressed. The branch preserves the study and found-work mint; no landing PR is opened while
the local gate is red.

## Resumption (2026-10-19)

Operator decision (2026-10-19): resume on a merge of origin/main, refresh the study and claim checks for #429,
then run `orbit load run --priority side -- env -u NO_COLOR npm test`. If its only red is the known
BF-MVDFWPHUUV2J retained-holder assertion (tests/ops-load.test.mjs:399), record it and allow exactly one further
recorded full run, stopping if that is red too. Preserve the earlier red evidence. Close and land in one PR only
after valid suite-green evidence; watch hosted checks before a separate merge command, with at most two hosted
fix rounds. This supersedes the earlier dependency hold, not the suite-green criterion.

Merged main through #429 (a260010). The refreshed study labels the older two-shard examples historical and
records one three-shard observation: run 39217699345 reached ci-ok in 476 s with functional shards
355/388/295 s, versus 681 s in the last green two-shard run 39210119207. Deferral is unchanged: shorter CI still
runs again after truthful closure. Source-paired tests cover the current matrix, verifier, timings and plan row.

### Resumed validation result

AC1 passed again: the exact heading check exited 0, and
`node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/scan.test.mjs` passed 29/29.
The new source-paired check covers the three-shard workflow, required proof jobs, shard-1-only audit,
recorded timing arithmetic and the plan's step 4. Backlog lint and diff checks passed.

AC2 passed on the first resumed attempt: `orbit load run --priority side -- env -u NO_COLOR npm test`
exited 0, with 2415/2415 tests passing and zero failures, skips or cancellations. Node duration was
835632.009084 ms. The formerly failing retained-holder case and all of tests/ops-load.test.mjs passed.
No second resumed attempt was needed. This is valid local green, not a waiver of the earlier red or evidence
that BF-MVDFWPHUUV2J is fixed. The earlier red remains recorded above and in the adjacent validation JSON.

Tested input: merge head e12b2a449243d1ce70525f979d9a009161890b5e plus the staged refresh, SHA-256
7a6cd83349bb973f8eba767402f67b3a9e0ba414e3d3555a96909aac553478b2. The recorded command spanned
2026-10-19T10:23:30Z to 2026-10-19T10:46:19Z, including the side-priority slot wait. Raw log:
.orbit/reviews/overlap-resume-suite-1.log; SHA-256
7b35632af0e380d3ad3ebeafef697f7d838455e79e67d5aff83369db7ae6ccef. The staged patch, start/end timestamps
and exit record are beside the raw log in this worktree. No study, source or test changed during the run;
only this validation record, criterion marks and closure follow it. These are task-validation records,
excluded from the study's timing sample.
