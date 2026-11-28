# Acceptance evidence bound to a revision, and when independent verification is worth it

Research for RS-MUY1I3R9SNTP, inspected **2026-10-08** at revision **1069c05** (the originating assessment used
eaf7a5e; the files differ between the two, but the acceptance behaviour cited below is unchanged, and line numbers
are 1069c05's). It builds on
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) (RS-MUY1I3NC2TOF, "the delivery baseline") and
reuses its metric meanings and evaluation cases rather than restating them.

Decision: **no runtime, schema or reviewer change now; run one zero-model-cost audit first.** Orbit's acceptance
already has one layer that is executed outside the agent's control, CI on GitHub's merge ref, and as far as the records
show it has held: the eight red runs on `main` in four days look like macOS flakes, not two changes that passed alone
and failed together (inferred; not yet re-run per parent). What it lacks is a record
that ties each criterion to a command, a result and the revision it ran on. Today a criterion's "done" mark is the
agent's assertion, the PR body's check results are free text, and `unit-accepted.ci` reports the PR's rollup, not
the merged tree. The audit below would show, from artefacts that already exist, whether that gap ever hides a
failure. Until it does, an evidence artefact, a mandatory extra reviewer or a schema change would add cost with
nothing measured to show for it.

Nothing here changes runtime, templates, schema, grant or model policy, launches anything, makes a paid request or
mints anything. Each statement is marked **observed** (a repository path at 1069c05, a local run record, GitHub, or
a dated primary source), **inferred** (drawn from observations), or **proposed** (nobody has built it; never shipped
behaviour). Source keys resolve in [Sources](#sources).

## Questions

1. What does Orbit verify today between "the agent says a criterion holds" and "the unit is accepted", who runs each
   check, and on which revision?
2. What would a compact per-criterion evidence record contain, and where should it live: a sidecar, the pull
   request, or the event schema?
3. In a semantic-integration failure, a stale result and an ordinary low-risk change, what do deterministic checks,
   independent review and human calibration each add, and when is each unnecessary?
4. On the evidence available, is any change warranted, and what is the smallest experiment that would decide it?

## Current verification (observed, 1069c05)

A unit passes through these layers on its way to "accepted". Each row is paired with a check in "Repository claim
checks".

| Layer | Where | Who runs it, on what | What it proves |
|---|---|---|---|
| Criterion checks | chain/briefs/AGENT.md:95-97 [R1] | the agent, in its worktree, at whatever commit it is on | an exit code the agent saw; nothing records it |
| Criterion marks (`ac <id> AC<n>`) | chain/briefs/BACKLOG-UNIT.md:31-35; ops/backlog_cli.mjs:458-473, :635-638 [R2] | the agent; writes `done: true`, runs nothing | **an assertion**: the mark is set whether or not a check ran |
| Close (`done <id>`) | ops/backlog_cli.mjs:643 [R2] | the agent; sets the status, runs nothing | an assertion |
| Pull request body | chain/briefs/AGENT.md:110-111 [R1] | the agent; "each task with its criteria and check results" as prose | an assertion, editable after the fact |
| PR CI (`pull_request`) | .github/workflows/test.yml:5-13 [R3]; GitHub docs [P1] | GitHub's runner, on `refs/pull/<n>/merge`: the PR merged into the base **as the base was when the run started** | executed proof for that merged tree; a backlog-only PR runs `backlog lint` alone (test.yml:42, :51-52) |
| Merge | chain/briefs/AGENT.md:112-123 [R1] | the agent as coordinator, after `gh pr checks --watch` | merges whatever the base is now; no branch protection or merge queue requires a re-test (AGENTS.md; docs/PROGRAM.md:1597) [R4] |
| `unit-end.merge_sha` | chain/run.mjs:98 [R5]; chain/program-model.mjs:125 [R6] | the agent; validated only as a string | **counts as accepted** in the program model on its own, with or without a `unit-accepted` |
| `unit-accepted` | chain/briefs/PROGRAM.md:99-102; chain/program-events.mjs:13 [R7] | the program's boundary session, from `gh pr view --json state,mergeCommit,statusCheckRollup` | the merge commit and the **PR's** check rollup (`success` or `unknown`); `first_pass_share` needs `ci: success` (program-model.mjs:214) |
| `surface-check` | chain/briefs/PROGRAM.md:95-98; docs/PROGRAM.md:423-427 [R7, R8] | the boundary session, `gh pr diff --name-only` | files outside the lane's predicted surfaces; not behaviour |
| Push CI on `main` | test.yml:5, :13 [R3] | GitHub's runner on the merge commit; a later push cancels it | the merged tree; **no Orbit acceptance code reads it** |
| REFRESH re-run | ops/backlog_refresh.mjs:14-17, :114-123 [R9] | Ops REFRESH, picked by the operator, at fresh `origin/<base>` | re-executes every check of an **IN_REVIEW** row with all criteria marked; a batch unit closes with `done` directly, so its tasks never pass through it |

So there are two executed layers outside the agent: PR CI and push CI. Of the two, only PR CI feeds acceptance, and
only as a rollup read by a model session. The settled design names "the base's CI on the merged tree" as the
combined-behaviour check, defers a separate integration harness (docs/PROGRAM.md:1553), and requires that a claim
enter the record with its artefact and verification (:1569) [R8]. None of this is reopened here.

### What the records show (observed, 2026-10-08)

- **Merges on a moved base.** Of 125 pull requests merged into `main` from 2026-10-05 to 2026-10-08, every one had a
  PR CI run, and **26** were merged after another merge had landed between the start of their last PR CI run and
  their own merge, so the tree that was tested is not the tree that landed. In **5** of the 26, the intervening merge
  changed a file outside `backlog/` that the PR also changed (#41, #43, #49, #65, #124). [G1]
- **Red runs on `main`.** 127 push runs of `test.yml` on `main`: 102 success, 17 cancelled by a later push, 8
  failed. All 8 failed only on macOS, in the test step, after their PR's own CI had passed on both systems. The
  failing tests are timing and terminal-fixture tests (`ask CLI: missing transcript...`, `launcher: reports no guard
  as none...`, `backlog row replaces dispatch...`, a 500 ms pane budget), each of which passed again on a later
  `main` run. None of the 8 merges is among the 26 merged on a moved base. [G1]
- **Program 2026-10-08-1** so far: three `unit-accepted`, all `ci: success` (#106, #110, #122), two `surface-check`
  with empty `outside`, no `test-failure` health event. Unit 3's merge commit 44cd087 never had its own `main` run
  finish: it was **cancelled** by the next merge's push, whose run (104f076, six minutes later) passed. Its
  `unit-accepted` still says `success`, which was true of the PR rollup. [L1, G1]
- **Baseline A is not captured.** The delivery baseline asked for it from this program; no dated capture exists yet.
  Its absence is recorded here as a limitation rather than replaced with a stand-in. [R10]

### What re-executing the recorded checks shows (observed, 2026-10-08)

The three tasks this program has closed had 15 criteria, every one marked `done: true`: in each, AC1-AC4 are greps
or `node --test` runs and AC5 is `npm test`. The 12 non-`npm test` checks were re-run read-only, in exported trees
of each task's merge commit and of 1069c05. The 3 `npm test` checks were not re-run; the push run on the merge
commit stands for them.

| Task | Criteria | Heading-presence only | Re-run at merge commit | Re-run at 1069c05 |
|---|---|---|---|---|
| RS-MUY1I3NC2TOF (#106, 66c9769) | 5 | AC1-AC3 | AC1-AC3 pass; AC4 **exit 1 from this session, 183 of 183 clean**; AC5 = push CI success | same; AC4 213 of 213 clean |
| RS-MUY1I3VASYM1 (#110, 652884a) | 5 | AC1-AC3 | AC1-AC4 pass; AC5 = push CI success | same |
| RS-MUY1I3Z7S8JQ (#122, 44cd087) | 5 | AC1-AC3 | AC1-AC4 pass; AC5 = push CI **cancelled**, a descendant passed | same |

RS-MUY1I3NC2TOF's AC4 runs `node --test tests/program.test.mjs tests/chain-usage.test.mjs`. Run from this unit's
own agent session, it exits 1 at both revisions. The session is a program member, so it inherits
`CHAIN_PROGRAM_SESSION_ID` and `CHAIN_PROGRAM_LEASE`, and tests/program.test.mjs's lease and settlement tests read
them. In this session at 1069c05, `node --test tests/program.test.mjs tests/batch-briefs.test.mjs` (this task's own
AC4 suites, 208 tests) failed 10, all lease or settlement tests, and took 38 minutes. With every `CHAIN_*` variable
removed, AC4's command passes 183 of 183 at 66c9769 and 213 of 213 at 1069c05, in under three minutes. CI has no such variables, which is why it has
never seen this. The PR also recorded, honestly, that the same command "failed one test of 183 on one pass, with no
code change" (#106 body): a second, unrelated way for one check to give two answers on one revision. [G1, L2]

Two things follow (inferred). First, **nine of fifteen criteria are proved only by a heading being present**, which
the tasks themselves say is necessary and not sufficient; their substance rests on review that is recorded nowhere.
Second, **an executed check's result depends on the runner and its environment**, not only on the revision. A
record that says "AC4: pass" without the revision, the runner and the environment is not evidence that anyone else
can reproduce.

## Evidence contract

Everything in this section is **proposed**. No such record exists in Orbit.

### The record

One record per task per pull request, binding each criterion to what was actually executed:

```json
{
  "task": "RS-MUY1I3R9SNTP",
  "pr": 131,
  "tested_rev": "<commit whose tree the checks ran on>",
  "base_rev": "<origin/<base> when the checks ran>",
  "runner": { "by": "agent|ci|recheck", "os": "darwin", "node": "26.10.0", "env_clean": true },
  "criteria": [
    { "id": "AC1", "command": "test -f ... && grep -q '^## Evidence contract$' ...", "expected_exit": 0,
      "exit": 0, "kind": "heading" },
    { "id": "AC4", "command": "grep -q ... && node --test tests/program.test.mjs tests/batch-briefs.test.mjs",
      "expected_exit": 0, "exit": 0, "kind": "behaviour", "attempts": 1 }
  ],
  "missing": [
    { "id": "AC4", "what": "a reviewer's judgement that the recommendation follows from the evidence" }
  ],
  "disposition": "accepted-with-gaps"
}
```

- **`kind`** says what a check can prove: `behaviour` (a test or script that exercises behaviour), `heading` (the
  presence of text) or `manual` (no command: a judgement). How far the result can be trusted comes from
  `runner.by`, never from `kind` (Trust boundaries, below). A heading or manual criterion with substance belongs in `missing` until someone
  other than the author has looked; the agent cannot discharge it by marking it.
- **`missing`** is first-class: what was not verified, and why. An empty list is a claim too.
- **`disposition`** is one of `accepted`, `accepted-with-gaps` (every executed check passed, `missing` not empty),
  `not-accepted`. It never comes from the agent alone (Trust boundaries, below).
- **Staleness.** A record is **current** for a merge when `base_rev` is the merge commit's first parent. Otherwise it
  is **stale**, and stays stale until a run on the merged tree, or on a descendant with no failed run in between,
  passes. 44cd087 above is the cancelled case: stale for six minutes, then made current by 104f076.

### Trust boundaries

| Source | Trust | Why |
|---|---|---|
| The agent's mark, PR prose, `unit-end` fields | **asserted** | written by the party being checked; `merge_sha` is type-checked only (run.mjs:98) |
| A check the agent ran in its session | **asserted, with a command** | the exit code passes through the model's own output; it can be wrong, mistyped or, under pressure, invented. Better than prose because anyone can re-run the command |
| GitHub's PR or push run | **executed** | outside the agent's control; bound to a commit SHA by GitHub |
| A re-run by a separate process (REFRESH, an auditor) at a named revision | **executed** | a different runner, so environment leaks and flakes show up as disagreement |
| An operator's or independent reviewer's judgement on a `manual` criterion | **reviewed** | the only layer that can discharge a heading-only criterion's substance |

**An agent's assertion is never recorded as executed proof**, however it is phrased. The record can carry the
agent's claims, but a result counts as executed proof only when `runner.by` is `ci` or `recheck`, a runner outside
the session.

### Where it could live

| Placement | Compatibility | Staleness | Trust | Cost |
|---|---|---|---|---|
| **A. A fenced block in the PR body** | none needed: GitHub stores it, nothing parses it yet | written at PR time; can be edited after the base moves | asserted unless a CI job writes or verifies it | lowest |
| **B. A sidecar file committed on the branch** | a new file kind; lint and the privacy scan apply | **self-referential**: a commit cannot name its own SHA, so `tested_rev` is at best the parent, and every rebase or merge from base makes it stale | asserted | low, but adds a file per task |
| **C. An extension event in the run log** (`acceptance-evidence`) | validates today with no schema change: unknown events promise only the common fields (chain/run.mjs:166-167) | per run; local to the machine (`.orbit/` is ignored, .gitignore:4-5), so invisible on another machine | asserted; readers ignore it | low |
| **D. New fields on `unit-end` / `unit-accepted`** | a **schema mutation**: older logs lack them, reducers in program-model.mjs must change | per unit | as its writer | highest; not authorized by this task |

Inferred: **A is the only placement a reviewer sees where they already look**, and only A or C can be tried without
a schema change. B fights the revision binding it exists to provide. D should wait until A or C has shown a field is
worth computing. In every placement, the trustworthy parts of the record (exit codes, `tested_rev`, push CI on the
merge) are the ones a non-agent process can compute from GitHub and git after the fact. So an **auditor that derives
the record** is more trustworthy than an agent that writes one, and it needs no change to the agent's workflow.

## Verification cases

Each case says what each layer adds, where it is unnecessary, and what to cap. The layers: **deterministic** (a
check command or CI), **independent review** (a session or person other than the author reading the diff against
the criteria), **human calibration** (the operator grading a sample of reviews to measure the reviewer).

### Case 1: an ordinary low-risk change (observed shape: this program's research reports)

A docs unit: new file under docs/research/, its own task closed, criteria three heading greps, one fixture run, one
`npm test`.

- **Deterministic**: the greps and suites, PR CI, push CI. Sufficient for the structural criteria and for "nothing
  else broke". Re-running them at merge time is **unnecessary** when the record is current (`base_rev` is the merge
  parent), and cheap when it is not.
- **Independent review**: the only layer that can discharge "the recommendation follows from the evidence". The
  task asks for it, and nothing in Orbit records whether it happened. Worth a **sample**, not every unit: a wrong
  research recommendation is reversible, routes to the operator anyway, and changes no runtime.
- **Human calibration**: needed only if review is automated; the operator grades the first reviews, then a sample.
- **Cost policy**: deterministic, no retry beyond one re-run of a named flaky test. Review: none by default.

### Case 2: a stale-revision result (observed: 26 of 125 merges; 44cd087)

PR #43's last CI run started before six other merges landed (#40, #41, #42, #44, #45, #46), which between them
changed five non-backlog files #43 also changed, and it was merged on that green result. Push CI on `main` then
passed, so nothing was lost; the evidence it merged on was simply for another tree. 44cd087's own push run was cancelled.

- **Deterministic**: the whole answer. The fix is a run on the merged tree: push CI already does that after the
  fact, and the prepared merge queue (`merge_group`, test.yml:8; enabling it is the operator's setting,
  docs/PROGRAM.md:1597) would do it before. A stale record should be marked stale, not re-argued.
- **Independent review**: **unnecessary**. A reviewer reading the diff cannot see whether the other merges broke it;
  only execution can.
- **Human calibration**: unnecessary.
- **Cost policy**: no model spend. Acceptance waits for the first green push run on the merge commit or a
  descendant; a red one is a `test-failure` against the unit, not a retry of the review.

### Case 3: a seeded semantic-integration failure (proposed fixture)

Two units, two lanes, both green alone, merged one after the other, with no textual conflict and a clean
`surface-check` for each:

- **3a. Detected by tests.** Unit A renames `unit-accepted.ci` to `ci_conclusion` in chain/program-events.mjs and its
  writers. Unit B adds a `program status` line that reads `e.ci`, with a test that logs the event through
  `orbit chain program log`, so the event passes `validateProgramEvent`. Each PR's tests pass. Once A is in, B's
  test logs an event without the now-required `ci_conclusion`, the contract refuses it, and the merged tree fails. **Push CI catches it after the merge, and a merge queue before.** Review of B alone cannot, because A
  had not landed when B was reviewed.
- **3b. Not detected by any test (negative case).** Unit A changes `first_pass_share` to divide by executed units.
  Unit B writes a report quoting "first-pass share over accepted units" from docs/PROGRAM.md. Both green, the merged
  tree green, and the report now wrong. **No deterministic layer catches it.** Only review of the second merge
  against the first does, or a claim check that greps code by content, as this report's do.
- **3c. Detected only by re-executing claims (negative case).** Two research reports cite line numbers in
  docs/PROGRAM.md. A third PR inserts lines above them. CI passes, because no check reads citations. Re-running the
  reports' own claim-check blocks at HEAD catches content drift but not line drift. That is why claim checks should
  grep content, and line numbers should carry the revision.
- **3d. Environment-dependent (observed).** A check passes in CI and fails in the agent's session because the
  session inherits `CHAIN_PROGRAM_*` (above). The two results are each "true". Only a record naming the runner tells
  them apart.

Here, **deterministic** checks on the merged tree are necessary (3a). **Independent review** adds something only
where no test encodes the contract (3b), and only if it reviews against what landed in between, not the PR alone.
**Human calibration** is what would tell whether a reviewer catches 3b-type faults at all. The delivery baseline's
case C3 (two lanes overlapping in one file) is the place to seed 3a and 3b.

### Retry and cost policy (proposed)

| Layer | Attempts | Cap | On exhaustion |
|---|---|---|---|
| Criterion check, agent or auditor | 1, plus 1 re-run if the failing test is a named flaky one (these local re-runs only; CI and its required checks are unchanged) | local CPU only | `not-accepted` for that criterion; route, never weaken the check |
| PR CI | 2 fix rounds (chain/briefs/AGENT.md:113-117, unchanged) | the run's own | `test-failure` stop |
| Merged-tree run | the first push run on the merge commit or a descendant | none beyond CI minutes | a red run is a `test-failure` on the unit; a cancelled run waits for the next |
| Independent review, where selected | 1 pass per unit, no loop | the lower of $1 or 10 percent of the unit's own cost (this program's first two units cost $2.70 and $3.26, bounded-model-routing.md) | its findings route to the operator; it never edits or re-runs the author |
| Human calibration | the first 10 reviews, then 1 in 5 | operator minutes, logged | — |

## Recommendation

1. **No change now** to required checks, the event schema, the merge path or the number of reviewers. The executed
   layer Orbit relies on, CI on the merged tree, shows no integration failure in 127 `main` runs: the eight reds
   look like macOS flakes after green PRs (inferred from the tests' names and later passes), and none came from the
   26 stale merges [G1]. The settled rows
   (docs/PROGRAM.md:1553, :1569, :1597) stand. Effort: none. Owner: the operator.
2. **Smallest next experiment: an evidence audit, R (proposed).** No model calls, no live delivery and no runtime
   change: an agent or the operator runs a read-only script over the accepted units of the next 20 (all of program
   2026-10-08-1 and its successors). For each unit it derives the record above from artefacts alone: re-execute each
   criterion's check at the merge commit, in a clean environment, twice on failure; read PR CI's base against the
   merge parent; read the push run on the merge commit or its first descendant. Measures:
   - **m1, false acceptance:** criteria marked done whose check fails on both clean re-runs at the merge commit;
   - **m2, stale share:** merges whose tested base is not the merge parent, and the share of those sharing
     non-backlog files;
   - **m3, integration misses:** red `main` push runs whose failing test passes on both parents (a 3a fault);
   - **m4, unproved substance:** share of criteria that are heading-only or manual;
   - **m5, cost:** CPU minutes and operator minutes; model spend must be $0.

   Decision rule. Propose adding **placement A, written by the auditor or a CI job, never by the agent**, only if
   m1 ≥ 1 or m3 ≥ 1 in 20 units. Propose that the operator enable the prepared merge queue if m3 ≥ 1, or if stale
   merges sharing files exceed 10 percent of merges. Otherwise keep the current layers, and report m2 and m4 beside
   `first_pass_share`. On today's figures neither threshold is met: m1 = 0 (the 12 re-executed checks pass in a clean
   environment, AC4's session-only failure is the 3d case, and the 3 `npm test` checks rest on push CI); m3 = 0 is
   **inferred**, not yet measured (the 8 red runs' tests were not re-run on both parents; measuring it is R's first
   job); 5 of 125 merges were stale and shared files, 4 percent. Effort: small (one script, about an hour of runs per
   batch). Owner: the operator to mint; an agent to run.

   **2026-10-16:** audit R now runs as this step on every pull request: `ops/acceptance_evidence.mjs`, on
   Ubuntu shard 1 after the suite, re-executes each closed task's checks at the revision checked out and uploads
   the record as the run's `acceptance-evidence` artefact (NF-MV9GSKK3617S; docs/BATCH.md, "Acceptance
   evidence"). It is the record above written by a CI job, never by the agent, with `runner.by: ci`; full-suite
   criteria are not re-run but recorded as a dependency on the run's `ci-ok` aggregate, and the step gates
   nothing. The decision rule above still decides, over the first twenty accepted units' artefacts, whether the
   record becomes an input to acceptance; runs without the step (backlog-only, tree-equal, a failed suite) are
   counted as missing, not accepted.
3. **Selective independent review: not now, and never mandatory.** Gate: R or the delivery baseline's fixture cases
   C2 and C3 show a fault that executed checks missed (a 3b fault, or m1 > 0 where review would have caught it).
   Then a bounded arm, with a grant: review only units with a `manual` or substantive heading-only criterion, or with
   a diff that touches a shared contract (program-events.mjs, run.mjs's event table, the briefs); one pass, capped as
   above; calibrated by the operator on the first 10. Keep it only if it catches at least one seeded 3b fault in the
   fixture, raises no more than one false alarm in five reviews, and stays within the per-unit cap in the retry table
   (the lower of $1 or 10 percent of the unit's cost; a proposed threshold, not a settled one). The case study [E1] puts the evaluator's value at "tasks beyond what the
   model does reliably solo", and Orbit has no measure of that yet. Effort: medium. Owner: the operator.
4. **No integration service, no harness, no gate that refuses a merge.** They are all deferred by the settled design.
   R is how to learn whether any is needed.

Candidate follow-ups for the operator to mint (this run mints nothing): isolate tests/program.test.mjs from inherited
`CHAIN_PROGRAM_*` variables, so a criterion's check gives the same result in an agent session as in CI; and write,
in the docs task template, which criteria are heading-only so their substance is visibly a review item. Each is
small.

The recommendation follows from the evidence. No integration fault is known to have got past the executed layers
that exist (G1, inferred). The gaps are in the record, not in execution: assertions stand in for proof (Current verification), and
results depend on runner and revision (re-execution table, 3d). The external sources show that separate evaluation
helps beyond a model's reliable range, at many times the cost [E1, E2], and Orbit has not yet measured where that
range ends. So the audit comes first, and costs nothing.

### External evidence, kept apart (read 2026-10-08)

| Source | Kind | What it reports | What transfers to Orbit |
|---|---|---|---|
| P. Rajasekaran, "Harness design for long-running application development", Anthropic Engineering, 24 March 2026 [E1] | **engineering case study**: one author's harnesses on app builds | a generator praises its own work, and a separate skeptical evaluator is "far more tractable" than self-critique; generator and evaluator agree a "sprint contract" on what done means before work starts; the evaluator is calibrated with few-shot graded examples; one harness ran 6 hours and $200 against a solo 20 minutes and $9; with a newer model, tasks that needed the evaluator "were now often within what the generator handled well on its own" | the shape: criteria agreed first (Orbit's task criteria already are), an evaluator separate from the author, calibration against a human, value only past the model's reliable range. **Not** the costs: one author's apps, not delivery units |
| J. Geng, G. Neubig, "Effective Strategies for Asynchronous Software Engineering Agents" (CAID), arXiv 2603.21489v2 (v1 23 March, v2 8 July 2026) [E2] | **benchmark study** (PaperBench, Commit0) | a manager delegates to engineers in isolated git worktrees, and integrates by merge with "executable test-based verification"; engineers self-verify before committing, and the manager does not review every step; on eight Commit0 repositories, review each round passed 60.2 percent of tests against 55.1 for self-verification, at 3,689 against 2,244 seconds; multi-agent runs cost more than single-agent (Commit0-Lite 8.1 against 1.9, in the paper's cost units) | branch, merge and test as the integration primitive, which Orbit already uses; review as a measurable trade of time for pass rate. **Not** the percentages: other tasks, models and harness, and figures transcribed from the paper's text, not re-derived |
| GitHub Docs, "Events that trigger workflows" [P1] | **provider documentation** | for `pull_request`, `GITHUB_SHA` is the "last merge commit" of `refs/pull/<n>/merge`, so "CI tests run against the merged result"; `merge_group` runs on the group's SHA | why PR CI is merged-tree evidence only for the base at its start |

## Repository claim checks

These read-only checks pair the report's claims about current behaviour with their source or an existing fixture.
They establish current behaviour, not live-model effectiveness. Results are from 2026-10-08 at 1069c05.

```sh
# The agent runs each criterion's check; marks and close run nothing.
grep -qF "run each criterion's \`check.command\` and expect its" chain/briefs/AGENT.md &&
  grep -qF "case 'ac': {" ops/backlog_cli.mjs &&
  grep -qF "case 'done': { const r = setStatus(b, String(pos[0] ?? '').toUpperCase(), 'DONE');" ops/backlog_cli.mjs &&
  ! sed -n '/^export function setDone/,/^}/p' ops/backlog_cli.mjs | grep -q spawnSync
# PR CI runs on pull_request, push to main and merge_group; a push cancels the run in progress outside a queue.
grep -qF '  pull_request:' .github/workflows/test.yml && grep -qF '  merge_group:' .github/workflows/test.yml &&
  grep -qF "cancel-in-progress: \${{ github.event_name != 'merge_group' }}" .github/workflows/test.yml
# merge_sha is only type-checked, and on its own makes a unit accepted.
grep -qF 'required: { unit: "int", pr: "int|null", merge_sha: "string|null"' chain/run.mjs &&
  grep -qF "const accepted = ends.find(e => e.merge_sha ||" chain/program-model.mjs
# unit-accepted carries the PR rollup's ci, success or unknown; first-pass needs success.
grep -qF "'unit-accepted': spec({ run_id: 'string', unit: 'int', pr: 'int', merge_sha: 'string', ci: 'enum(success|unknown)' })" chain/program-events.mjs &&
  grep -qF 'gh pr view <pr> --json state,mergeCommit,statusCheckRollup' chain/briefs/PROGRAM.md &&
  grep -qF "e.event === 'unit-accepted' && e.run_id === u.end.run_id && e.unit === u.unit && e.ci === 'success'" chain/program-model.mjs
# No Orbit code reads the push run on main for acceptance.
! grep -rn -E "event[^a-z]+push|--event push|branch main" chain ops --include='*.mjs'
# REFRESH re-executes checks only for IN_REVIEW rows with every criterion marked.
grep -qF "if (r.status === 'IN_REVIEW') {" ops/backlog_refresh.mjs &&
  grep -qF "const r = spawnSync('sh', ['-c', a.check.command]" ops/backlog_refresh.mjs
# An unknown event validates on the common fields alone, so an extension event needs no schema change.
grep -qF 'if (!spec) return errors; // an extension event: only the common fields are promised' chain/run.mjs
# .orbit/ is ignored except its config, so run logs stay local.
grep -qxF '.orbit/*' .gitignore && grep -qxF '!.orbit/config.json' .gitignore
# The settled rows this report leaves standing.
grep -qF 'a separate integration harness **deferred** (rule 7)' docs/PROGRAM.md &&
  grep -qF 'A claim enters the record with its artefact and its verification' docs/PROGRAM.md &&
  grep -qF 'The merge queue: the workflow is ready (#55)' docs/PROGRAM.md
# The fixtures for the program model, briefs, criterion marks and REFRESH.
node --test tests/program.test.mjs tests/batch-briefs.test.mjs tests/backlog-refresh.test.mjs tests/backlog-cli.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Marks and close are assertions; the agent alone runs checks | the AGENT.md and backlog_cli greps; the `setDone` body has no `spawnSync`; tests/backlog-cli.test.mjs ("ac <id> <AC-id> marks one criterion done in place...") | hold | an agent may run checks without recording them; that is the gap |
| PR CI is merged-tree for the base at its start | the test.yml greps; GitHub Docs [P1] | hold | GitHub's behaviour, read 2026-10-08 |
| `merge_sha` alone makes a unit accepted | the run.mjs and program-model greps | hold | the boundary session's `unit-accepted` usually follows |
| `unit-accepted.ci` is the PR rollup; first-pass needs `success` | the program-events, brief and program-model greps; tests/program.test.mjs (metrics fixture) | hold | the value is what the boundary session writes |
| Nothing reads `main`'s push run for acceptance | the negative grep over chain/ and ops/ | holds | the base tip's CI is read only to refuse a later start: by the agent brief's gate before the **next** unit (chain/briefs/AGENT.md:57-59), and by the pre-flight's `base-red` (chain/ready.mjs:242) only for a project whose adapter supplies `baseCiStatus`; Orbit has none, so its default reports green, "not checked" (ready.mjs:70) |
| REFRESH re-executes checks, for IN_REVIEW only | the refresh greps; tests/backlog-refresh.test.mjs ("drops a failing check") | hold | operator-run; batch units bypass it |
| An extension event needs no schema change | the run.mjs grep | holds | readers would still ignore it |
| Run logs are local | the .gitignore greps | hold | — |
| The settled rows stand | the PROGRAM.md greps | hold | — |
| 26 of 125 merges on a moved base; 5 sharing files | `gh pr list --state merged` and `gh run list --event pull_request`, compared by time | as stated | the timing proxy is the run's start; a run re-triggered on the same head counts at its latest start |
| 8 red `main` runs, all macOS flakes after green PRs | `gh run list --branch main --event push`, `gh run view --log-failed` | as stated | "flake" is inferred from the tests' names and later passes, not proven per run |
| Re-executed criteria (12 of 15) | each archived task's non-`npm test` checks run in exported trees of the merge commit and 1069c05 | as tabled: 12 of 12 pass in a clean environment at both revisions; 1 of them (RS-MUY1I3NC2TOF AC4) fails from an agent session | `npm test` checks rest on push CI; one run per check, so flakes are not sampled |
| Fixture suites | the `node --test` line above, with every `CHAIN_*` variable unset | 240 tests pass, 0 fail (187 s) | stub runs and fixtures: they fix rules and arithmetic, not model quality |
| AC4's own suites | `node --test tests/program.test.mjs tests/batch-briefs.test.mjs` | pass with `CHAIN_*` removed; 10 fail with the session's `CHAIN_PROGRAM_*` inherited (the 3d case) | as above |
| The external sources | E1, E2 and P1 read on 2026-10-08 | as tabled | E1 is a case study, E2 a benchmark study; neither measures Orbit |

A reviewer should check that the recommendation follows from the evidence. In the observed window, no integration fault is
known to have got past Orbit's executed layer (G1; inferred, since R's m3 has not been measured). The open problem is that its record cannot tell an assertion from
proof, or one runner's result from another's (Current verification, re-execution, case 3d). The external sources make
independent review a trade of cost for reliability past a model's range, which Orbit has not measured (E1, E2).
Hence an audit that costs nothing, with thresholds, before any artefact, reviewer or schema change.

## Sources

- **L1 — local run records (observed, read-only, 2026-10-08):** event names and fields of program 2026-10-08-1's
  log and its member runs' logs under the repository's ignored `.orbit/` directory; no transcript text.
- **L2 — local re-execution (observed, 2026-10-08):** the archived tasks' criterion checks run in exported trees of
  66c9769, 652884a, 44cd087 and 1069c05, outside the repository; event fields and exit codes only.
- **G1 — GitHub (observed, 2026-10-08):** the 125 pull requests merged into `main` by 1069c05, with their PR CI runs; `test.yml` push runs
  on `main` from 2026-10-04 to 2026-10-08, with the failing tests of the eight red runs; the #106 body.
- **R1 —** chain/briefs/AGENT.md:93-136 at 1069c05 (ending a unit: checks, close, PR, land, `unit-end`).
- **R2 —** chain/briefs/BACKLOG-UNIT.md:31-35; ops/backlog_cli.mjs:35-41, :458-473, :635-652 at 1069c05.
- **R3 —** .github/workflows/test.yml:1-60 at 1069c05.
- **R4 —** AGENTS.md, "What stops a mistake" (no branch protection); docs/PROGRAM.md:1597 at 1069c05.
- **R5 —** chain/run.mjs:98, :160-180 at 1069c05 (the `unit-end` contract; `validateEvent`).
- **R6 —** chain/program-model.mjs:125, :204-227 at 1069c05 (dispositions; metrics and `first_pass_share`).
- **R7 —** chain/briefs/PROGRAM.md:94-102; chain/program-events.mjs:13, :26 at 1069c05.
- **R8 —** docs/PROGRAM.md:423-437, :526, :1553, :1569 at 1069c05.
- **R9 —** ops/backlog_refresh.mjs:1-20, :44-66, :114-123 at 1069c05.
- **R10 —** docs/research/delivery-evaluation-baseline.md, "Baseline A capture checklist" and "The cases".
- **E1 — engineering case study:** P. Rajasekaran, [Harness design for long-running application
  development](https://www.anthropic.com/engineering/harness-design-long-running-apps), Anthropic, 24 March 2026,
  read 2026-10-08.
- **E2 — benchmark study:** J. Geng, G. Neubig, [Effective Strategies for Asynchronous Software Engineering
  Agents](https://arxiv.org/abs/2603.21489v2), arXiv 2603.21489v2 (v1 23 March, v2 8 July 2026), read 2026-10-08.
- **P1 — provider documentation:** [Events that trigger
  workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows),
  GitHub Docs, read 2026-10-08.
