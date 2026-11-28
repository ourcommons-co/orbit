[Documentation index](../README.md)

# Review every open backlog task

This is the execution plan for DO-MWXCHUS4B5SB. One agent reviews all open tasks, including docs,
research and ops-view work, in successive pull requests. The plan lands before task edits; the final
report and this task's proposed closure land last. No tranche tasks or replacement initiative are created.
This plan prescribes review work; it does not claim that the backlog has already been reviewed.

## Inventory

The starting checkout is `04ca2f4fdc6691a61eebfe02500793e7143bd975` (2026-11-26). Its inventory,
including this review task, has 164 open tasks, 74 readiness failures, 112 absent specs and 179 outgoing
dependency edges, 37 to open tasks. These are measured counts, not completion targets: tasks can arrive,
close or change while the review runs. The source is the saved `.orbit/backlog-spec-review/baseline.json`,
produced with the imports and calls below. The task's older b65e1d23 count excludes this review task;
these newer counts include it and are a separate snapshot, not an assertion that membership stayed fixed.
Preserve the initial inventory and regenerate a current one before
each publication and at the final sweep.

From the worktree root, import `backlogOf`, `ledger` and `parseTask` from `ops/backlog_cli.mjs`,
`readiness` from `ops/readiness.mjs`, and `specErrors` and `specVerdict` from `ops/task-spec.mjs`.
For every `ledger(backlogOf()).rows` entry record its id, file, status, kind, title, points, owner, stream,
criteria, spec, dependencies and all three verdicts. Call `readiness(row, {requireSpec: true})` and
`specVerdict(row, {requireSpec: true})`; call `specErrors(row)` separately because lint and readiness
answer different questions. Retain `ledger().all` or `statusOf` to resolve closed dependencies.
Count absent spec blocks independently of readiness: optional-spec kinds still need a block in this review.
Flag missing inputs, outputs, writes, capability lists, tier hints, complexity and consequence separately.

Also capture these existing commands, without substituting readiness for eligibility:

```sh
bin/orbit backlog kind --untagged --json
bin/orbit backlog blockers --json
bin/orbit backlog unblockers --json
bin/orbit backlog map --json
bin/orbit status --json
```

The working store is `.orbit/backlog-spec-review/` in this worktree (ignored by Git). `baseline.json`
contains the initial rows, verdicts and edges; `preservation.json` contains parsed immutable fields,
criterion ids with done marks, original bodies and exact operator-decision lines. Current inventory files
are separate snapshots, never overwrites of the baseline. Maintain `ledger.jsonl` with one record per
review event and `cursor.json` naming the current phase, next ids, landed PRs/SHAs, unresolved questions
and evidence paths. Each task record names the source commit and file hash, evidence read, maps queried,
changes, per-criterion results, edge decisions, routing rationale and publication status. Keep raw check
output under `checks/<id>/` and map results under `maps/<id>/` (created as review proceeds).

At each phase boundary copy this store into the current dispatch run's `backlog-spec-review/` directory
under `$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/`, and name it in the run status message. This
survives context loss and preserves evidence outside the worktree. A continuation reads the cursor and
checks its commits against Git before resuming. Each backlog-only PR body carries the reviewed rows,
edge dispositions and map record for its own files, providing a remote handover even if local state is
lost. The final report consolidates the durable ledger; unreviewed rows are never called reviewed.

## Per-task procedure

1. Read the complete task, kind template, decisions, DEFERRED trigger and existing done marks. Snapshot
   immutable fields before editing. Check `orbit status --json` and task/branch associations for a live
   worktree or open PR. Also inspect batch claims and program reservations using the readers in `ops/batch_claims.mjs`
   and `ops/program_claims.mjs`, following REFRESH's `scanLive` treatment of unreadable state.
   Put held tasks at the end, excluding this review's own task from its own ordinary in-flight exemption.
   Recheck all holds immediately before editing and publishing. Unreadable hold state stops edits to
   affected tasks; a persistent access barrier routes this review task, not an invented exemption for
   every backlog item. Report actual surviving reservations with their run/program evidence.
