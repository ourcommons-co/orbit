---
id: DO-MWXJLF7QVFTQ
title: "Sweep the launchable backlog before an unattended Morse grant: one evidence-backed verdict per ready agent task"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "This file's Verdicts table has exactly one row for every row in the launchable pool (actionable, not the operator's, ready with the spec block required, this task excepted, read from the live backlog), and for every row the sweep closed or routed. Each row carries one verdict (keep, landed, obsolete, under-specified, interactive or operator) and a non-empty evidence cell, and a 'Swept at' line names the commit swept. The check proves a row for every row still in the pool and the shape of every row; that every closed or routed row is recorded, and that each verdict follows from its evidence, is reviewed in the pull request."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);const K=['keep','landed','obsolete','under-specified','interactive','operator'];fail(T.length===V.size?[]:['duplicate-rows']);fail(T.filter(c=>!(K.includes(c[2])&&c[3])).map(c=>c[1]));fail(pool.filter(r=>!V.has(r.id)).map(r=>r.id));fail(doc.includes(nl+'Swept at: ')?[]:['no-swept-at'])\""
      expected_exit: 0
      timeout_s: 60
  - id: AC2
    done: true
    text: "What Morse would still launch is safe to launch: every row left in the launchable pool has the verdict keep, or is named under Proposed exclusions with its reason, and every under-specified or interactive row is named there."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);const X=sec('Proposed exclusions');fail(pool.filter(r=>!(V.get(r.id)?.[2]==='keep'||X.includes(r.id))).map(r=>r.id));fail(T.filter(c=>['under-specified','interactive'].includes(c[2])&&!X.includes(c[1])).map(c=>c[1]))\""
      expected_exit: 0
      timeout_s: 60
  - id: AC3
    done: true
    text: "A row is closed only by proof: every row with the verdict landed is DONE with every criterion marked done, its evidence cell names the merged pull request (#n) and the run that supplies suite-green, and its file carries one dated line naming this task. Review item: that each non-suite check was run at the sweep's head and exited as expected is shown in the pull request body, not proven by the check."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);fail(T.filter(c=>c[2]==='landed').filter(c=>{const r=by.get(c[1]);return!(r.status==='DONE'&&r.acceptance_criteria.length&&r.acceptance_criteria.every(a=>a.done===true)&&c[3].includes('#')&&r.summary.includes(me))}).map(c=>c[1]))\""
      expected_exit: 0
      timeout_s: 60
  - id: AC4
    done: true
    text: "The sweep declines nothing and hands the operator only what is theirs: no swept row is WONTFIX; every obsolete row is still open and routed to the operator as product; every operator row is still open and routed as ops or irreversible; each routed file carries one dated line naming this task; no interactive row is routed or owned by the operator."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);fail(T.filter(c=>{const r=by.get(c[1]),o=['TODO','IN_PROGRESS','IN_REVIEW','BLOCKED','DEFERRED'].includes(r.status),k=r.route?.class,m=r.summary.includes(me);return r.status==='WONTFIX'||(c[2]==='obsolete'&&!(o&&k==='product'&&m))||(c[2]==='operator'&&!(o&&['ops','irreversible'].includes(k)&&m))||(c[2]==='interactive'&&(Boolean(k)||r.owner==='operator'))}).map(c=>c[1]))\""
      expected_exit: 0
      timeout_s: 60
  - id: AC5
    done: true
    text: "Proposed first grant lists 5 to 10 distinct tasks for the operator's first --only grant: each is in the launchable pool with the verdict keep, declares spec.effects.writes, is not a proposed exclusion, and no two of them have overlapping write globs (globsOverlap in ops/plan_compile.mjs)."
    check:
      command: "node --input-type=module -e \"import{globsOverlap as G}from'./ops/plan_compile.mjs';import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);const g=rows('Proposed first grant').map(c=>c[1]),X=sec('Proposed exclusions'),S=new Map(pool.map(r=>[r.id,r])),w=i=>S.get(i)?.spec?.effects?.writes??[];fail(g.length>=5&&g.length<=10&&new Set(g).size===g.length?[]:['count-'+g.length]);fail(g.filter(i=>!(V.get(i)?.[2]==='keep'&&w(i).length&&!X.includes(i))));fail(g.flatMap((a,i)=>g.slice(i+1).filter(b=>w(a).some(x=>w(b).some(y=>G(x,y)))).map(b=>a+'+'+b)))\""
      expected_exit: 0
      timeout_s: 60
  - id: AC6
    done: true
    covers: docs-accurate
    text: "Review item: the section What a headless worker can use says, for each provider Morse can launch (claude, codex, mirror, antigravity), whether a headless dispatch has a browser and computer-use tools, citing docs/PROVIDERS.md or an observed run for each. The check proves the section names the four providers and the doc; that each statement is true, and that every interactive verdict rests on it, is reviewed in the pull request."
    check:
      command: "node --input-type=module -e \"import{readFileSync as R}from'node:fs';import{backlogOf,ledger,actionable}from'./ops/backlog_cli.mjs';import{readiness}from'./ops/readiness.mjs';const me='DO-MWXJLF7QVFTQ',nl=String.fromCharCode(10),doc=R('backlog/do-mwxjlf7qvftq.md','utf8'),sec=h=>(doc.split(nl+'## '+h+nl)[1]??'').split(nl+'## ')[0],l=ledger(backlogOf()),by=new Map(l.all.map(r=>[r.id,r])),rows=h=>sec(h).split(nl).map(x=>x.split('|').map(c=>c.trim())).filter(c=>c.length>3&&by.has(c[1])),T=rows('Verdicts'),V=new Map(T.map(c=>[c[1],c])),pool=actionable(l).filter(r=>r.owner!=='operator'&&r.id!==me&&readiness(r,{requireSpec:true}).ready),fail=b=>{if(b.length){console.error(b.join(' '));process.exit(1)}};fail(V.size?[]:['no-verdicts']);const s=sec('What a headless worker can use');fail(['claude','codex','mirror','antigravity','docs/PROVIDERS.md'].filter(p=>!s.includes(p)))\""
      expected_exit: 0
      timeout_s: 60
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "backlog/*.md" }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: doc, ref: docs/PROVIDERS.md }
    - { kind: path, ref: ops/readiness.mjs }
    - { kind: path, ref: ops/plan_compile.mjs }
    - { kind: path, ref: lib/morse/grant.mjs }
    - { kind: path, ref: templates/capabilities.yaml }
  outputs:
    - { kind: path, ref: backlog/do-mwxjlf7qvftq.md, ac: [AC1, AC2, AC5, AC6] }
    - { kind: path, ref: "backlog/*.md", ac: [AC3, AC4] }
  effects:
    writes: ["backlog/*.md"]
  capabilities:
    required: [gh-api, node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.900355, session: bd1cab22-c207-4c18-80bd-0a142a7e5a21, usage: { input: 189, cache_creation: 240807, cache_read: 18597913, output: 62678 }, context_pct: 27.1 }
