# Task readiness checks distinct from draft lint

Research for RS-MUY1I3FG2H1Y, inspected **2026-10-08** (UTC) at revision **304b1a8**. The originating assessment
used eaf7a5e. Its starting references still hold at 304b1a8, at these lines: docs/TEMPLATES.md:24-39 (the lint
rules and the `kind` retrofit), ops/backlog_cli.mjs:215 (`actionable`), 246-265 (`coversOf`, `checked`, `kindGaps`)
and 348 (`create` writes `acceptance_criteria: []`), ops/task_brief.mjs, chain/ready.mjs and chain/program-ready.mjs.
Line numbers below are 304b1a8's. The prerequisites are T-MUV5TF88XFS5 (the kind templates and their lint),
EN-MUW22U59ZHC1 (the `kind` retrofit) and EN-MUW22U84KBL5 (the `orbit update` lint warning). All three are DONE in
`backlog/archive/`.

Labels: **observed** means read in source at 304b1a8, or shown by a fixture suite or the read-only probe under
"Repository claim checks". **Inferred** means reasoned from observed facts but not run. **Proposed** means nothing
here ships it. Every interface marked proposed is new, and none exists at 304b1a8.

**Finding.** Orbit's one coded gate on a task's criteria is lint. Lint is a well-formedness check that is meant to
be permissive: a task with no criteria lints clean, so that MINT can write a draft. No dispatch path's *code* reads
lint or the criteria. The interactive Ready lens and dispatch guard, the BATCH pre-flight and unit refresh, and the
PROGRAM pre-flight judge a task by `handOut`, plus, in the Ready lens, status TODO and a stream filter. That rule
looks only at status, owner, dependencies and holds (ops/hand_out.mjs:32-47).

Criteria are judged in two places that do not dispatch, each with a rule of its own:

- **The PROGRAM planner brief**, in prose: "Leave out and route as product a task whose criteria lack checks"
  (chain/briefs/PROGRAM.md:21-23).
- **REFRESH**, in code: it will not close a row with "no acceptance criteria" or "a criterion with no check
  command" (ops/backlog_refresh.mjs:32-36, 59-61).

So every case in the table below passes the coded dispatch gates today, including the four that lint rejects.
Convention keeps those four off `main` here, though nothing enforces it (inferred; see "Cases"). Four cases are
stopped by no code before dispatch: a task with zero criteria, a check left as a template placeholder, a blank check
on a criterion that covers no tag, and an invalid `expected_exit`. One such task is live: EN-MUZ4ALB2RK16 is in
`list --actionable` with no criteria at 304b1a8.

**Recommendation (proposed; the operator decides whether to mint it).** Add one pure readiness function beside
`handOut`, not inside it or inside lint. It returns reason codes. The unattended paths (BATCH pre-flight, unit
refresh, PROGRAM pre-flight) treat a not-ready task as a DROP. The interactive path only labels it. The rule
leaves lint, the task file format and the adapter contract as they are. It replaces the PROGRAM brief's prose rule
and lines up with REFRESH's reasons, so the repository has one rule instead of three.
Placeholders are matched against the template defaults exactly, never by a general angle-bracket rule. A 3-point
feature, owner agent, in a tooling stage of its own. Details under "Recommendation".

## Questions

1. Which current entry paths reject each case in the table, and which only appear to?
2. What readiness contract could interactive dispatch, BATCH and PROGRAM share, and keep the draft mint and retrofit
   workflows?
3. Where would it plug in, what stays backward compatible, and does it need a schema change?
4. What can a static check not decide, and what follow-up is smallest?

## Entry paths

These paths read or produce the criteria of a task that is about to be dispatched. All are observed unless marked.
template-guidance-reuse.md, "Path coverage", maps the paths that *write* criteria. This section maps the paths that
*gate* on them.