2. Read the referenced code and tests. Use `rg --files`, `rg -n` and `git show` to verify every named path,
   function and test name. Read the assertions, not just the test title. Record file and line plus commit
   evidence for the actual problem and the intended observable outcome. For a new path or test, say
   explicitly that this task creates it and describe its fixture, stimulus and asserted result.
3. Query project history first, then the design map in the task's domain, using Map queries below. Apply
   only entries whose applicability matches; historical map advice never overrides current instructions
   or code. Search both `backlog/` and `backlog/archive/` for related ids, titles and symbols, and search
   `git log --all -- <paths>` and `git log --all --grep=<terms>` for fixes, supersession and duplicates.
   Confirm any candidate commit actually contains the behavior, rather than inferring from its title.
4. Rewrite the summary, criteria and full spec using the rubric. Preserve useful detail rather than
   replacing each task with a generic template. Use `bin/orbit backlog kind <id> <kind>` for a missing
   kind; replace its starter placeholders immediately. Record justified title, type and point changes.
   Do not implement the task, alter templates or change the Router. REFRESH's advisory drafting and
   cycle/closing-row checks in `ops/backlog_refresh.mjs` and `ops/refresh_propose.mjs` are useful patterns;
   do not invoke its apply/close flow, which would violate this review's status-preservation rule.
5. Audit prerequisites and write overlaps, including reverse consumers of changed outputs. Add `from`
   only for an actual producer in `depends_on`. Reconsider routing after the final write set is known.
6. Inspect each check command before execution: it must be local or authorized read-only inspection,
   not a deployment, lifecycle action, dispatch, real message, migration or destructive operation.
   Replace an unsafe check with an observable safe verification contract; do not run it for the audit.
   Run `bin/orbit backlog lint`, `bin/orbit backlog ready <id>` and
   `bin/orbit backlog lint --run-checks <id>`. Save commands, revision, exit status and full output.
7. Inspect every `check already passes` warning. Strengthen a check which misses the promised behavior.
   A legitimate preservation check, already-shipped prerequisite or explicit review item can pass early;
   record the precise criterion and reason in both task and ledger. A stale premise is a close/merge
   candidate with evidence, never a status change. Execute every non-suite command used as fails-first
   evidence directly with captured stdout, stderr and exit status under its stated timeout. This is
   mandatory because the lint wrapper discards child output. Distinguish an expected missing behavior
   from syntax, missing tooling or environment failure. Store the command and SHA beside its output.
8. Record the verdict, invariant comparison, map entries, dependency reasons and publication batch in
   the working ledger before moving to the next task. If source hashes changed, redo the affected review.

`lint --run-checks` skips suite-green and recognized full-suite invocations; its exit code is not a
behavior verdict. It reports already-passing checks and timeouts, while other failures can be silent.
A `fails-first` ledger label therefore requires a reviewed failure attributable to the missing outcome,
not merely a zero-warning lint run. A future test's absence is a structural failure and must be described
as such; assert the file exists before `node --test`, since a missing literal test operand can be skipped.
Do not invent a failing assertion without specifying the regression fixture it must eventually exercise.
Timeouts, missing access and tooling errors remain unresolved evidence, not fails-first proof. Retryable
checks keep the review incomplete while their cause is diagnosed; they cannot enter the final report as
completed reviews. A persistent credential barrier uses a real access route. A tool defect is found work,
with this review left incomplete when it prevents evidence collection. Do not invent an operator question
or put ordinary unfinished work in an exemption section just to satisfy AC7.

## Rubric

Each reviewed task must meet these concrete rules, drawn from `templates/kinds/`,
`plugin/skills/orbit-mint/SKILL.md`, `docs/TEMPLATES.md` and the applied map entries below:

- The opening summary states the observed problem or desired behavior, its consequence for a user or
  agent, scope boundaries and what completion looks like. Cite a verified file/line, commit, PR or run.
  Research states the question, method, comparison and decision it will support, not a predetermined result.
- Every criterion has a unique id and observable outcome. All required kind tags have checked coverage,
  including suite-green. A check must distinguish absence of the promised behavior from its presence.
  Existing broad green test files do not prove a new behavior; name the missing regression and its fixture.
  Preserve prior done criteria by id and text and add new criteria when their original assertion is inadequate.
- A heading-only grep is explicitly a **Review item**: its text says substance is reviewed in the PR and
  the command establishes only structure. Pair factual documentation claims with checks of the source
  they describe. Proposed interfaces are marked **proposed**, not passed off as shipped commands.
- Every non-suite criterion is mapped by at least one typed spec output. Every output names real criterion
  ids and identifies the artifact or contract that demonstrates them. Suite-green retains its existing
  command and is discharged through final-head CI, not a local full-suite run.
- Every task, regardless of kind, has nonempty inputs, outputs and `effects.writes`, an explicit
  `capabilities.required` list and all three routing fields. Empty capability lists are legitimate when no
  catalogue capability is needed; do not invent capabilities. `effects.changes` uses catalogue surface ids.
- Each input path and write path exists at the recorded revision, or the body explicitly marks it as to be
  created. Expand globs against tracked paths, explain their boundary and list planned new matches.
  Interface inputs name an existing command or an explicitly proposed prerequisite contract. For a future
  artifact from another task, use `from` and explain where its producer promises it.
- Put the observable first: `lib/router/characterization.mjs` keeps only the first 12 non-suite criteria,
  600 characters per criterion text and 500 per command. Keep those entries representative and concise;
  never remove necessary acceptance criteria just to fit the characterization window.
- Compare `id`, `origin`, `created`, `actuals`, status, existing done marks and exact operator-decision
  lines against the snapshot. Keep DEFERRED triggers verbatim. AC8 checks only part of this invariant;
  manually or mechanically verify the remaining fields and criterion identities as well.

A review passes only after both structural checks and the criterion-to-behavior review succeed. The
report's `passes-early` label includes mixed tasks with any justified early pass and names its criteria;
`fails-first` means all executable non-suite checks are appropriately failing. Exempt tasks have explicit
unreviewed/unresolved records rather than a fabricated verdict. Readiness alone is never called completion.

## Routing fields

Read the consumers before choosing values: `lib/router/characterization.mjs`,
`lib/router/eligibility.mjs`, `lib/router/launch-log.mjs`, `.orbit/config.json` and
`templates/capabilities.yaml`. Record the chosen values and their file/surface evidence in each task.
No new model field or Router change is part of this work.