---

## What is wanted, and why

The operator intends to run Morse at its `coordinate` stage under a project-lead grant over the whole eligible
backlog (an endless drain), not one initiative. docs/MORSE.md, "Launches", says what that launches headless: every row
that is TODO, ready, with its dependencies done, not excluded, not routed to the operator, with no live run and free
by the hand-out rule. Nobody reads a row before its launch, and each launch costs a model run and a CI run. A row
whose work already landed, whose premise has gone, whose checks prove nothing or which a headless worker cannot
finish is paid for before anyone notices.

Operator decision (2026-11-26): We should do a sweep for stale tasks before launching. That mitigates this risk

Sweep the launchable pool once. Give every row one verdict with its evidence, take out of the pool what must not be
launched by a means Morse already honours, and hand the operator a first bounded `--only` set. The sweep is the gate
before the grant is widened. It runs no `orbit morse` command and sets no grant: those are the operator's, and the
rule-bypass guard refuses them in an agent shell.

## The pool, measured at mint

On `origin/main` at 4d14b647 (2026-11-26), this task left out:

- `node ops/backlog_cli.mjs list --actionable --json`: 123 rows, 119 of them not `owner: operator`, 442 points. By
  `created` month: 11 in 2026-10, 108 in 2026-11. The pool is young, so age alone is a weak staleness signal.
- 71 of the 119 pass `readiness(row, { requireSpec: true })` (ops/readiness.mjs), 307 points: 27 docs, 19 bugfix, 14
  feature, 8 ops-view, 3 refactor. The other 48 fail it: 47 `spec_missing`, 1 `output_unmapped`.
- Morse launches none of those 48: `plan` in lib/morse/schedule.mjs holds a row whose readiness fails as
  `not ready: <codes>`, with the spec block required because Orbit sets `backlog.requireSpec: true`.
- 44 of the 71 declare `spec.effects.writes`. A greedy pick over them finds 20 with no overlapping write glob, so a
  first set of 5 to 10 exists.

**Scope: the launchable pool.** That is what the checks compute: actionable, not the operator's, ready with the spec
required, this task excepted. It is the 71 above plus any row that becomes launchable before the final pull request,
since the checks read the live backlog. The 48 unready rows are out of scope: Morse already holds them, and
DO-MWXCHUS4B5SB gives them spec blocks. A row that becomes launchable after the sweep closes is unswept, which is why
the record carries the commit it swept and why the operator's grant names its tasks with `--only`.

One agent can sweep this pool in one task, because it judges and records and does not rewrite. If the pool has grown
past about 100 rows when the work starts, sweep it in batches of at most 25 rows, one backlog-only pull request per
batch, the record in this file growing with each, and close this task in the last one.

Rows to start from. None is a verdict; read each before citing it:

- NF-MW5S2VVPBE6V is TODO and in the pool, and pull request #1169 ("NF-MW5S2VVPBE6V: Ops DIAGRAMS row and a daily
  model-free diagram check", merge commit 71958909) merged on 2026-11-07. Which of its five criteria still fail was
  not checked at mint.
- RS-MWU26VSLVDHS, T-MWM592452M7Z and T-MWMGMZT4GYLI are in the pool and each body says "Needs a person at the
  machine": an agent writes the scripts, the record's shape and the test, and the operator runs them in a real Ghostty
  window. RS-MWU26VSLVDHS carries an operator decision of 2026-11-26 that it stays TODO with the operator at the
  machine for the run.
- DO-MWXCHUS4B5SB is itself in the pool: 8 points, several pull requests, and it asks the operator questions.

## The six verdicts

Each swept row gets exactly one. The first column is the word the record uses.

| Verdict | When | What the sweep does |
| --- | --- | --- |
| `keep` | The code, command or decision the task names is on `main` as the task says; it has a spec block where the project requires one; at least one non-suite check fails today. A headless worker can do it. | Nothing. The file is not edited. |
| `landed` | Its work merged and the row is still open. | Proves every criterion (below), marks each, closes the row. |
| `obsolete` | The code or decision it assumes has gone, or another task supersedes it. | Routes the proposed decline to the operator. Never WONTFIX. |
| `under-specified` | A thin summary, a criterion with no real check, or every non-suite check passing with no landing to explain it. | A mechanical fix where one exists, after which the verdict is `keep`; otherwise a proposed exclusion. |
| `interactive` | An agent can do it, but only in an interactive session with browser or computer-use tools. | A proposed exclusion. Owner and stream stay as they are. |
| `operator` | It needs the operator: a login, 2FA, account creation, a payment, a physical device such as a real phone or watch, or driving the operator's live desktop. | Routes it to the operator. |

**Landed is proven, never asserted.** The evidence is a commit that is not a mint or a backlog edit, or a merged pull
request, naming the id; every non-suite check run at the sweep's head and exiting as expected; and, for suite-green,
that pull request's `ci-ok` run or the push run on its merge commit, named by run id. Then
`ops/backlog_cli.mjs ac <id> <AC-id>` for each criterion and `ops/backlog_cli.mjs status <id> DONE`. Use `status`,
not `done`: `done` records the closing session's actuals on the task (backlog/README.md), and those would be the
sweep's, not the work's. A row with even one criterion that cannot be proven is not `landed`: it is `keep` with the
unmet criteria named in its evidence, or `under-specified`.