| Id | Path | What it judges a task by | Reads criteria? |
|---|---|---|---|
| L | `backlog_cli.mjs lint`. CI runs it as its own step (.github/workflows/test.yml:51-52). `npm test` runs it over Orbit's own backlog (tests/backlog-cli.test.mjs:713-721). The mint brief tells the session to run it (ops/backlog_mint_brief.mjs:45). | Shape: `text` is a string, `check` is `{ command: string }`, `done` is boolean (ops/backlog_cli.mjs:302-311). Kind: a known kind once the task has criteria, and each required tag covered by a criterion with a non-blank check (312-322, 246-265). | yes, for shape and coverage only |
| U | `orbit update` / `orbit adopt` on another project's built-in backlog | The same `kindGaps` count, as a **warning** that never stops the update (lib/adopt.mjs:172-179) | coverage only |
| D | Interactive dispatch: the BACKLOG Ready lens (ops/backlog_view.mjs:281-283), the dispatch guard (629-656) and `_task_pick` (ops/agents.zsh:1195-1215), then the brief (ops/task_brief.mjs) | `handOut(row, { statusOf, holds })`; the brief prints whatever criteria the row has (task_brief.mjs:35-37) | **no**; the brief only renders them |
| B | BATCH fire-time pre-flight (chain/ready.mjs) and `plan-check` | `handOut` over records with only `{ id, status, owner, route, depends_on }` (ready.mjs:184-187, 280-282). `plan-check` checks that a scope task is a well-formed id (chain/plan-check.mjs:227-228). | **no** |
| B' | BATCH unit refresh (chain/briefs/AGENT.md:66-69) | The agent drops a task that is closed, BLOCKED, the operator's, left out by the handover, or has a dependency not DONE | no (the brief names no criteria rule) |
| P | PROGRAM pre-flight (chain/program-ready.mjs:25-31), stage 0 only, through the same `gather`/`judge` | As B | **no** |
| P' | PROGRAM planning session, reading `list --json` (chain/briefs/PROGRAM.md:11) | The brief's prose: "executable acceptance checks"; leave out and route as product "a task whose criteria lack checks"; `kind --untagged` for template gaps; in yolo, write missing criteria (PROGRAM.md:21-23) | **yes, in prose**: applied by the model, not by code |
| R | Ops REFRESH (ops/backlog_refresh.mjs), which closes and unblocks rows but does not dispatch | An IN_REVIEW row with "no acceptance criteria" or "a criterion with no check command" goes to the "unjudged" pile, never closed (32-36, 59-61). Before closing, it runs each check and compares the exit with `expected_exit ?? 0` (115-123). A BLOCKED row is moved to TODO with no criteria check (63-68). | **yes**, at close; not at unblock |
| A | A project's adapter (docs/ADAPTER.md:11-12): its own `handOut` and `loadBacklogRecords` | The adapter's own rule; records carry `{ id, status, owner, depends_on }`. A `list --json` row *may* carry `acceptance_criteria` (docs/CONFIG.md:81) | unknown: the project's code, not in this repository |

Two observed facts change the reading of the table. First, the yolo rules tell an agent that finds no criteria
to write them and continue (plugin/lib/autonomy.mjs:66). The dispatch brief says the same for a row with none,
"agree the done condition with the operator first, unless `orbit yolo rules` prints rules" (task_brief.mjs:60). So
for an interactive or yolo session, zero criteria is a handled state and not a defect. Second, the unit brief forbids
an agent to rewrite a task's criteria "to fit what you built" (chain/briefs/BACKLOG-UNIT.md:43-44). A BATCH unit
agent that receives a draft therefore has no sanctioned way to finish it except routing it. A PROGRAM planner in
yolo may write the missing criteria (PROGRAM.md:23), so the two unattended layers already disagree on what to do
with a draft.

## Cases

Probe P1 (under "Repository claim checks") wrote each input as a task file into a temporary repository. It ran them
through the current `lint`, `actionable`, `handOut`, the records reader and `task_brief.mjs`. The columns after
"Input" are **observed** at 304b1a8, except where a cell says *inferred*. The last column is **proposed**.

