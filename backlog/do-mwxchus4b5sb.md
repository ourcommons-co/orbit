---
id: DO-MWXCHUS4B5SB
title: "Review every open backlog task: specs, criteria, routing fields and dependency edges"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on: []
blocked_reason: null
tags: [process-and-delivery, ai-engineering-and-agents]
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/plans/backlog-spec-review.md exists, is linked from docs/README.md and has the eight sections the task names (Inventory, Per-task procedure, Rubric, Routing fields, Dependency edges, Map queries, Order of work, Socrates critique). The check proves the headings and the link; that each section settles what the task asks, and that two Socrates critiques were folded in, is reviewed in the pull request."
    check:
      command: "test -f docs/plans/backlog-spec-review.md && for h in 'Inventory' 'Per-task procedure' 'Rubric' 'Routing fields' 'Dependency edges' 'Map queries' 'Order of work' 'Socrates critique'; do grep -q \"^## $h\" docs/plans/backlog-spec-review.md || exit 1; done && grep -q 'plans/backlog-spec-review.md' docs/README.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/research/backlog-spec-review.md is linked from docs/README.md and its Ledger section has a row for every open task, in-flight and unanswered ones included."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(all.filter(r=>!sec('Ledger').includes(r.id)).map(r=>r.id))\" && grep -q 'research/backlog-spec-review.md' docs/README.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Every open task passes readiness as Orbit dispatches it (requireSpec on): no spec_missing, no_criteria, uncovered, template_default, check_blank, output_unmapped or capability_unknown. Only ids listed in the report under In flight, left alone or Needs the operator are skipped."
    check:
      command: "node --input-type=module -e \"import{readiness}from'./ops/readiness.mjs';import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(rows.filter(r=>!readiness(r,{requireSpec:true}).ready).map(r=>r.id))\""
      expected_exit: 0
  - id: AC4
    done: true
    text: "Every open task of every kind has a spec block with at least one input, at least one output, a non-empty effects.writes and a capabilities.required list, with the same two skip lists."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(rows.filter(r=>{const s=r.spec??{};return!(s.inputs?.length&&s.outputs?.length&&s.effects?.writes?.length&&Array.isArray(s.capabilities?.required))}).map(r=>r.id))\""
      expected_exit: 0
  - id: AC5
    done: true
    text: "Every open task states the fields the Router reads: capabilities.tier_hint (cheap, standard or frontier), complexity (small, ordinary, complex or consequential) and consequence (low or high), with the same two skip lists. Review item: that each value follows the plan's Routing fields rules is reviewed in the pull requests."
    check:
      command: "node --input-type=module -e \"import{TIER_HINTS as T}from'./ops/task-spec.mjs';import{SPEC_COMPLEXITIES as C}from'./lib/router/characterization.mjs';import{CONSEQUENCES as Q}from'./lib/router/eligibility.mjs';import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(rows.filter(r=>{const s=r.spec??{};return!(T.includes(s.capabilities?.tier_hint)&&C.includes(s.complexity)&&Q.includes(s.consequence))}).map(r=>r.id))\""
      expected_exit: 0
  - id: AC6
    done: true
    text: "Every depends_on edge between two open tasks appears in the report's Dependency edges section as '<ID> depends on <ID>' with kept or added and a reason. Review item: removed edges, missing edges looked for and write-set overlaps are reviewed in the pull request; lint already refuses an unknown id and a cycle."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};const open=new Set(all.map(r=>r.id)),e=sec('Dependency edges');fail(all.flatMap(r=>r.depends_on.filter(d=>open.has(d)&&!e.includes(r.id+' depends on '+d)).map(d=>r.id+'>'+d)))\""
      expected_exit: 0
  - id: AC7
    done: true
    text: "Every reviewed task's ledger row records its orbit backlog lint --run-checks result as fails-first or passes-early. Review item: that a passes-early check is explained in its task is reviewed in the pull requests."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger}from'./ops/backlog_cli.mjs';const doc=R('docs/research/backlog-spec-review.md','utf8'),sec=h=>(doc.split('## '+h)[1]??'').split(String.fromCharCode(10)+'## ')[0],all=ledger(backlogOf()).rows,held=sec('In flight, left alone')+sec('Needs the operator'),rows=all.filter(r=>!held.includes(r.id)),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};const l=sec('Ledger').split(String.fromCharCode(10));fail(rows.filter(r=>!l.some(x=>x.includes(r.id)&&(x.includes('fails-first')||x.includes('passes-early')))).map(r=>r.id))\""
      expected_exit: 0
  - id: AC8
    done: true
    text: "Against the commit before the plan landed, no open task lost a done mark, changed its origin or lost an Operator decision line."
    check:
      command: "base=$(git log --diff-filter=A --format=%H -1 -- docs/plans/backlog-spec-review.md) && test -n \"$base\" && node --input-type=module -e \"import{execFileSync as X}from'node:child_process';import{isDeepStrictEqual as E}from'node:util';import{readFileSync as R}from'node:fs';import{backlogOf,ledger,parseTask}from'./ops/backlog_cli.mjs';const nl=String.fromCharCode(10),n=t=>t.split('done: true').length,bad=[];for(const r of ledger(backlogOf()).rows){let o;try{o=X('git',['show',process.argv[1]+'~1:'+r.file],{encoding:'utf8',stdio:['ignore','pipe','ignore']})}catch{continue}const t=R(r.file,'utf8');if(!E(parseTask(o).fm.origin,parseTask(t).fm.origin)||n(t)<n(o)||o.split(nl).some(x=>x.includes('Operator decision (')&&!/^\\s*(command|check):/.test(x)&&!t.includes(x)))bad.push(r.id)}if(bad.length){console.error(bad.join(' '));process.exit(1)}\" \"$base\""
      expected_exit: 0
  - id: AC9
    done: true
    covers: docs-accurate
    text: "Review item: the report has its Close or merge candidates, In flight, left alone, Needs the operator and Map entries applied sections. The check proves the headings; that each candidate names its evidence, that no status was changed and that each unanswered task names its one question is reviewed in the pull request."
    check:
      command: "for h in 'Close or merge candidates' 'In flight, left alone' 'Needs the operator' 'Map entries applied'; do grep -q \"^## $h\" docs/research/backlog-spec-review.md || exit 1; done"
      expected_exit: 0
  - id: AC10
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "backlog/*.md" }
    - { kind: path, ref: templates/kinds }
    - { kind: path, ref: templates/capabilities.yaml }
    - { kind: doc, ref: docs/TEMPLATES.md }
    - { kind: path, ref: ops/task-spec.mjs }
    - { kind: path, ref: ops/readiness.mjs }
    - { kind: path, ref: lib/router/characterization.mjs }
    - { kind: interface, ref: "orbit design-map search --map all" }
  outputs:
    - { kind: doc, ref: docs/plans/backlog-spec-review.md, ac: [AC1] }
    - { kind: doc, ref: docs/research/backlog-spec-review.md, ac: [AC2, AC6, AC7, AC9] }
    - { kind: path, ref: "backlog/*.md", ac: [AC3, AC4, AC5, AC8] }
  effects:
    writes: ["backlog/*.md", docs/plans/backlog-spec-review.md, docs/research/backlog-spec-review.md, docs/README.md]
  capabilities:
    required: [design-map, gh-api, node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## What is wanted, and why

Orbit's backlog has grown past what its task files can carry unattended. Measured on `main` at b65e1d23
(2026-11-26), leaving this task out: 164 open tasks (139 TODO, 9 BLOCKED, 15 DEFERRED, 1 IN_REVIEW), by kind 63
bugfix, 45 feature, 35 docs, 11 ops-view, 4 refactor and 6 with none.

- **74 are not ready to dispatch** (`orbit backlog ready <id>`): 67 `spec_missing` (Orbit sets
  `backlog.requireSpec: true`, so drain, BATCH and Morse's schedule refuse them), 6 `no_criteria`, 1
  `output_unmapped`.
- **112 have no `spec:` block at all.** Of the 52 that have one, 9 lack `capabilities.tier_hint` and 1 lacks
  `complexity`, so the Router has less to act on than the task could say.
- **179 `depends_on` edges** leave open tasks: 142 point at closed tasks, 37 at open ones. Lint proves only that each
  id exists and that there is no cycle. Nothing has checked that each edge is a real prerequisite, or that no real
  prerequisite is missing.
- The 90 tasks that pass readiness pass a structural test only. backlog/README.md says it: "Readiness checks
  structure; review decides whether a check proves its criterion." Nobody has done that review across the backlog.

Review every open task and rewrite what falls short, so that each one says what is wrong or wanted, why, and what
done looks like; carries criteria whose checks fail until the work is done; carries a complete spec block with the
fields the Router reads; and names exactly the tasks that must land first.

## Operator decisions

Operator decision (2026-11-26): One task does it all. A single agent writes the plan, then rewrites all the open task files across several pull requests. No tranche tasks and no follow-up initiative.

Operator decision (2026-11-26): The task first creates a plan for how to review each backlog item systematically and write up its new content, and uses the best of the project map and the design map so the specs and acceptance criteria are drafted as well as they can be.

Operator decision (2026-11-26): "Suggested model" means the existing fields. Every open task gets `spec.capabilities.tier_hint`, `spec.complexity` and `spec.consequence`, justified from the code it touches. No model field is added and the Router is not changed.

Operator decision (2026-11-26): Every open task of every kind gets a spec block, docs, ops-view and research tasks included, although only feature, bugfix, refactor and hook require one.

Operator decision (2026-11-26): A task whose premise no longer holds (fixed on main, duplicated, superseded) is reported as a close or merge candidate with its evidence. The reviewing agent changes no status; the operator decides.

Operator decision (2026-11-27): Fix the checker first. The first run stalled because C2 refused applied design entries on this docs task; BF-MWY9UBQIY0EE lets check-pr honour the task's canonical domain tags, as its brief does. This task is tagged with the domains its review applies, and the review resumes after that fix lands.

Agent decision (2026-11-27, yolo): The tags are set once, from the review's scope (process-and-delivery, ai-engineering-and-agents), and are never added to later so that an entry passes C2; an entry outside them is recorded not applicable or left out. Why: tags chosen after the fact would make C2 unfailable. Alternatives: add a domain's tag whenever a batch applies one of its entries (rejected: the check could then never fail); tag every canonical domain (rejected: the same, all at once).

Operator decision (2026-11-27): The review runs in an interactive session, as this task's single agent, beside Morse's headless workers. Read-only subagents gather evidence for it (paths and tests that exist, work already landed or superseded, check results); the session writes every rewrite and runs every validation. Approved with the execution plan.

Operator decision (2026-11-27): A close or merge candidate is routed to the operator in its batch (`route <id> product --detail "premise: ..."`) with its evidence, so that Morse does not launch it. Its status is not changed. Approved with the execution plan.

Agent decision (2026-11-27, yolo): A batch edits a task only while Morse cannot launch it (held, excluded by the grant, routed, BLOCKED, DEFERRED, the operator's, or waiting on an open prerequisite); a ready, launchable task is reviewed after the unattended run. Why: a worker that launches between the review's edit and its merge would carry the old criteria and mark them done. Alternatives: review in the task's stated order regardless (rejected: likely collisions with fifty launchable tasks); ask the operator to exclude each batch first (rejected: one operator command per batch).

Agent decision (2026-11-27, yolo): AC8's check skips lines that are a criterion's `command:` or `check:`. Why: it counted any line containing 'Operator decision (' as a decision line, so it flagged two check commands this review rewrote, which grep for those words (DO-MW1D2UR0XMZP's AC1 and RS-MWSO8TE583KH's AC1); a criterion is protected by its id, and of the ten lines the check covered that do not begin with the phrase, only those two and AC8's own are check commands, so the decision references written mid-line stay protected. Alternatives: count only lines that start with the phrase (rejected: it would drop a real decision written mid-paragraph in T-MVUDZLMXLPOP and two sweep lines that cite decisions); quote the old commands in each task so the check passes (rejected: it would satisfy the check without making it right).

Agent decisions (2026-11-26, at mint; the criteria were written by the minting agent): the two exemption lists in the
report, the preservation check (AC8), the pull-request shape and the rule that an edge to a closed task stays.

## Deliverables

1. `docs/plans/backlog-spec-review.md`, the plan, landed in the first pull request before any task file changes.
2. The rewritten task files under `backlog/`, landed as backlog-only pull requests.
3. `docs/research/backlog-spec-review.md`, the report, landed in the last pull request with this task's close.

Both documents are linked from docs/README.md and open with the `[Documentation index](README.md)` line the other
docs carry.

## What the plan must settle

One section each, under these headings (AC1 greps them):

- **Inventory.** How the gap list is produced mechanically for every open task, so the review starts from facts and
  can be re-run: `ledger()` in ops/backlog_cli.mjs, `readiness()` in ops/readiness.mjs, `specErrors()` and
  `specVerdict()` in ops/task-spec.mjs, `orbit backlog kind --untagged --json`, `orbit backlog blockers --json` and
  `unblockers --json`. Where the working ledger lives between pull requests, so a handover or a context summary
  loses nothing.
- **Per-task procedure.** The fixed steps for one task: read the file; read the code and tests it names (verify each
  path, function and test name still exists); query the maps; search `backlog/`, `backlog/archive/` and the git log
  for work that already did it; rewrite; validate with `orbit backlog lint`, `orbit backlog ready <id>` and
  `orbit backlog lint --run-checks <id>`.
- **Rubric.** What "sufficiently detailed" means, as testable rules, drawn from templates/kinds/, the orbit-mint
  skill (plugin/skills/orbit-mint/SKILL.md) and the maps. At least: the summary says what, why and what done looks
  like, with the evidence (file, line, run or PR) that shows the problem; every criterion is observable, has a
  unique id, covers the kind's required tags, and has a check that fails when the behaviour is absent; a criterion
  whose check only greps a heading is marked a review item (templates/kinds/docs.md); every non-suite criterion is
  named by a spec output; every path in `inputs` and `effects.writes` exists or is marked as created by the task.
  The Router reads the first 12 non-suite criteria, 600 characters of each text and 500 of each command
  (lib/router/characterization.mjs), so the observable comes first.
- **Routing fields.** How each value is chosen, from the code that reads it: `complexity` (small, ordinary, complex,
  consequential) is read as `task.spec.complexity` when the launch states none; `consequence` (low, high) raises
  the floor to `consequential` when high, and is high for any write set under the `router.severity` lists in
  `.orbit/config.json`; `small` only pays off with the small-fix contract (`offlineSmallTask`: low consequence,
  capabilities within node-tests, shell-zsh and macos-only, plain paths in `effects.writes`, every non-suite check of
  the form `node --test tests/<file>.test.mjs`); `effects.changes` names the surfaces from templates/capabilities.yaml,
  and a control surface (config-schema, plugin-hook, ci-workflow, backlog-schema) makes the work `complex`;
  `tier_hint` (cheap, standard, frontier) is recorded in the launch log (lib/router/launch-log.mjs) and routes
  nothing yet, so it is a hint. The plan states the rule that maps complexity and consequence to a tier hint.
- **Dependency edges.** The method for all 179 edges and for the missing ones. For each open pair, the question from
  the design map: can the later task be tested correctly without the earlier one existing? An edge stays only if
  not. Missing edges are looked for three ways: an `inputs` ref that another open task's `outputs` produces (add the
  edge and `from:`); a task id named as a prerequisite in a body or a `blocked_reason` without an edge; two open
  tasks whose `effects.writes` overlap, which is an ordering note in the report and not an edge. An edge to a closed
  task stays (it is satisfied, and a `from:` may anchor on it); a dependency closed WONTFIX means the dependent's
  premise is reviewed. Every change is re-checked with `orbit backlog map --json` and `orbit backlog lint`.
- **Map queries.** The queries run per task and how results are used:
  `orbit design-map search --map all --hybrid --rerank <terms>`, the project map first for prior decisions and
  incidents on the files touched, then the design map in the task's domain. Entries that shape a rewrite are named in
  the ledger and in the pull request's `## Design map` record, which CI lints
  (`orbit design-map check-pr --body-file <file>`). Starting points one query found at mint, not the list:
  MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA, SDAE-16-SMALL_COMPLETE_TASK_FORMAT, SDAE-14-DEPENDENCY_TEST_QUESTION,
  MSEC-S001-DEPENDENCY_ORDERED_DECOMPOSITION, PH625EEE3AD162D606F6C4-S1-READY_VERB_TAKES_TASK_ID,
  PH5CEF6FBD64D9C645E37F-S1-SPEC_OVERRIDES_TASK_BODY, PH8AAE775DA6195662610E-S1-KIND_LINT_BREAKS_OLDER_TASKS.
- **Order of work.** The 74 held tasks first, most unblocking first (`orbit backlog unblockers --json`), then the
  ready tasks without a block, then the rest; DEFERRED last. At most 20 task files per pull request, so a reviewer
  can read the diff, and nothing outside `backlog/` in those pull requests, so CI runs lint and scan only.
- **Socrates critique.** Run `node ops/socrates.mjs` on the plan with two reviewers (docs/SOCRATES.md) before the
  plan lands, and record each finding with what changed because of it.

## Rules while rewriting

- Never change a task's `id`, `origin`, `created`, `actuals` or a `done: true` mark, and never remove or reword an
  `Operator decision (...)` line or a DEFERRED task's trigger. AC8 checks origin, marks and decision lines.
- Change no `status`. A stale task goes under "Close or merge candidates" with the commit, pull request or task
  that makes it moot.
- A task with an open pull request or a live worktree (`orbit status --json`; the row's `branch`) is reviewed last.
  If it is still in flight at the final sweep it is left untouched and listed under "In flight, left alone".
- Where a field cannot be stated from the code, ask: `orbit morse ask`, or the session's own ask rules. Record the
  answer in the task as an `Operator decision (YYYY-MM-DD): ...` line. Only what is still unanswered at the final
  sweep is listed under "Needs the operator", each with the one question that blocks it; never guess a field to
  pass a check.
- Set a missing kind with `orbit backlog kind <id> <kind>`, which also writes the starter block. Points, title and
  `type` may be corrected where the review shows them wrong; the ledger says so.
- Tasks minted while the review runs are in scope: the final sweep re-runs the inventory.
- Work found that is not a task rewrite (a lint gap, a tool defect) is minted as found work under the session's
  rules, not fixed here.

## The report

`docs/research/backlog-spec-review.md`, with these sections (AC2, AC6, AC7 and AC9 read them):

- `## Ledger`: one table row per open task: id, what changed (summary, criteria, spec, routing fields, edges,
  kind, points), and the result of `orbit backlog lint --run-checks <id>` as `fails-first`, or `passes-early` with
  the reason, which is also recorded in the task.
- `## Dependency edges`: one line per edge between two open tasks, `<ID> depends on <ID>: kept|added: <why>`, then
  the removed edges with why, then the write-set overlaps.
- `## Map entries applied`: the entries that shaped the rubric and the rewrites, by code.
- `## Close or merge candidates`, `## In flight, left alone`, `## Needs the operator`.

## Related work

Not prerequisites; none must land first.

- T-MWLNU11QVDX4 refuses a spec-kind task minted without a block. Until it lands, new block-less tasks keep
  arriving, which is why the final sweep exists.
- T-MW4MLM7320C3 (DEFERRED) waits on "all open executable tasks have grounded validated specs"; this review
  delivers that clause. Its body keeps an older, superseded plan to draft blocks with a mid-tier model first.
- RS-MW1GTSV1HZL1 and EN-MW1GTUWDR4DW define and build mint quality gates; the rubric here is input to them.
- EN-MWIJUK8KQQ50 routes well-specified unattended work cheaply, which the routing fields make possible.
- REFRESH's `--propose` (ops/backlog_refresh.mjs) already drafts summaries, criteria and edges one task at a time;
  reuse what fits before writing anything new.
- Earlier one-off retrofits: #1298, #1344, #1384, #1482, #1527.

## Checks

Every check fails today: AC1, AC8 and AC9 because the plan and report do not exist, AC2 to AC7 because the report
is absent and, with it present, because the listed tasks fall short (the checks print the failing ids). AC3 to AC5
skip the ids listed under "In flight, left alone" and "Needs the operator"; AC2 does not, so every open task has a
ledger row. The suite criterion is met by the final pull request's `ci-ok` run.

## Outcome

Done on 2026-11-27, in nine batch pull requests (#1574, #1576, #1579, #1580, #1582, #1583, #1584, #1585, #1586) after
the checker fix (#1569) and the plan (#1572). The report is
[docs/research/backlog-spec-review.md](../docs/research/backlog-spec-review.md): a ledger row for each of the 170
open tasks, each of the 43 dependency edges between them with its reason, the close candidates with their evidence,
and what needs the operator. Every open task now carries a spec block; none is held by a missing one; 106 agent
tasks are launchable (363 points), up from 48 (156). The ten tasks of the first Morse grant were left alone, as
planned, and three of them have a finding stated in the report. AC10 is this pull request's `ci-ok`.