**A decline is the operator's.** `ops/backlog_cli.mjs route <id> product --detail "premise: <what has gone, with the
commit, pull request or task that shows it>"`. The row stays open for the operator to decline or re-point.

**Under-specified is not rewritten here.** Two fixes count as mechanical: a check or path renamed on `main`, put
right from `git log --follow`; and one line in the task saying why a check legitimately passes early (the orbit-mint
skill's case of a docs criterion grepping a line already present). Anything else is left for DO-MWXCHUS4B5SB, which
rewrites every open task, and goes on the exclusion list meanwhile. It is not routed: a missing criterion is never the
operator's to supply (`orbit yolo rules`, rule 3).

**Operator is narrow.** Operator position (2026-11-26), relayed to the minting agent and not a quoted line: needing
eyes or a browser does not by itself make a task the operator's, because agents have Claude in Chrome, Playwright and
computer use. Route with `route <id> ops --detail "access: <what only a person can supply>"`.

Never reword or override an `Operator decision (...)` line. Where one bears on a row's verdict, quote it as the
evidence and let the verdict follow it.

## Before giving any row the interactive verdict

Establish what a headless dispatch can use, per provider, and write it under the record's headless-worker heading
(AC6) before any row is typed `interactive`. Found at mint, each read from the file named; none settles the question:

- docs/PROVIDERS.md does not say whether a headless dispatch has a browser or a computer-use tool. Its launch-site
  table lists `--no-chrome` on SEEDLING, Socrates and design-map distillation only. The headless dispatch rows list
  `-p --output-format stream-json --verbose --session-id` for Claude Code (`providerArgs`, ops/dispatch_headless.mjs)
  and `exec --json --output-last-message` for Codex. Its one statement on browser and computer use is for the Codex
  project-map refresh, where both are disabled.
- templates/capabilities.yaml has a `browser` capability ("Drives a real browser in the session"), provided by the
  route and listed for the Claude routes only. It has none for computer use or a live window.
- Nothing that launches reads `spec.capabilities.required`. Morse's `plan` checks the grant, dependencies, a live
  run, readiness and the hand-out rule; only the shadow compiler (docs/DRAIN.md, "The compiled order") turns a
  required capability into a precondition. So `required: [browser]` on a task keeps no worker off it today.

Where the doc is silent, settle it from the launch code or a recorded run and cite that. If docs/PROVIDERS.md turns
out to be wrong or silent on a fact the sweep relied on, mint that as found work; this task edits only `backlog/`.

## Marking rows that must not be launched

Use what Morse and `orbit drain` already read. Verified in lib/morse/grant.mjs (`authorize`) and ops/hand_out.mjs:

| Means | Who honours it | Used for |
| --- | --- | --- |
| `ops/backlog_cli.mjs route <id> <class> --detail` (the `route` field, owner the operator, stream `needs_operator`, in one write) | Morse refuses the launch; the hand-out rule refuses it (`owned_by_operator`) for a drain and the dispatch guard | `obsolete` (class `product`), `operator` (class `ops`, or `irreversible`) |
| A closed status | Morse and the hand-out rule | `landed` |
| The grant's `--exclude <id>`, which wins over `--only` | Morse only. A drain has no exclusion; its scope is its initiative's members | `interactive`, and `under-specified` rows not fixed |

No field says "an agent's, but not a headless worker's". Setting `stream: needs_operator` alone would hold such a row
from Morse, but it would call the row the operator's, which the operator's position above rules out. Do not invent a
field. The exclusion list is the means, the operator applies it with the grant, and the gap is one finding in the
record. Mint it as found work only if the sweep types more than a handful of rows `interactive`.

## The record

It lives in this file, as DO-MW3FCBP1DSB8 kept its scan in its own task, so every sweep pull request stays
backlog-only. Append these sections below everything here, each under a second-level heading with exactly the name
given (the checks read them by name):

- "Verdicts". First a line beginning "Swept at:" with the full commit swept and the date. Then one table row per
  swept row: `| <ID> | <verdict> | <evidence> | <what the sweep did> |`. The evidence is what was read or run: the
  commit or pull request, the check and its exit, the line of the task or the code. No `|` inside a cell.
- "Proposed exclusions". The ids for the operator's `--exclude`, each with its verdict and one line of reason, and a
  ready-to-paste run of `--exclude <id>` flags.
- "Proposed first grant". A table, `| <ID> | <its effects.writes> | <why it is a good first launch> |`, of 5 to 10
  `keep` rows whose write sets do not overlap, and a ready-to-paste run of `--only <id>` flags. Prefer small,
  low-consequence rows with nothing waiting on the operator.
- "What a headless worker can use". Per provider, with the evidence.
- "Findings". What the sweep learnt that is not a verdict: signals that worked, and the field gap above.

A row the sweep closed, routed or fixed also gets one dated line in its own file, naming this task and the evidence
(AC3 and AC4 look for this task's id there). A `keep` row's file is not touched, which also keeps the sweep out of
DO-MWXCHUS4B5SB's way.

## How to judge a row

Two cheap signals were tried on 2026-11-26, by the session that asked for this task (not re-run at mint), and do not
work. Do not rely on them:

- "The task names a file that does not exist" flagged 35 of 117 rows, almost all because a task names files it will
  create.
- "A commit on `main` names the task id" flagged 19, of which 18 were mint or backlog-edit commits.

What does work needs the row read:

1. Read the file. Check that each path, function, command and test it names as existing is on `main`.
2. `git log --oneline --grep=<id> origin/main -- . ':(exclude)backlog'` and `gh pr list --state merged --search <id>`
   for work that already landed.
3. `node ops/backlog_cli.mjs lint --run-checks <id>`. It skips suite-green and any check that runs the suite, and
   gives each check 10 seconds unless the criterion sets `timeout_s`: run a check it reports as timed out by hand.
   Every check passing means landed or weak checks; step 2 says which.
4. Search `backlog/` and `backlog/archive/` for a task that supersedes or duplicates it.
5. Ask what finishing it needs that a headless worker lacks, against the headless-worker section.

REFRESH (`ops/backlog_refresh.mjs`; docs/OPS-MENU.md, "REFRESH on the built-in backlog") closes only IN_REVIEW rows
with every criterion marked done, and lists as unjudged a row with no summary, no criteria, a criterion with no check
or a dependency it cannot find. It never judges a ready TODO row, so it sees none of this pool's stale rows. Read
`node ops/backlog_refresh.mjs --summary` for its piles and name any closable row in the record for the operator's
REFRESH; do not run its apply, which is the operator's action and lands its own pull request. At mint, `--summary`
failed in a worktree with `ENOBUFS` on `list --json`: if it still does, say so in Findings and carry on.

If DO-MWXCHUS4B5SB's report (docs/research/backlog-spec-review.md) exists when the sweep runs, take its
`fails-first` and `passes-early` results and its close or merge candidates as evidence, and re-check only what has
changed since.

## Rules

- Every pull request is backlog-only: nothing outside `backlog/` changes.
- Change no task's `id`, `origin`, `created`, `actuals`, criteria text or existing `done: true` mark, except the marks
  and status of a `landed` row.
- A row with an open pull request or a live worktree is in flight: record it `keep` with that as the evidence and
  leave its file alone.
- No `orbit morse` command, no grant, no `orbit drain` without `--check`, no dispatch.

Tests that prove it: the six record checks above; `orbit backlog lint`; and tests/scan.test.mjs, which reads the
task files. At mint each check exited 1 with no record, 0 against a well-formed one, and 1 for each defect tried: a
`landed` row still open, an `obsolete` row not routed, an `interactive` row not excluded, an unknown verdict, a pool
row with no verdict, a first grant of three, and a first grant with two overlapping write sets. Each took about 3
seconds, since it loads the whole ledger, so each carries `timeout_s: 60`.

## Related work

Not prerequisites; none must land first.

- DO-MWXCHUS4B5SB reviews and rewrites every open task and reports close or merge candidates without changing a
  status. Trimmed from this task because it does them: rewriting a thin summary, criteria or spec block, the 48
  unready rows, and dependency edges. This task adds what it does not do: closing landed rows, routing, the typed
  headless verdicts, the exclusion list and the first `--only` set.
- T-MW1RBO3DWZX6 reduces REFRESH to a manual audit; T-MWLNU11QVDX4 refuses a spec-kind task minted without a block.
  Neither sweeps.
- T-MWIJUHJ8YQ76 and T-MWIJUH1SR9BO (both DONE) required and hand-wrote spec blocks; DO-MW3FCBP1DSB8 (DONE) is the
  model for a recorded scan with one dated line per changed task.

Agent decision (2026-11-26, yolo): a landed row is closed by the sweep once every criterion is proven by its check and a named CI run, although DO-MWXCHUS4B5SB's reviewing agent changes no status. Why: an open row whose work merged is exactly what Morse would launch again, and a close by passing checks is the rule REFRESH already applies, not a judgment. Alternatives: report landed rows as close candidates only (rejected: they stay launchable until the operator acts on each); route them to the operator (rejected: nothing in them needs a person).

Agent decision (2026-11-26, yolo): the record lives in this task's file, and interactive and unfixed under-specified rows go on a proposed exclusion list. Why: it keeps every sweep pull request backlog-only and uses only means Morse reads today. Alternatives: a report under docs/research/ (rejected: a docs change runs the pre-screen on every batch and DO-MWXCHUS4B5SB already writes one there); a new task field for not-headless work (rejected: the brief asks for an existing mechanism and the exclusion list fits).

## Verdicts

Swept at: 2f86f7a7040a446cb32c69e2310f908980ef9535 (origin/main, merge of #1558), 2026-11-27. The pool is the AC1 query at that commit: 70 rows,
plus DO-MWXM2PGA7UQQ, which this sweep minted. Non-suite checks ran at that head with a 60 s timeout each, three at a
time on a loaded machine; a check that timed out was run again by hand with a 900 s bound and its result is the one
recorded. "Routed" rows are open, owned by the operator through `route`, and carry a dated line naming this task.
Rows in flight (an open pull request or a locked worktree) are `keep` with that as their evidence.

| ID | Verdict | Evidence | What the sweep did |
| --- | --- | --- | --- |
| BF-MVUSUKMEAZY0 | keep | tests/ops-help.test.mjs still asserts ms < 8000; #989 minted it as found work and fixed other files; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| BF-MVUTZYVQIA76 | keep | #992 minted it as found work and fixed the worktree case only; the named LOAD test is absent; checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| BF-MVUYSFWSXNB5 | under-specified | its only non-suite check passes with no landing: the named test 'help PTY teardown ... after the caller kills the driver' (tests/ops-help.test.mjs:432) is from BF-MVRMUA5IV34F (5a6d9996) and passes unchanged, so the check cannot show the fix; #1002 minted this row as found work and fixed the Ops menu sibling only; no mechanical fix applies; checks at the sweep head: AC1 exit 0 (passes), AC2 suite (CI) | proposed exclusion; file not edited (left for DO-MWXCHUS4B5SB) |
| BF-MWG795346J41 | keep | AC1 and AC3 both run all of tests/ops-ui.test.mjs; by hand AC1 exited 1 after 900 s under this machine's concurrent load, the flake the task describes; a weak check (no named regression test) but failing today; checks at the sweep head: AC1 exit 1 (by hand, after a 60 s timeout), AC2 suite (CI), AC3 the same command as AC1 | nothing: file not edited |
| BF-MWITONUOGFG9 | keep | AC1 fails on this machine (codex-cli 0.171.0): the installed client still leaves no trust entry where the test expects; the only commit hit (fb1102cb) names it as found work; checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| BF-MWM0NUGTONU5 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| BF-MWRSQZB0K6SP | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| BF-MWU26XM5KJM5 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| BF-MWUB8O0GFVBJ | keep | released from DEFERRED by #1518; tests/fixed-codex-project-guards.test.mjs absent; checks at the sweep head: AC1 exit 2, AC2 exit 2, AC3 exit 2, AC4 exit 2, AC5 exit 2, AC6 exit 2, AC7 exit 2, AC8 suite (CI) | nothing: file not edited |
| BF-MWX5K3P8YC17 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| BF-MWX8KGJICQJU | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| BF-MWX9MNRAR3RJ | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 2, AC2 timed out at 60 s, AC3 suite (CI) | nothing: file not edited |
| BF-MWXCEF9Z925D | under-specified | its only non-suite check runs all of tests/ops-brainstorm.test.mjs with no named test and passes today (exit 0 by hand in 158 s after a 60 s timeout), while ops/brainstorm.mjs credentialFiles still names no relocated CODEX_HOME login; #1547 minted it as found work and fixed the sibling BF-MWX8OEB5W1VI only; no mechanical fix applies; checks at the sweep head: AC1 exit 0 (passes, by hand), AC2 suite (CI) | proposed exclusion; file not edited (left for DO-MWXCHUS4B5SB) |
| BF-MWXCPRALNLO3 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| BF-MWXKY7Q30N92 | keep | in flight: a locked worktree on feat/bf-mwxky7q30n92-stop-refresh-failing-with-enobufs-when-t; REFRESH --summary still fails with ENOBUFS at the sweep head; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| CH-MWR94V1L9GK4 | operator | the body: upgrade Homebrew Brotli (and the Node it selects) only in an observed quiet window, keeping new Node jobs out; under a Morse grant workers keep launching, so only the operator can hold that window; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | routed ops (access: a quiet window with no Node jobs); one dated line in its file |
| DO-MW1D2UR0XMZP | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| DO-MWX9MNL721LO | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| DO-MWXCHUS4B5SB | keep | in flight: a locked worktree on feat/do-mwxchus4b5sb-review-every-open-backlog-task-specs-cri; docs/research/backlog-spec-review.md absent; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 exit 1, AC6 exit 1, AC7 exit 1, AC8 exit 1, AC9 exit 1, AC10 suite (CI) | nothing: file not edited |
| EN-MW1D2UMZQP9U | keep | AC1 passes early by design (inbox-add already adds the row and exits 0; the criterion is that it still does); AC2 fails: no 'inbox-add warns' in docs/MEMORY.md; checks at the sweep head: AC1 exit 0 (passes), AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| EN-MWEN51TV9MXR | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| EN-MWIJUK8KQQ50 | under-specified | all 15 members DONE; AC2 and AC3 check grep -q '## Evidence' on this file, which matches the check's own command text: the file has no Evidence section, so both pass with nothing done; AC3 also needs an interactive task session as its evidence; no mechanical fix applies; checks at the sweep head: AC1 exit 0 (passes), AC2 exit 0 (passes), AC3 exit 0 (passes), AC4 suite (CI) | proposed exclusion; file not edited (left for DO-MWXCHUS4B5SB) |
| EN-MWN36015LQNW | keep | all 8 members DONE; AC1 fails because this file has no '## Outcome' section, which a headless worker can write; checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| EN-MWSO8TNH9C2U | keep | all 13 members DONE; AC2 and AC3 pass because the drain is landed and tagged; AC1 fails because this file has no '## Outcome' section, which a headless worker can write; checks at the sweep head: AC1 exit 1, AC2 exit 0 (passes), AC3 exit 0 (passes), AC4 suite (CI) | nothing: file not edited |
| EN-MWSZHBCBGL0T | keep | all 25 members DONE; AC2 and AC3 pass because the drain is landed and tagged; AC1 fails because this file has no '## Outcome' section, which a headless worker can write; the worktree chore/mint-drain-en-mwszhbcbgl0t-findings is a mint whose PR #1537 merged; checks at the sweep head: AC1 exit 1, AC2 exit 0 (passes), AC3 exit 0 (passes), AC4 suite (CI) | nothing: file not edited |
| EN-MWX9JP9EST01 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 suite (CI) | nothing: file not edited |
| EN-MWX9MLYYB9C8 | under-specified | every non-suite check passes with no landing: AC1 is a refactor guard over existing tests, and AC2 checks only that the two harness-memory scripts exist and a test file passes (exit 0 by hand in 105 s); the cut it asks for is a review-item measurement that no check proves; no mechanical fix applies; checks at the sweep head: AC1 exit 0 (passes), AC2 exit 0 (passes, by hand), AC3 suite (CI) | proposed exclusion; file not edited (left for DO-MWXCHUS4B5SB) |
| EN-MWX9MM5R4XFD | keep | AC1 passes early by design (existing tests unedited) and AC3 runs the committed measurement script; AC2's named test is absent; checks at the sweep head: AC1 exit 0 (passes), AC2 exit 1, AC3 exit 0 (passes), AC4 suite (CI) | nothing: file not edited |
| EN-MWX9MMD2PPTS | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| EN-MWX9MMLK1GIH | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| EN-MWX9MMSK128U | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| EN-MWX9MND75W7H | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| NF-MVX0V9MXZ89H | operator | the body: the library sits in an operator-local folder on the reading laptop and the design map is built only on its one writing machine (docs/DESIGN-MAP.md, 'Keep one writing machine'); this machine holds the library and only pulls the map, so moving the copyrighted sources to the writing machine and building there needs the operator; checks at the sweep head: AC1 exit 1, AC2 exit 2, AC3 exit 1, AC4 exit 1, AC5 suite (CI) | routed ops (access: the sources and the writing machine); one dated line in its file |
| NF-MVX7Z7BN2APZ | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 suite (CI) | nothing: file not edited |
| NF-MW5S2VVPBE6V | landed | #1169 merged 2026-11-07 (merge 71958909; head ae7cafa9 names the id); its ci-ok run 42337614464 success and the push run 42342231031 on 71958909 success supply suite-green (AC4); checks at the sweep head: AC1 exit 0, AC2 exit 0, AC3 exit 0 (run by hand after a 60 s timeout), AC5 exit 0 | marked AC1 to AC5 done; status DONE; one dated line in its file |
| NF-MWLRX3HQYQ5Z | keep | AC9 passes on any branch with no non-docs diff, by design; docs/research/home-server.md absent; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 exit 1, AC6 exit 1, AC7 exit 1, AC8 exit 2, AC9 exit 0 (passes), AC10 suite (CI) | nothing: file not edited |
| NF-MWU26X3R2TV3 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 2, AC2 exit 2, AC3 exit 2, AC4 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| NF-MWX9MMZDD493 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| RS-MW1GTSV1HZL1 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| RS-MW1GTTRI4WX2 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| RS-MW1GTU568YK7 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| RS-MWKKIC90WN1V | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| RS-MWR94VEEHS5L | operator | AC4 carries a Vercel cask migration and an ICU consumer update through scheduled machine windows; its sibling CH-MWR94V1L9GK4 needs the same quiet window, which only the operator can hold while Morse launches workers; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 suite (CI) | routed ops (access: scheduled quiet windows on the workstation); one dated line in its file |
| RS-MWSO8TE583KH | keep | Operator decision (2026-11-26) in the task answers both questions and hands AC1 and AC2 to an agent; nothing left for the operator; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| RS-MWSZPLI60RGP | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 2, AC2 exit 2, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| RS-MWU26VSLVDHS | operator | Operator decision (2026-11-26) in the task: 'it stays TODO and the prerequisite of EN-MWU26VYHTANH, EN-MWU26WAT7PC8 and EN-MWU26WTU66A8, with the operator at the machine for the run'; the body says 'Needs a person at the machine' to run the scripts in a live Ghostty 1.4 window; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC-SUITE suite (CI) | routed ops (access: the operator at the machine for the live Ghostty run); status stays TODO; one dated line in its file |
| RS-MWWUEGLYNN9L | keep | the xAI key is in the login Keychain and the USD 25 limit is recorded (Operator decisions 2026-11-26); the open worktree is the mint's, whose PRs #1521, #1524 and #1525 merged; a paid live run, so not in the first grant; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 2, AC5 exit 1, AC6 exit 1, AC7 exit 2, AC8 exit 1, AC9 suite (CI) | nothing: file not edited |
| T-MVX0S2Z3WX97 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 exit 1, AC6 suite (CI) | nothing: file not edited |
| T-MVX1DOVHF083 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 2, AC3 exit 2, AC4 exit 1, AC5 exit 1, AC6 exit 1, AC7 suite (CI) | nothing: file not edited |
| T-MVZTP6F5SCN1 | keep | AC3 passes (the name pattern matches existing tests); AC2 and AC4 fail; checks at the sweep head: AC1 timed out at 60 s, AC2 exit 1, AC3 exit 0 (passes), AC4 exit 1, AC5 suite (CI) | nothing: file not edited |
| T-MW0M9CJ9YSMX | obsolete | its cohort is 'the next program' and step 1 waits for the operator to start one; programs retired by Operator decision (2026-11-05) in docs/research/drain-vs-program.md, which says that cohort will not come and the task moves to drains under EN-MW3FCC6X1U3C (TODO); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | routed product with the premise; one dated line in its file |
| T-MW1QPL9D683J | interactive | Operator decision (2026-11-04) in the task: the pane task 'runs in an attended Claude session since Claude Design has no API or Codex surface'; AC6 needs design/handoffs/T-MW1QPL9D683J/HANDOFF.md (absent) from a Claude Design artifact edited in a browser; a headless dispatch has no browser tool (What a headless worker can use); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 timed out at 60 s, AC5 exit 1, AC6 exit 1, AC7 exit 1, AC8 suite (CI) | proposed exclusion; owner and stream unchanged |
| T-MW1RBOD2U316 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 2, AC2 suite (CI) | nothing: file not edited |
| T-MW2B00DOWRNF | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| T-MW2WDMVWCOUE | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 2, AC3 exit 2, AC4 exit 2, AC5 exit 2, AC6 exit 1, AC-SUITE suite (CI) | nothing: file not edited |
| T-MW30UA9DTRKH | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| T-MW30UALEB0FT | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 exit 1, AC6 suite (CI) | nothing: file not edited |
| T-MWBBK6AX3F91 | under-specified | AC1 and AC2 run tests/ci-workflow.test.mjs and tests/ci-prescreen.test.mjs, which pass today (exit 0 by hand) while .github/workflows/test.yml still pins ubuntu-24.04 (lines 226 and 265 to 273), so neither check can show the move; no mechanical fix applies; checks at the sweep head: AC1 exit 0 (passes, by hand), AC2 exit 0 (passes, by hand), AC3 suite (CI) | proposed exclusion; file not edited (left for DO-MWXCHUS4B5SB) |
| T-MWEN53A00OFP | keep | templates/kinds/ops-view.md:34 still says CI's Linux runner has no zsh; checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| T-MWLJZGUDCMSB | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| T-MWLNU11QVDX4 | keep | AC1 runs two whole test files and passes today, a weak check; AC2 fails (FOUND_WORK_STEP and chain/briefs/AGENT.md do not say spec block); no landing names it; checks at the sweep head: AC1 exit 0 (passes), AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| T-MWLQQKKD55W0 | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 2, AC2 exit 2, AC3 exit 2, AC4 exit 2, AC5 suite (CI) | nothing: file not edited |
| T-MWM592452M7Z | operator | the body: 'Needs a person at the machine: AC1's run opens a real Ghostty 1.4 window on macOS and reads what it shows, which no headless run or CI runner can do'; AC1 drives the operator's live desktop; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | routed ops (access: the operator at the machine for the live Ghostty run); one dated line in its file |
| T-MWM6DSM1GN7T | keep | no commit outside backlog/ and no merged PR does its work (git log --grep, gh pr list --search); checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| T-MWMGMZT4GYLI | operator | the body: 'Needs a person at the machine: AC1's run pulls the quick terminal down in a real Ghostty 1.4 on macOS and reads what it shows'; it drives the operator's live desktop; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 suite (CI) | routed ops (access: the operator at the machine for the live Ghostty run); one dated line in its file |
| T-MWWVV5HTASQB | keep | in flight: a locked worktree on feat/t-mwwvv5htasqb-run-a-batch-unit-on-antigravity; checks at the sweep head: AC1 exit 2, AC2 exit 1, AC3 suite (CI) | nothing: file not edited |
| T-MWWVV5ZCPMIV | keep | in flight: open PR #1554 and a locked worktree; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC4 exit 1, AC3 suite (CI) | nothing: file not edited |
| T-MWX86ROYAX6G | keep | in flight: open PR #1557 and a locked worktree; checks at the sweep head: AC1 exit 1, AC2 exit 1, AC3 exit 1, AC4 exit 1, AC5 exit 1, AC6 suite (CI) | nothing: file not edited |
| T-MWX8IWO8PD3F | keep | ops/tab_status.mjs:349 still counts any error but EPERM as ended; #1540 (BF-MWX7RWSP7HPK) minted it and fixed only the worktree lock; checks at the sweep head: AC1 exit 1, AC2 suite (CI) | nothing: file not edited |
| T-MWXIG6T3TR3C | keep | in flight: a locked worktree on feat/t-mwxig6t3tr3c-requalify-the-antigravity-adapter-on-agy; checks at the sweep head: AC1 exit 1, AC2 exit 0 (passes), AC3 exit 1, AC4 suite (CI) | nothing: file not edited |
| DO-MWXM2PGA7UQQ | keep | minted by this sweep as found work (docs/PROVIDERS.md silent on headless browser and computer use); lint --run-checks reports no early pass | nothing: file not edited |

## Proposed exclusions

Each id below is for the operator's `--exclude` on the grant. A drain has no exclusion list; its scope is its
initiative's members.

- BF-MVUYSFWSXNB5 (under-specified): its only non-suite check runs an existing test that passes without the fix.
- EN-MWIJUK8KQQ50 (under-specified): AC2 and AC3 grep a heading that their own command text supplies, so they pass with nothing done.
- T-MW1QPL9D683J (interactive): AC6 needs a Claude Design handoff made in an attended session with a browser, which a headless dispatch lacks.
- BF-MWXCEF9Z925D (under-specified): its only non-suite check runs a whole test file that passes today without the fix.
- EN-MWX9MLYYB9C8 (under-specified): every non-suite check passes today; the memory cut it asks for is proven by no check.
- T-MWBBK6AX3F91 (under-specified): its checks pass while the workflow still pins ubuntu-24.04.

Ready to paste:

```
--exclude BF-MVUYSFWSXNB5 --exclude EN-MWIJUK8KQQ50 --exclude T-MW1QPL9D683J --exclude BF-MWXCEF9Z925D --exclude EN-MWX9MLYYB9C8 --exclude T-MWBBK6AX3F91
```

## Proposed first grant

Eight `keep` rows, each small (1 or 2 points), `consequence: low` where it declares one, with nothing waiting on the
operator, no open pull request or worktree, and write sets that overlap neither each other (`globsOverlap`,
ops/plan_compile.mjs) nor an in-flight row's.

| ID | effects.writes | Why it is a good first launch |
| --- | --- | --- |
| BF-MWU26XM5KJM5 | ops/ops_menu.zsh, tests/ops-ui.test.mjs | 1 point; one zsh function and one named test; AC1 fails today (the named test is absent) |
| BF-MWX8KGJICQJU | lib/router/children.mjs, lib/router/request.mjs, ops/router.mjs, tests/router-request.test.mjs | 2 points; input validation with two named tests, both absent today; touches no file the open Router PR #1557 writes |
| BF-MWXCPRALNLO3 | ops/seedling_land.mjs, tests/seedling-land.test.mjs | 2 points; one module and its test, the host lander testable alone; AC1 fails today |
| EN-MWX9MMD2PPTS | lib/morse/schedule.mjs, ops/morse.mjs, tests/morse-schedule.test.mjs, docs/MORSE.md | 2 points; measured cause and a named fixture test; cuts the Morse host's own load before the grant widens |
| EN-MWX9MND75W7H | ops/keep_awake.mjs, ops/keep_awake_view.mjs, tests/ops-keep-awake.test.mjs, tests/keep-awake.test.mjs, docs/OPS-MENU.md | 2 points; a display change over fixture observations; AC1 and AC2 fail today |
| DO-MWX9MNL721LO | docs/ADAPTER.md | 1 point; one docs passage, its claim paired with ops/load.mjs |
| BF-MWRSQZB0K6SP | tests/ops-brainstorm.test.mjs | 2 points; test-only isolation fix; AC1 fails today under NO_COLOR plus FORCE_COLOR |
| EN-MWX9MMSK128U | claude/statusline-throttled.sh, tests/session-record.test.mjs, changelog.d/*.md | 2 points; one script and a stub-driven test, ShellCheck in its check |

Ready to paste:

```
--only BF-MWU26XM5KJM5 --only BF-MWX8KGJICQJU --only BF-MWXCPRALNLO3 --only EN-MWX9MMD2PPTS --only EN-MWX9MND75W7H --only DO-MWX9MNL721LO --only BF-MWRSQZB0K6SP --only EN-MWX9MMSK128U
```

## What a headless worker can use

Morse launches through `ops/dispatch_headless.mjs` (`providerArgs`), for claude, codex, mirror and antigravity.
docs/PROVIDERS.md does not say whether that dispatch has a browser or computer-use tool: its launch-site table lists
`--no-chrome` only for SEEDLING, Socrates and design-map distillation, and its one statement on browser and computer
use is the Codex project-map refresh's, where both are disabled. The sweep settled it from recorded runs in this
machine's dispatch state folder (the main checkout's `.orbit/dispatch/`, 242 runs), read 2026-11-27, and minted
DO-MWXM2PGA7UQQ to write the answer into docs/PROVIDERS.md.

- **claude**: no browser, no computer use. Observed: 74 headless runs (Claude Code 2.1.308 to 2.1.311, 2026-10-29 to
  2026-11-26); the `init` event's `tools` list of every one has no Claude in Chrome, computer-use or Playwright tool.
  Their MCP servers were context7, design-map, a read-only database and claude.ai connectors (documents, Drive,
  Refero, a legislation lookup). `providerArgs` passes `-p --output-format stream-json --verbose --session-id` and
  neither `--chrome` nor `--no-chrome`, so the Chrome extension's tools are simply not loaded in print mode here.
- **codex**: no browser or computer use observed; a headless browser is possible on an unrouted run. Observed: 163
  headless runs; every completed `mcp_tool_call` went to `design-map` (141) or `codex_apps` (319: GitHub and Refero),
  none to a browser or computer-use tool. The operator's user-level Codex config declares a Playwright MCP server,
  which an unrouted run (the operator's home) would load; a routed run uses the Router's worker home, whose
  config.toml declares no MCP server (78 of the 163 runs were routed). The headless dispatch does not disable Codex's
  `computer_use` or `browser_use` features, as Orbit's isolated launches do (ops/brainstorm.mjs `CODEX_DISABLE`). No
  run drove the operator's desktop.
- **mirror**: no browser, no computer use. docs/PROVIDERS.md ("Mirror native adapter"): `exec` loads no extensions,
  web tools need keys Orbit does not provision, and the isolated executor's allowlist is the seven workspace file and
  shell tools. Observed: 5 headless runs (2026-10-30); their records keep no tool list, so they add nothing either way.
- **antigravity**: reports a browser tool; not verified. No Orbit dispatch of it is recorded. The adapter's fixtures,
  taken from live `agy 1.5.17` runs on 2026-11-26 (docs/PROVIDERS.md, "Antigravity adapter";
  tests/fixtures/antigravity/success.ndjson), list `browser_click_element` among `init.tools`. Whether it drives a
  real browser headless, and on whose display, is unobserved. `orbit drain --provider antigravity` is refused
  (T-MWX793HHP68E).

So no provider gives a Morse-launched worker a browser it is known to be able to use, and none has a computer-use tool
over the operator's desktop. A row that needs either is `interactive` (an agent in an interactive session with Claude
in Chrome, Playwright or computer use can do it) unless it needs the operator's own live desktop, a login or a
second machine, which makes it `operator`. One row, T-MW1QPL9D683J, rests on this.

## Findings

- **Signals that worked.** Running every non-suite check at one head (205 checks over 70 rows) and reading only the
  rows where none fails found every non-keep verdict but the routed ones: one landing (NF-MW5S2VVPBE6V) and
  five under-specified rows. Two of those are checks that run a whole test file with no named test and so pass before
  the fix (BF-MWXCEF9Z925D, T-MWBBK6AX3F91); BF-MWG795346J41 has the same shape and fails today only under load. `gh pr list --state all --search <id>` beat
  `git log --grep`: it showed in-flight PRs and that #989, #992, #1002 and #1540 had minted their rows as found work,
  not done them. Reading the body for "Needs a person", "operator at the machine" and machine-window words found the
  routed rows; no check result shows those.
- **Signals that misled.** A check that fails for a missing file is the normal shape of a task that creates the file
  (59 such failures, all expected). A title match on a merged PR is not a landing: #1002's title is
  BF-MVUYSFWSXNB5's own, for its Ops-menu sibling.
- **A self-satisfying check.** `grep -q '## Evidence' <its own task file>` matches the check's command text inside
  the file, so it passes with no section written (EN-MWIJUK8KQQ50 AC2 and AC3). A heading grep should anchor on `^##`.
  Left for DO-MWXCHUS4B5SB with the row excluded meanwhile.
- **Initiatives whose members are all done are launchable.** EN-MWN36015LQNW, EN-MWSO8TNH9C2U and EN-MWSZHBCBGL0T
  each wait only on an '## Outcome' section a worker writes, so a grant launches a model run for a bookkeeping close.
  They are `keep`, not landed, because AC1 needs that section. They are cheap launches but not in the first grant,
  whose rows each fix something.
- **The field gap.** No task field says "an agent's, but not a headless worker's". `stream: needs_operator` would hold
  such a row from Morse but call it the operator's, which the operator's position rules out; and nothing that
  launches reads `spec.capabilities.required` (only the shadow compiler does), so `required: [browser]` keeps no worker
  off a row. The grant's `--exclude` is the only means, and a drain has none. The sweep typed one row `interactive`,
  under the handful that would justify minting the gap as found work.
- **REFRESH.** `node ops/backlog_refresh.mjs --summary` still fails in a worktree at the sweep head:
  `spawnSync .../ops/backlog_cli.mjs ENOBUFS` on `list --json`. BF-MWXKY7Q30N92 (in flight) fixes it. Its piles could
  not be read, so no closable row is named for the operator's REFRESH.
- **Machine-change rows.** CH-MWR94V1L9GK4 and RS-MWR94VEEHS5L change the workstation's Homebrew toolchain in a quiet
  window with no Node jobs. An endless grant keeps launching Node jobs, so only the operator can hold that window;
  they are routed `ops` with that as the access.

Agent decision (2026-11-27, yolo): the Homebrew rows CH-MWR94V1L9GK4 and RS-MWR94VEEHS5L are typed operator and routed ops with a quiet window as the access. Why: each changes the toolchain every running session uses, only in a window with no Node jobs, and an endless Morse grant keeps launching them, so only the operator can supply the window. Alternatives: keep (rejected: a launched worker would upgrade Node under live workers or wait forever); route irreversible (rejected: Homebrew changes can be rolled back, so the step is not irreversible as yolo means it).

Agent decision (2026-11-27, yolo): the two Ghostty live-qualification rows without an operator decision, T-MWM592452M7Z and T-MWMGMZT4GYLI, are typed operator like RS-MWU26VSLVDHS rather than interactive. Why: each opens and reads a live Ghostty window on the operator's own desktop, which the brief lists as the operator's; their bodies say they need a person at the machine. Alternatives: interactive (rejected: computer use there would drive the operator's live desktop); keep (rejected: no headless worker has a window to read).