Agent decision (2026-11-26, yolo): Interpret the task's plural severity lists to include high and medium for this review's consequence rule. Why: this preserves the explicit requested conservative boundary while distinguishing authoring policy from runtime severity. Alternatives: match only the high list (rejected: silently narrows the task's stated rule); leave medium-path consequence unspecified (rejected: avoids a code-grounded field this review must supply).

`task.spec.complexity` is used when launch context supplies no recognized complexity. Use `ordinary` for
bounded implementation with known interfaces and independently checkable outputs; `complex` for coupled
contracts, cross-component state or consequential design uncertainty; `consequential` when the work's
risk itself warrants the highest class. Use `small` only for a genuinely bounded local fix whose actual
spec satisfies `offlineSmallTask`, not as a synonym for few points or short prose.

The small contract requires low consequence, capabilities contained within `node-tests`, `shell-zsh`
and `macos-only`, a nonempty write set accepted by the plain-path check, independently checked criteria
and reversible worktree isolation. Every non-suite command must be a plain
`node --test tests/<file>.test.mjs` invocation (multiple named test operands are supported), without
shell operators or parent traversals. The function also accepts certain simple globs in write paths;
this review prefers concrete existing paths. A future test needing a `test -f` guard does not fit this
contract. Otherwise choose ordinary or complex and keep the stronger check.

`consequence` is low or high. High raises characterization to consequential regardless of the declared
complexity. As this review's conservative authoring rule, any write matching either the **high or medium**
`router.severity` list gets high consequence. This is not a claim that the pre-launch Router reads diff
severity: its source explicitly does not. Expand write globs and consider proposed new files against
both lists; if the write boundary cannot be determined, record the unresolved field rather than guessing.
Work outside these lists can still be high when its authority or irreversible effect requires it.

Use `effects.changes` for actual affected contracts from the capability catalogue. A control surface
(`config-schema`, `plugin-hook`, `ci-workflow`, `backlog-schema`) gets at least complex declared complexity
under this rubric. The runtime's control-surface inference is narrower: it acts only on a complete task
with unknown complexity and no higher consequence floor. Do not depend on inference to correct a weak
explicit value. Editing task content alone does not change the backlog schema.

The deterministic hint rule is:

| Consequence and complexity | `capabilities.tier_hint` |
| --- | --- |
| low and small, with the small contract verified | cheap |
| low and ordinary | standard |
| high, or complex, or consequential | frontier |

The hint is recorded by `lib/router/launch-log.mjs`; it selects no route yet. Capabilities describe tools
needed by the task's implementation and validation, not tools this review happened to use. Points do not
select complexity. Keep a short rationale referring to the concrete write set and verification boundary.

## Dependency edges

Audit all baseline edges, including the 142 to closed tasks, and all edges introduced since the snapshot.
For each open pair apply SDAE-14-DEPENDENCY_TEST_QUESTION: **can the later task be tested correctly without
the earlier one existing?** Keep or add an edge only when the answer is no; name the missing interface,
artifact or decision and the dependent criterion. Shared topic, initiative membership and convenient
scheduling are insufficient reasons. Record a removed edge with its old reason and why testing is now
independent. Keep closed-task edges as history and possible `from` anchors; DONE prerequisites are satisfied.
For WONTFIX, inspect the rejection and dependent premise explicitly: `ops/backlog_map.mjs` includes
non-DONE dependencies in `waits_on`, so closed does not always mean dispatch-satisfied. Retain the edge
as required by this task, report the affected premise and wait, and leave any status decision to the
operator. Historical closure does not prove the promised artifact exists.

Find missing edges using three independent passes over all open tasks:

1. Join inputs to other tasks' outputs by exact ref and by verified semantic artifact/contract identity,
   resolving globs and renamed paths. Confirm the current artifact cannot already supply the contract;
   then add the real producer edge and `from`. A filename match alone is a candidate, not proof.
2. Extract task ids from bodies and `blocked_reason`. Read the surrounding prose to distinguish a
   prerequisite from related work, supersession or an example. Apply the same testability question.
3. Compare expanded `effects.writes`, including proposed paths and overlapping globs. Record shared
   files and a recommended ordering in the report; overlap alone never creates a dependency.

After every dependency edit run `bin/orbit backlog map --json` and `bin/orbit backlog lint`; inspect
unknown ids and cycles. Do not hide a cycle by dropping a real prerequisite: resolve its contract or
record the one operator decision needed. Do not edit archived or closed task files.

The final report has `## Dependency edges`, with one line per final open pair:
`<ID> depends on <ID>: kept|added: <artifact/criterion reason>`. Follow with removed edges and reasons,
then write-set overlaps and recommended order. Preserve the baseline-to-final comparison in the working
ledger, including tasks closed by other agents while this review was running.

## Map queries

For every CLI search in this session set
`ORBIT_DESIGN_MAP_SESSION=e9cd099a-5605-47a5-ac1d-0404b3f825c7`. Start each task with one or two project
queries about its named files and prior decisions/incidents, then one directive-shaped query per relevant
design domain. Use `bin/orbit design-map search --map project --hybrid --rerank <terms>` first and
`bin/orbit design-map search --map all --hybrid --rerank <terms>` for combined retrieval; use `--domain`
when narrowing to a routed domain. Preserve query text, source, returned entry code and applicability.
Read at most two fitting entries per domain and four across both maps for a task. Stop after the planned
queries: no result means `none found`; unavailable retrieval is recorded as unavailable, never successful.

The plan's project query was "backlog task spec readiness criteria prior decisions incidents". Its combined
query was "Prefer observable success criteria and true prerequisite dependencies for complete executable
task specifications". Four fitting entries were read and applied:

- PH970A24847B7714D261C7-S1-BACKLOG_TASK_TEMPLATE_COVERAGE: required tags need behavior-sensitive checks;
  this shapes the rubric's per-criterion review.
- PH89922C2CF0E9B6762BFE-S1-KEEP_LINT_PERMISSIVE_READINESS: keep draft lint and readiness distinct;
  this shapes the inventory and prevents calling lint success dispatch readiness.
- MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA: explicit behavior, constraints and success criteria;
  this shapes the summary, scope and evidence requirements without splitting this assigned task.
- SDAE-14-DEPENDENCY_TEST_QUESTION: testability, rather than topic overlap, establishes prerequisites.

Mint-time seed codes, including SDAE-16-SMALL_COMPLETE_TASK_FORMAT and
MSEC-S001-DEPENDENCY_ORDERED_DECOMPOSITION, are search starting points, not evidence that this run read
or applied those entries. Current code and repository rules take precedence over historical map entries.

Each changed task's ledger records the entries that actually shaped it. Each PR body includes the required
plain Markdown `## Design map` section containing only Domains, Queries and verdict lines. Save the whole
body to a file and run `bin/orbit design-map check-pr --body-file <file> --format-only` before creating or
editing the PR. Also run the full `bin/orbit design-map check-pr --body-file <file>` validation before
publication; resolve failures or record actual retrieval unavailability under the repository's rules.

## Order of work

Land this plan and its docs index link first, after both critiques. Do not mark AC1 in the task file before
the plan lands: the explicit no-task-edit boundary takes precedence over routine immediate progress marks.
Once landed, mark AC1 locally and include that task-file change in a backlog-only batch, counting it
against the 20-file cap. Keep suite-green unset. Never publish a mark-only PR.

Among eligible tasks, review readiness-held tasks first, ordered by the impact returned by
`bin/orbit backlog unblockers --json` (stable id order breaks ties). Then review ready tasks without a
block, then other tasks, with DEFERRED last. Put in-flight tasks after the normal sequence and recheck
them at the final sweep. This ordering schedules review, not implementation dispatch.

Use at most 20 task files per rewrite PR, and only paths under `backlog/`. Review one batch completely,
validate preservation/readiness/check evidence and publish its ledger in the body before advancing. Do not
sneak report edits into those PRs. Keep one PR in flight for these dependent batches: wait for actual
landing before starting the next batch's task edits. Work only in the assigned worktree; after landing,
fetch and start the next uniquely named branch from `origin/main` in that worktree, carrying ignored
working state forward. Never switch into another session's worktree or edit the installed checkout.

Before every push reread `.orbit/pack.md` and `bin/orbit inbox read`. Follow AGENTS.md and the active YOLO
rules for commits, publication, merge and retry limits. Run `bin/orbit test affected` while working and after
the final edit; run only its listed test files with `node --test <files>`, never bare `node --test` or the
local full suite. Run local non-suite checks. Record final PR head SHA, ci-ok run id/result and each CI
attempt/cause in the body, replacing superseded evidence without an evidence-only commit.

Reinventory before the final PR, including newly minted tasks. Compare landed task hashes to reviewed
hashes and re-review changed tasks. Still-active tasks are untouched and listed with branch/PR evidence
under `## In flight, left alone`. Fields needing an actual operator decision are routed with the backlog
CLI's route command and a single precise blocking question; headless does not wait or invent an answer.
This follows the launch's specific headless instruction over the general Morse-ask text: it prevents a
question from leaving an unattended session waiting. `route` changes owner to the configured operator
and stream to `needs_operator` as well as adding the route reason; record all three fields in the ledger,
preserve status, and count the edited task file against that batch's 20-file limit. No routing edit happens
before the plan lands. If a guard stops even the plan phase, routing this review task is a required
exception: keep the plan unlanded and record the blocker, never publish a supposedly complete plan.
Record only real operator answers as `Operator decision` lines. Ordinary reversible authoring choices
follow YOLO and are recorded as agent decisions with rejected alternatives, not routed as questions.

The plan and report use `[Documentation index](../README.md)` because they live one directory below
`docs/`; the literal `README.md` target in the task would point to a nonexistent sibling. The local
Markdown-target test demonstrated this; preserving the intended index navigation requires the parent path.
The final `docs/research/backlog-spec-review.md` opens with that Documentation index line and is linked
from `docs/README.md`. Its sections are `## Ledger`, `## Dependency edges`, `## Map entries applied`,
`## Close or merge candidates`, `## In flight, left alone` and `## Needs the operator`. Every open id has
a ledger row, including exemptions; completed reviews state changed fields and fails-first/passes-early
with reasons also in the task. Close/merge candidates cite commits, PRs or duplicate tasks without changing
status. Every exemption names evidence or the one unanswered question. No exemption is created merely
because review is unfinished. Run AC1–AC9 and strengthened preservation checks against the pre-plan base.
Cross-check the final ledger by parsing its first id column into an exact id-to-row map: require one
unique row for every final open id and a verdict in that same row. The substring AC2/AC7 checks alone
could otherwise be satisfied by another task's mention. This review supplies only the spec-migration
clause of T-MW4MLM7320C3; it does not establish that task's concurrency/state-integrity trigger.
Only this assigned review task may be proposed DONE in the final report PR; all other statuses stay as read.
The final head's ci-ok supplies the required CI evidence; do not claim a PR pre-screen ran the whole suite.

Found runtime or tooling defects are separate from rewrite batches, not tranche tasks: search for an
existing task first, then mint genuinely new found work through the configured backlog CLI under the
active YOLO grant. Fill its kind, summary, criteria, spec and points, preserve its stamped origin, list its
id/title under Found work in the same PR and count it against the 20-file limit. Do not repair the runtime
here. A discovery during the plan-only phase stays in the working ledger until the plan has landed;
a blocking guard is routed as above. New found tasks enter the final review inventory too.

Measure the first small batch's elapsed review time, operator routes and re-review count in the cursor.
Use that evidence to improve bookkeeping, without dropping mandatory map, code, dependency or criterion
reviews or inventing new tranche tasks. A change to the agreed substantive procedure requires a visible
plan amendment before dependent work; efficiency alone is not grounds for silently weakening the review.

## Socrates critique

Before landing, run two independent critique turns using the existing wrapper and the default profile:

```sh
node ops/socrates.mjs --reviewer codex --file docs/plans/backlog-spec-review.md --context .
node ops/socrates.mjs --reviewer claude --file docs/plans/backlog-spec-review.md --context .
```

Save the wrapper's output paths, profile hashes and exact critique text in the working store. For every
finding record accepted/changed or rejected with evidence here before the plan lands. A refused or failed
review is not a completed critique: keep the plan unlanded, finish independent preparation and route any
access or rule barrier through this task rather than bypassing a guard.

Codex completed its default-profile turn on 2026-11-26 (profile SHA-256
`4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680`). Dispositions:

- Inventory and structural/semantic distinction confirmed: retained the measured baseline and the
  prohibition on equating readiness with semantic quality.
- Existing machinery and rollout overlap: retained REFRESH reuse without apply and clarified that this
  review establishes only one clause of T-MW4MLM7320C3's preserved trigger.
- Missing batch/program protection: added explicit claim/reservation reads and fail-closed unreadable
  state handling before edits and publication, with reservation evidence in the final in-flight list.
- Discretionary raw evidence: made direct captured execution mandatory for every fails-first verdict.
- Unresolved verdict gap: defined incomplete review and genuine access routing without artificial
  exemptions; added an exact first-column, unique-row audit beyond the AC2/AC7 substring checks.
- Suggested a small first batch: accepted the principle of exercising the whole review loop with fewer
  than 20 files; retain the task's prescribed most-unblocking-first order rather than reorder by ease.
- Withhold approval until revisions and both critiques: adopted as the landing gate.

Claude completed its independent default-profile turn on 2026-11-26 with the same profile hash.
Dispositions:

- Snapshot mismatch and missing count source: named `baseline.json` and distinguished the newer
  including-self inventory from the mint's older excluding-self count.
- Routing side effects and Morse reconciliation: documented the specific headless override, owner/stream
  changes, batch file counting and the exception for a guard that prevents the plan itself landing.
- Missing found-work rule: restored duplicate search, authorized minting and complete specs, kept runtime
  repair out of scope, and preserved the plan-first boundary for nonblocking discoveries.
- Medium severity interpretation: recorded the explicit conservative agent decision and rejected
  alternatives above, without pretending the Router performs this mapping.
- Unverified profile-hash availability: both actual wrapper output headers include the SHA-256 recorded
  here; `ops/socrates.mjs` writes it with the critique. No extra tool or invented evidence is needed.
- Scale and pilot suggestion: record first-batch timings and re-review rate while keeping the mandated
  single-agent scope, prescribed priority and required review steps.
- Confirmed source claims: retained characterization bounds, small-contract limits and lint's treatment
  of missing test operands. Corrected the reviewer's broad statement that every kind requires a spec:
  current dispatch enforces four kinds; this assigned review deliberately covers every kind.

Both critiques and their dispositions are recorded. Their full output is retained in the working store as
`socrates-codex.md` and `socrates-claude.md`. The plan-first gate now requires local validation and green
final-head CI before landing; these critiques are not substitutes for either.

Publication hold, resolved (2026-11-27): the first run's full local resolution with
`--task backlog/do-mwxchus4b5sb.md` exited 1. It refused MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA and
SDAE-14-DEPENDENCY_TEST_QUESTION as outside required domains, because the check ignored a task's tags
while its brief consults them. The operator decided to fix the checker first. BF-MWY9UBQIY0EE (#1569) makes
`check-pr --task` use the brief's set (`taskDomains`: routed domains plus canonical domain tags). This task
carries `tags: [process-and-delivery, ai-engineering-and-agents]`, set once from its scope and never
extended so that an entry passes C2. An entry outside those domains is recorded `not applicable` or left
out. The saved plan PR body now resolves (ok, 4 codes).

Execution, from 2026-11-27: the review resumes in an interactive session, while Morse launches headless
workers on ready tasks. Two rules keep the review and the workers apart:

- A batch edits a task only while Morse cannot launch it: held (`spec_missing`), excluded by the grant,
  routed, BLOCKED, DEFERRED, the operator's, or waiting on an open prerequisite. A ready, launchable task
  is reviewed after the unattended run, unless the grant excludes it first.
- After each batch lands, the main checkout is fast-forwarded, so Morse sees the tasks the batch releases.

Approved by the operator with the execution plan on 2026-11-27, and recorded in the task with the first batch:

- The interactive session is this task's single agent. Read-only subagents gather evidence for it (paths and
  tests that exist, work already landed or superseded, check results); the session writes every rewrite and
  runs every validation. Where this plan says headless, the session asks the operator instead of routing.
- A close or merge candidate is routed to the operator in its batch
  (`route <id> product --detail "premise: ..."`) with its evidence. Its status is not changed and it still gets
  its full spec block. Otherwise the candidate, a ready TODO row, would be launched.