| # | Case | Input (criteria part) | lint (L) | Ready lens and guard (D) | Brief (D) | BATCH / PROGRAM pre-flight (B, P) | Proposed readiness verdict |
|---|---|---|---|---|---|---|---|
| 1 | Zero criteria | `acceptance_criteria: []` (what `new` writes, backlog_cli.mjs:348) | clean, by design (257; docs/TEMPLATES.md:26-27) | dispatch | "(none recorded: agree the done condition ... unless yolo)" | kept | **not ready**, `no_criteria`: unattended DROP, interactive label |
| 2 | Missing kind | criteria, no `kind:` | **rejects** (317) | dispatch | renders criteria | kept | **not ready**, `kind_missing` |
| 3 | Missing required coverage | `kind: bugfix`, only `suite-green` covered | **rejects** (319-321) | dispatch | renders criteria | kept | **not ready**, `uncovered: regression-test` |
| 4 | Template placeholder | `check: node --test tests/<area>.test.mjs` (the bugfix default `check_hint`) | clean | dispatch | prints `<area>` literally | kept | **not ready**, `template_default` (exact match to a template default with a placeholder) |
| 5a | Blank check on a covering criterion | `covers: regression-test`, `command: "   "` | **rejects** as uncovered (247, 262) | dispatch | prints an empty check | kept | **not ready**, `check_blank` |
| 5b | Blank check on any other criterion | no `covers`, `command: "  "` | clean (307 only needs a string) | dispatch | prints an empty check | kept | **not ready**, `check_blank` |
| 5c | No check at all | `covers: regression-test`, no `check` | **rejects** as uncovered | dispatch | no check line | kept | not ready, `uncovered`. A criterion without a check and without `covers` stays allowed: lint and the brief treat `check` as optional (docs/CONFIG.md:81-82, task_brief.mjs:37) |
| 6 | Invalid `expected_exit` | `"zero"`, `-1`, `1.5` | clean: lint never reads `expected_exit` | dispatch | "(expect exit zero)", "(expect exit -1)", "(expect exit 1.5)" | kept | **not ready**, `exit_invalid` (anything other than an integer 0-255; absent means 0) |
| 7 | Fully specified | kind, every tag covered, real paths, `expected_exit: 0` | clean | dispatch | renders | kept | **ready** |
| 8 | Legitimate shell redirection | `node --test ... >/dev/null 2>&1 && node x.mjs < tests/fixtures/in.json` | clean | dispatch | renders | kept | **ready**: no rule may refuse `<` or `>` |
| 9 | A literal angle bracket in a pattern | `grep -q 'kind <id>' backlog/README.md` (EN-MUW22U59ZHC1 AC4, archived) | clean | dispatch | renders | kept | **ready**: a blanket `<…>` rule would refuse this valid, closed check |
| 10 | Adapter-provided task | a project's own CLI and `handOut`; records without criteria | not run: Orbit's lint applies only to the built-in backlog | the adapter's `handOut` | renders the row's criteria, if `list --json` gives any | the adapter's `handOut` | **unknown**, `readiness_unknown`: a WARN, never a DROP, until the project supplies criteria or its own readiness rule |

Every row is dispatchable on the coded paths D, B and P today, including rows 2, 3, 5a and 5c, which lint rejects.
Two prose and post-dispatch rules catch some rows later:

- **The PROGRAM planner (P', inferred).** A planner that follows PROGRAM.md:21-23 should leave out rows 1, 5a, 5b
  and 5c, whose criteria lack checks. Its `kind --untagged` may also catch rows 2 and 3. Whether it does depends on
  the model following the brief. Rows 4 and 6 have checks, so the prose rule does not reach them.
- **Close time (observed in source).** A row 6 task cannot be closed by REFRESH, which compares the exit status
  with `expected_exit ?? 0` and so can never match `"zero"`, `-1` or `1.5` (backlog_refresh.mjs:117-120). A unit
  agent is told to "expect its `expected_exit`" (chain/briefs/AGENT.md:95-96), which such a value makes
  unsatisfiable. The fault shows only after the work is done.

Whether a lint-rejected task actually reaches dispatch depends on where lint runs:

- **Orbit's own backlog (inferred).** CI fails a pull request whose backlog lints dirty. BACKLOG and the pre-flight
  read the main checkout, which must be level with `origin/main` (chain/ready.mjs:245-248; agents.zsh refuses a
  stale view, 1212-1215). So rows 2, 3, 5a and 5c *should not* be on the ledger that dispatch reads, but only by
  convention: agents wait for `gh pr checks` and the pre-push hook refuses a direct push to `main`. Nothing enforces
  it, since the repository has no branch protection (AGENTS.md, "What stops a mistake"). The BATCH pre-flight does not
  read base CI either, because Orbit names no adapter and the default `baseCiStatus` is "not checked"
  (chain/ready.mjs:70). Rows 1, 4, 5b and 6 can reach dispatch.
- **Another project on the built-in backlog (observed, with an inference).** Only `orbit update` checks the kind
  lint there, and only as a warning (lib/adopt.mjs:179). Unless the project lints in its own CI, which this
  repository cannot see (an uncertainty), every row can reach dispatch.
- **An adapter project.** Nothing in Orbit inspects the criteria at all.

So "lint passes" does not mean "fit to dispatch", even where lint gates `main`. It never meant that. Lint has to
pass drafts so that MINT and the retrofit can work: `kind <id> <kind>` deliberately appends the template's default
check, placeholders included, and the task "lints clean at once" (docs/TEMPLATES.md:36-38;
ops/backlog_cli.mjs:416-418). Row 4 is that retrofit's output.

**Live state at 304b1a8 (observed, probe P2).** Of 387 criteria in the backlog, open and archived, every
`expected_exit` is `0` and none has a blank or missing check. None is a template default left verbatim. The one
check with `<…>` is row 9's literal. Of the four open tasks, one has no criteria: EN-MUZ4ALB2RK16 (TODO, owner
agent). It is in `list --actionable`, so it is in the Ready lens and a BATCH plan could name it (none under
`batches/` does: `grep -rn EN-MUZ4ALB2RK16 batches/` finds nothing). So cases 4, 5 and 6
have not happened here yet; the gap is real but so far latent. Case 1 is live.

## What a static check cannot decide

A readiness rule can show that a criterion *has* a runnable, non-default check with a sane expected exit. It cannot
show that the check *proves the criterion*:

- `test -f docs/x.md && grep -q '^## Cases$' docs/x.md` passes on a report with an empty "Cases" section. This
  task's own AC1 check is that weak by design, and the task says structural checks are "necessary but
  insufficient" (backlog/rs-muy1i3fg2h1y.md, "Dependencies and follow-up").
- `npm test` covers `suite-green` and passes for a change that adds no test.
- A check that names a real file can still test the wrong behaviour.

Semantic adequacy stays with review: the reviewer that acceptance-evidence.md assesses, and the source-paired review
this task's AC3 asks for. A readiness rule makes "not obviously unfinished" checkable without a model. Its passing
verdict says no more than that, and its output should not claim more (proposed wording: "ready to dispatch", never
"well specified").

## Recommendation

**Choice.** Keep lint as it is: permissive for drafts, strict on form. Add a separate readiness verdict that every
dispatch path can share. Interactive dispatch labels a not-ready task. The unattended paths drop it. Evidence: rows
1-6 above show the gap is on the dispatch side, not in lint. Tightening lint instead would break MINT (a fresh task
has no criteria) and the retrofit (row 4 is its intended output).

### Proposed readiness reasons

All proposed. Each reason is `{ code, criterion?, detail }`, in this order:

| Code | When | Case |
|---|---|---|
| `no_criteria` | the row has an empty or missing `acceptance_criteria` | 1 |
| `kind_missing` / `kind_unknown` | criteria and no kind, or a kind with no template (the `kindGaps` facts, reused) | 2 |
| `uncovered` | a required tag no criterion with a non-blank check covers (`kindGaps().uncovered`) | 3, 5a, 5c |
| `template_default` | a check command **equal** to a template's `check_hint` that contains a `<…>` placeholder (six today across five kinds: bugfix, docs, ops-view and refactor have one each, feature has two) | 4 |
| `check_blank` | a `check` whose command is empty or whitespace, on any criterion | 5a, 5b |
| `exit_invalid` | `expected_exit` present and not an integer from 0 to 255 | 6 |
| `readiness_unknown` | a row with no `acceptance_criteria` field at all (an adapter row) | 10 |

