---
id: T-MW4MLM7320C3
title: Require typed specs after grounded migration and state-integrity acceptance
type: T
status: DEFERRED
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - T-MW4MLL4CUE1K
  - DO-MWXCHUS4B5SB
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/plans/target-rollout.md's rows for the spec migration and for spec enforcement say what is true: specs are required for feature, bugfix, refactor and hook tasks on Orbit since #1309, and every open task was given a grounded spec by DO-MWXCHUS4B5SB. The check pairs the claim with the config it describes."
    check:
      command: "node -e \"process.exit(require('./.orbit/config.json').backlog.requireSpec===true?0:1)\" && grep -q '#1309' docs/plans/target-rollout.md && grep -q 'DO-MWXCHUS4B5SB' docs/plans/target-rollout.md"
      expected_exit: 0
  - id: AC2
    text: "Every other open task passes readiness as Orbit dispatches it, with the spec block required: none is held for a missing spec, missing criteria, an unmapped output or an unknown capability."
    check:
      command: "node --input-type=module -e \"import{readiness}from'./ops/readiness.mjs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const bad=ledger(backlogOf()).rows.filter(r=>r.id!=='T-MW4MLM7320C3'&&readiness(r,{requireSpec:true}).reasons.some(x=>['spec_missing','no_criteria','output_unmapped','capability_unknown'].includes(x.code)));if(bad.length){console.error(bad.map(r=>r.id).join(' '));process.exit(1)}\""
      expected_exit: 0
  - id: AC3
    text: "The trigger's other clause is settled one way or the other: either revision compare-and-set, write-set exclusion and task-relative invalidation pass their concurrency tests and the rollout checklist's rows say so, or an Operator decision line in this file says that clause no longer holds this task. Review item: the check reads the checklist rows; the decision, if that is the route, is reviewed in the pull request."
    check:
      command: "! grep -E 'task revision CAS|task-relative lineage' docs/plans/target-rollout.md | grep -q 'pending / pending / pending / pending' || grep -q '^Operator decision (.*revision' backlog/t-mw4mlm7320c3.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .orbit/config.json }
    - { kind: path, ref: ops/readiness.mjs }
    - { kind: path, ref: ops/task-spec.mjs }
    - { kind: doc, ref: docs/research/backlog-spec-review.md, from: DO-MWXCHUS4B5SB }
  outputs:
    - { kind: doc, ref: docs/plans/target-rollout.md, ac: [AC1, AC3] }
    - { kind: interface, ref: "orbit backlog ready, for every open task", ac: [AC2] }
  effects:
    writes: [docs/plans/target-rollout.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger
holds. The trigger below is unchanged, word for word. The task had no kind and no criteria; it now has both, and
a spec block.

**The switch this task names has already been made.** #1309 (T-MWIJUHJ8YQ76, merged 2026-11-16) set
`backlog.requireSpec: true` for Orbit, for exactly the four kinds the trigger names. What is left is to make the
record true and to settle the trigger's other clause, so this is now a docs task:

- The rollout checklist (docs/plans/target-rollout.md) still shows the migration and the enforcement as off: AC1.
- "All open executable tasks have grounded validated specs" is being supplied by the backlog review,
  DO-MWXCHUS4B5SB, which is in progress: AC2, and the new edge to that task, since AC2 cannot pass until it is done.
- Revision compare-and-set and task-relative invalidation are not built, and no task builds them. Write-set
  exclusion exists in shadow only. AC3 lets the operator either wait for them or say the clause no longer holds
  this task.

The paragraph below that plans to draft spec blocks with a mid-tier model and compare a sample against a frontier
model is superseded: the operator decided on 2026-11-26 that one agent rewrites every open task (DO-MWXCHUS4B5SB).
It is kept as history.

All three checks fail today. The task writes one docs file.

Trigger (operator rollout decision, 2026-11-09): All open executable tasks have grounded validated specs or an explicit missing-field block; revision CAS, write-set exclusion and task-relative invalidation pass concurrency and protected-boundary tests. Require specs for feature, bugfix, refactor and hook tasks on Orbit only.

No calendar delay or minimum production sample blocks activation. Use contract tests, available historical replay,
fault injection and bounded native integration. Keep research measurements as post-activation evaluation goals;
never label missing evidence as passing. Track implementation, functional verification, effective enablement and
operational observation separately in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, no longer an activation prerequisite):

Trigger (Operator decision, 2026-11-07, decision 4): a dry run where a mid-tier model drafts spec blocks for 40 open tasks and the operator corrects them; no field needs corrections in more than half the tasks. On 10 of those 40, a frontier model drafts too; if its drafts need materially fewer corrections, the migration of the remaining open tasks uses the frontier model. The full migration (a PR the operator reviews) waits on this trigger. §9 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).