The test is exact equality with a template default, with no angle-bracket pattern. That keeps rows 8 and 9 ready,
and it catches the only placeholder source in the repository: the retrofit copies `check_hint` verbatim
(backlog_cli.mjs:418). It will miss a hand-written placeholder such as `tests/<x>.test.mjs`. That miss is accepted.
Recording a hand-written placeholder as a WARN (`possible_placeholder`, matching `<[a-z][a-z ]*>` outside quotes)
could be tried later. It would never refuse, since row 9 shows that the obvious pattern refuses a valid check.

### Proposed interface and integration points

All proposed. Nothing named here exists at 304b1a8.

- **`ops/readiness.mjs`**: `readiness(row, { templates = TEMPLATES }) -> { ready, unknown, reasons }`. It is pure
  and takes a `list --json` row, which already carries `kind` and `acceptance_criteria` (backlog_cli.mjs:159-161).
  It reuses `kindGaps` and does not duplicate it. It does not touch `handOut`: the task says not to change adapters
  implicitly, and a project that replaced `handOut` keeps its replacement (docs/ADAPTER.md:11).
- **BATCH pre-flight (B)**: `gather` adds `kind` and `acceptance_criteria` to `facts.rows` when the records have
  them (ready.mjs:184-187), and `judge` adds a DROP reason `not_ready` with the readiness reasons. A row with
  `unknown` gives a WARN `readiness-unknown` instead. The default `loadBacklogRecords` would read the two fields too
  (chain/backlog_records.mjs:37). That is a widening, not a breaking change, because adapters that return the
  current four fields get `unknown`. One risk: an adapter whose `list --json` gives `acceptance_criteria: []` on
  every row, as a placeholder, would make every task `no_criteria` and drop it. The guard is that the pre-flight
  applies the `not_ready` DROP only to rows from the built-in backlog, or from an adapter that opts in. Every other
  row gets the WARN. The regression test below pins this.
- **Unit refresh (B')**: AGENT.md step 3 adds "or not ready (`<cli> ready <id>`)" to its drop list. Unattended agents
  then drop a draft instead of being forbidden to rewrite its criteria (BACKLOG-UNIT.md:43-44).
- **PROGRAM (P)**: inherits B through `gather`/`judge` for stage 0 (program-ready.mjs:25-31). For later stages,
  and for program-intake-policy.md option B, "READY" would mean `handOut` free **and** readiness ready. That is the
  definition that report leaves to this task (program-intake-policy.md:184). The planner brief's prose rule
  ("criteria lack checks", PROGRAM.md:21-23) becomes "leave out a task `<cli> ready <id>` refuses". That puts the
  model's judgement on the same code as the pre-flight. It also covers rows 4 and 6, which the prose misses.
- **REFRESH (R)**: its `unjudged` reasons "no acceptance criteria" and "a criterion with no check command"
  (backlog_refresh.mjs:32-36) are `no_criteria` and `check_blank` by another name. The follow-up may have it call
  `readiness` for those two, and keep its wording. Its BLOCKED-to-TODO move (63-68) is a place where a draft enters
  the Ready lens unremarked. The interactive `draft` tag covers it, so REFRESH itself does not need to refuse.
- **Interactive dispatch (D)**: the Ready lens keeps the row and tags it `draft (<codes>)`. The guard
  (backlog_view.mjs:642) still dispatches, because the operator or the yolo rule 3 session can finish the criteria.
  An interactive refusal would contradict both task_brief.mjs:60 and autonomy.mjs:66.
- **CLI**: `backlog_cli.mjs ready <id> [--json]`, exit 0 ready, 1 not ready. It is the command the unit refresh and a
  MINT session can call.

### Backward compatibility and schema

- **No task field, status or lint rule changes.** A draft still lints clean, `new` still writes `[]`, and `kind`
  still appends defaults. MINT and the retrofit work as before. Readiness is computed and never stored, so it cannot
  go stale against the file.
- **No adapter export is required.** A project gets `readiness_unknown` (WARN) until its rows carry criteria. An
  optional adapter export `readiness` could follow the `handOut` pattern later, but the first change does not need
  it.
- **Running plans.** A plan task that is not ready becomes a DROP at the next pre-flight. With `unit refresh` it is
  dropped mid-run and named in the cursor, the same as a task that went BLOCKED. Nothing in the live backlog would be
  dropped today except EN-MUZ4ALB2RK16, which no plan names (a grep of `batches/`).
- **`exit_invalid` could also be a lint rule.** An invalid exit is malformed rather than unfinished, and all 387 live
  criteria use `0`. That is a separate, smaller choice. It is left to the operator, because it widens lint, which
  this task's AC4 does not change.

### Proposed regression tests

- `tests/readiness.test.mjs`: one table-driven test over rows 1-10 of "Cases", each expecting its reason codes.
  Rows 7, 8 and 9 must come out ready, and row 10 `unknown`.
- `tests/ready.test.mjs`: a not-ready plan task is a DROP with `not_ready`. Adapter records with no criteria field,
  or an adapter that has not opted in giving `[]` on every row, give a WARN `readiness-unknown` and are not
  dropped. A ready task is unchanged.
- `tests/ops-backlog.test.mjs`: a draft row stays in the Ready lens with its `draft` tag, and the guard still
  returns `dispatch`.
- `tests/backlog-cli.test.mjs`: `ready` exits 0 and 1 as above. A freshly minted task and a retrofitted task still
  lint clean (pins the draft workflow).
- A parity check that `template_default` reads the templates' `check_hint`s, so a new kind's default is caught
  without editing readiness.mjs.

### Smallest follow-up, effort and owner

One feature task, **3 points**, owner agent, `kind: feature`. It covers `ops/readiness.mjs`, the BATCH `judge` DROP,
the `ready` CLI command, the AGENT.md refresh clause and the tests above. It changes the chain engine and a brief,
so it belongs in a tooling stage of its own, last in its plan (BACKLOG-UNIT.md, "Traps"). The interactive `draft`
tag is a separate 1-point ops-view task, which can follow. Neither is minted here (plan `mint: none`). The choice to
mint, and the `exit_invalid`-in-lint question, are the operator's.

The alternatives were rejected on this evidence:

- **No change.** It leaves case 1 live (EN-MUZ4ALB2RK16) and cases 4 and 6 open on unattended paths.
- **Readiness inside `handOut`.** That silently changes every adapter's contract (ADAPTER.md:11).
- **Readiness as lint.** It breaks drafts (TEMPLATES.md:26-27, 36-38).
- **A blanket angle-bracket rule.** It refuses row 9.

## Repository claim checks

Each important claim is paired with the inspection or run that supports it. The fixture suites establish current
behaviour. They do not measure how well a live model specifies or completes tasks.

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Lint passes a task with no criteria and rejects a missing kind and an uncovered tag | `node --test tests/backlog-cli.test.mjs tests/templates.test.mjs` (AC3's check), run with `CHAIN_*`, `ORBIT_*` and `CLAUDE*` removed from the environment; source backlog_cli.mjs:254-265, 312-322 | 30 tests, 30 pass, 0 fail | fixtures pin lint; none covers dispatch readiness, since none exists |
| `handOut`, the Ready lens and the pre-flight never read criteria | source hand_out.mjs:32-47, backlog_view.mjs:281-283, 642, ready.mjs:184-187, 280-282; `node --test tests/ready.test.mjs tests/ops-backlog.test.mjs` | source as cited; 52 tests, 52 pass | the suites pass because they test what exists; absence is shown by source and P1, not by a failing test |
| Every case in "Cases" is dispatchable today, and lint rejects only 2, 3, 5a and 5c | **P1**: a read-only script that writes 12 synthetic task files into a temporary git repository and calls `lint`, `ledger`/`actionable`, `handOut`, `loadBacklogRecords` and `ops/task_brief.mjs` for each. It is not committed; its inputs are the "Input" column. | lint: 4 cases rejected (nokind, uncovered, blank covering check, missing check), 8 clean; `actionable` true and `handOut` free for all 12; records carry `id,status,owner,depends_on` only; the brief rendered `<area>`, `expect exit zero`, `-1`, `1.5` verbatim | synthetic rows in a scratch repository, Orbit's default rules only; no adapter was run |
| A blank check on a criterion with no `covers` lints clean | P1b: `kindGaps` on such a task; source backlog_cli.mjs:307 | `{"kindMissing":false,"uncovered":[],"foreign":[]}` | `kindGaps` plus source; the shape check was read, not run on this case |
| Live backlog: all `expected_exit` are 0, no verbatim template default, one literal `<…>`, one open task with zero criteria | **P2**: a read-only scan of `readTasks` over `backlog/` at 304b1a8; `node ops/backlog_cli.mjs list --actionable` | 387 criteria, `expected_exit` `0` for all 387; 0 verbatim defaults among the 6 placeholder hints; `<…>` only in EN-MUW22U59ZHC1 AC4; EN-MUZ4ALB2RK16 has no criteria and is actionable | one repository's backlog; other projects unknown |
| CI lints Orbit's backlog, so lint-rejected rows should not reach `main` here | .github/workflows/test.yml:51-52; tests/backlog-cli.test.mjs:713-721; tests/ci-workflow.test.mjs:112 | as cited | by convention only: no branch protection (AGENTS.md), and the default `baseCiStatus` reads nothing (chain/ready.mjs:70); inferred for the dispatch consequence |
| Another built-in-backlog project is only warned | lib/adopt.mjs:172-179 | warn step, the update goes on | whether such a project lints in its own CI is not visible here |
| The retrofit writes placeholder checks on purpose | backlog_cli.mjs:416-418; docs/TEMPLATES.md:36-38; the six placeholder `check_hint`s in templates/kinds/*.md (feature has two) | as cited | — |
| Zero criteria is a handled state interactively | task_brief.mjs:60; plugin/lib/autonomy.mjs:66 | as cited | how well a session writes those criteria is not measured |
| `plan-check` checks only the id form of scope tasks | chain/plan-check.mjs:227-228 | as cited | — |
| The PROGRAM pre-flight inherits the BATCH judgement for stage 0 only | chain/program-ready.mjs:23-31 | as cited | later stages are the planner brief's reading of `list --json` |
| The PROGRAM planner rule on criteria is prose, not code | chain/briefs/PROGRAM.md:21-23; no `acceptance_criteria` read in chain/program*.mjs (grep) | as cited | whether a planner applies it is not measured |
| REFRESH refuses to close a row with no criteria or a blank check, and compares exits with `expected_exit ?? 0` | ops/backlog_refresh.mjs:32-36, 59-61, 115-123 | as cited | read in source; its suite was not run for this report |

**Review.** An independent reviewer subagent checked whether the recommendation follows from the cited evidence.
It found four must-fixes. (1) The PROGRAM planner brief already has a prose criteria rule (PROGRAM.md:21-23), which
the first draft missed. It is now path P' and an integration point. (2) REFRESH reads criteria and makes invalid
`expected_exit` unclosable. It is now path R, with a note on row 6. (3) There are six placeholder hints, not five.
(4) "Cannot reach `main`" was overstated, since no branch protection enforces it. All four are applied here, with its
should-fixes: the Ready lens filters, the quote from the task, the `batches/` grep, the empty-list risk for adapters,
the fourth uncaught case (5b), and this note.

## Limitations

- No adapter project was run. Row 10 states that this is unknown rather than inferring an adapter's behaviour.
- Probes P1, P2 and P1b are read-only scripts run once on 2026-10-08. They are not committed, and the table above
  records their inputs and results.
- Nothing here measures whether readiness gating improves delivery outcomes. The delivery evidence baseline
  (delivery-evaluation-baseline.md) is where such a measurement would sit. The bounded next step is to count, over
  the next 20 dispatched or BATCH units, how many started from a task the proposed rule would call not ready. It
  needs no model cost.
