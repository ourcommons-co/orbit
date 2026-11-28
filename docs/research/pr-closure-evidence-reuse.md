# Reusing PR evidence across a closure-only head change

Study for RS-MVEWYU4JVWKT, 2026-10-19, at source revision `fb45dec6cd5ec490c0565d73967600760702801f`.
**Recommendation: keep the current serial order. Build neither the narrow reuse proof nor a pending-closure
audit now.** This is a bounded deferral, not a finding that reuse can never save hosted work. A proof boundary
can be written down, but it is not safe until suite tests stop reading task files (BF-MVF5W26G1LBN). In 42
recorded pull requests, no follow-up publication met its strict closure-only rule. A PR-side reuse on the final
head also takes away main's tested-tree reuse, so that matrix moves to main rather than disappearing. And in an
overlap rollout every unit would publish at least twice, which alone breaks the 1.35 rule. Each saving that
remains needs an operator decision on what evidence is trusted.

This is a recommendation, not a design that ships. No brief, workflow, check, acceptance rule or release gate
changes. Every name marked **proposed** below is a candidate interface that does not exist in Orbit. Inputs come
from the source at the revision above and from runs that already happened. They are recorded in
[pr-closure-evidence-reuse.json](pr-closure-evidence-reuse.json) (GitHub run metadata and git diffs between
consecutive published heads) and in [validation-after-optimisation.json](validation-after-optimisation.json).
No suite, benchmark or extra measurement was run for this study.

It follows [overlap-local-suite.md](overlap-local-suite.md). That study deferred a briefs-only overlap, because
honest closure after local green changes the PR head and today's CI runs the full matrix again on that head.

## Current proof

Today, no evidence carries from one PR head to another. Evidence is bound to a **tested tree**. It carries in
one direction only: from a pull request run to a main merge commit with the same tree. The green-base reader
has one further exception, for backlog-only differences.

| Mechanism (source) | What it proves today | Carries across PR heads? |
|---|---|---|
| Scope classification, `.github/workflows/test.yml` | On a pull request, `git diff --name-only "$BASE...$HEAD"` covers the **whole PR**. The run is backlog-only only if every path is under `backlog/`. Scope asks for a proof only when `[ "$EVENT" = push ]` and the checkout has a second parent. | No. A later head is classified on the whole PR diff. |
| `ci-ok` aggregate, same file | The proven path requires `[ "$EVENT" = push ]`. A pull request has to pass through the backlog path or through the matrix plus macOS. | No. A PR run that skipped the matrix on a proof would fail `ci-ok`. |
| `tested-tree/1` record, same file | PR scope records `run_id`, `writer_attempt`, `head_sha`, `base_sha`, `merge_sha`, `tested_tree` and `workflow_blob`. Base and head are the parents of the checked-out merge. The artefact uploads with `overwrite: true`. | No. It names only the head it ran on. |
| `judgeProof` and `gatherProof`, `chain/base-verdict.mjs` | Selects the **newest** pull_request run for the merge's second parent. It must be completed and successful, with every attempt read. The latest execution of each of `REQUIRED_JOBS` (three Ubuntu shards and `test-macos`) must succeed. The artefact must be unique, unexpired and match on schema, run and head, and its writer attempt must have run scope. `git merge-tree --write-tree base_sha head_sha` must reproduce `tested_tree`. The workflow blob must resolve, and the run must be unchanged when read again. Any failure gives `fallback: 'matrix'`. | No. The target head must be the merge's second parent. |
| Scope's proof call | `node chain/base-verdict.mjs proof --tip HEAD` passes no backlog allowance, so a main push reuses only on **exact tree equality**. | — |
| Reader exception (`gather` passes `allowBacklog: true`) | For the green-base gate only: the recorded tested tree may differ from the final main tip by a nonempty diff confined to `backlog/`, with backlog lint and the scan passing on a disposable checkout pinned to that tip. docs/BATCH.md: "a parent's own matrix is not transitive proof of the final tip". | No. Main only. |
| Acceptance audit, `ops/acceptance_evidence.mjs` | Runs on Ubuntu shard 1 after the suite. It finds task files under `backlog/` whose status the change closed (`--diff-filter=AM`, `${base}...${head}`, closed at head and not at base; since 2026-11-03 a close leaves the file in place) with status DONE and runs each non-suite check on the checkout. A suite-green criterion is `covered` only when `suite.rev === testedRev`. Otherwise it is `uncovered`: "full-suite evidence is for … the checkout is …". It gates nothing (docs/BATCH.md, "**It gates nothing.**"). | No. Suite coverage must be on the same revision. |

So "validated before main" means one of two things today. Either the PR head's own merge tree executed all
three Ubuntu shards and macOS, or the PR's whole diff is backlog-only and passed lint and scan. On main it can
also mean that a PR run proved the identical tree. The `chain/base-verdict.mjs` proof reuse is main-side
tree reuse. It is not cross-head PR reuse.

**A path under `backlog/` is not proof of harmlessness.** Task files hold acceptance criteria, and the audit runs
their check commands. Suite tests read task files from this repository's `backlog/`:
`tests/operator-docs.test.mjs` asserts `status: BLOCKED` in the open `backlog/en-mv9gskjywb8l.md` and reads the
archived A1 record, and `tests/program-spec.test.mjs` and `tests/voyager-design.test.mjs` read archived records.
A1's own AC2 check is `grep -q '^## Measured'` on its own task file, open or archived. That check fails before
the closing commit writes the section and passes after it. So a closure can change a criterion's result.

## Candidate boundary

Notation: `H1` is an earlier PR head with a completed run `R1`. Its `tested-tree/1` record names base `B1`,
merge tree `X1` and workflow blob `W1`. `H2` is the closing head, whose run `R2` checks out the merge of `H2`
onto base `B2`, with tree `X2`.

**Proposed narrow reuse proof.** None of this exists. R2 may skip its own matrix only if **every** condition
below holds. Otherwise R2 runs the full matrix and macOS in the same run, as a main push does today when its
proof fails.

1. **Same PR, same repository.** R1 and R2 are pull_request runs of `.github/workflows/test.yml` for the same PR
   number, and the head repository is the base repository. A fork, a shared head SHA that maps to several PRs,
   or a run with no PR association all fall back. The repository is private with no forks today; that is an
   assumption, not a proof.
2. **R1 qualifies under the unchanged `judgeProof` rules for H1.** It must be the newest run, completed and
   successful, with every attempt read, and the latest executions of all `REQUIRED_JOBS` successful. Its
   artefact must be present, unique and unexpired, and its merge-tree reconstruction must equal `X1`. A run that
   was cancelled, superseded, in progress, rerun into ambiguity, or red falls back. Because of the branch
   concurrency policy, pushing H2 cancels an R1 still running, so R1 must have finished before H2 was pushed.
3. **Ancestry and an unmoved base.** H1 is an ancestor of H2, so a force push falls back. `B2` equals `B1`. Any
   base movement falls back, backlog-only movement included, since tests read backlog files.
4. **Closure-only delta.** `git diff --name-status --no-renames X1 X2` is exactly two entries: the deletion of
   `backlog/<id>.md` and the addition of `backlog/archive/<id>.md`, for one task. The archived file differs from
   the deleted one only in the front-matter fields that `ops/backlog_cli.mjs ac` and `done` write: `status: DONE`,
   `blocked_reason: null`, one `actuals:` line, and `done: true` on criteria. The body and every criterion
   `command` are byte-identical. Another task, a mint, a route, an evidence document or a body edit (A1's
   `## Measured`, T-MV72Z1BV9W7Q's AC2 evidence paragraph) falls back.
5. **Pinned verifier and workflow.** On a pull_request event the scope job runs the PR's own copy of
   `chain/base-verdict.mjs` and the PR's own workflow. A PR could therefore ship a verifier that accepts anything.
   The reuse decision would have to come from code read at base `B2`, and it falls back when the PR's diff
   (`B..H1`) touches `.github/workflows/`, `chain/base-verdict.mjs`, `ops/acceptance_evidence.mjs`,
   `ops/backlog_cli.mjs`, `package.json`, `package-lock.json` or `tests/helpers/`. `W1` must equal X2's workflow
   blob.
6. **Runner-produced checks on the closing revision.** R2 still runs, on X2: backlog lint, the scan, and the
   acceptance audit of the closing task with every non-suite criterion executed. The suite-green criterion
   needs a **proposed** coverage form, an audit option `--suite-proof` that does not exist. It would name R1's
   `ci-ok`, `X1` and the proof JSON, and record `proof: 'reuse'` in place of today's `proof: 'dependency'`. Today
   `coverage()` returns `uncovered` for any other revision, and that rule is the audit's trust boundary.
7. **The aggregate.** `ci-ok` would need a **proposed** fourth pull_request path (scope output `closure_reuse`,
   job `reuse-closure`; neither exists). The audit step's success is not enough for it, because the script exits
   0 whatever the checks say. That path would have to read the record and require the closing task's disposition
   to be `accepted`. That turns the audit into a gate for these runs, which the overlap study and docs/BATCH.md
   both keep out of scope. Today's `[ "$EVENT" = push ]` line refuses the path.
8. **Main after merge.** The main push's proof selects R2, the newest run for H2. R2 has no executions of
   `REQUIRED_JOBS`, so main falls back to the full matrix and macOS. Main would stay cheap only if the judge
   followed R2's proof back to R1, and that is the transitive proof docs/BATCH.md rejects. **The candidate keeps
   main honest by running main in full.** Main does not inherit reuse.
9. **No suite test reads a task file.** Rule (4) allows a changed status and a changed path. Those are suite
   inputs as soon as a test reads the closing task's file, as `tests/operator-docs.test.mjs` reads
   EN-MV9GSKJYWB8L's. Auditing the closing task's criteria does not cover unchanged suite tests. So the proof
   holds only once no suite test depends on the content or location of a repository task file. That is
   BF-MVF5W26G1LBN's fix, and it is a **prerequisite** of this boundary, not an adjacent tidy-up. Until it lands, a
   metadata-only predicate proves its own predicate and nothing about suite equivalence.

What it keeps: the full local suite and its slot, the hold before marks, marks and closure in the same PR, every
required hosted platform (R1 executed all of them for a tree whose only difference is proved), and a
runner-produced audit of the final revision. What it changes is what "validated before main" means for a PR
head (see Authority).

**Proposed pending-closure audit.** This does not exist either. The runner would audit the criteria of the
task a PR is going to close while that task is still open, on H1, as `pending-closure` records. In the
current serial order closure comes before the first publication, so there is nothing for it to do. In an
overlap order it gives earlier runner feedback on non-suite criteria, but it cannot stand in for the closing
audit: A1's AC2 shows that a criterion can read the closure itself. And without the reuse proof the closing
head still runs a full matrix. On its own it adds audit time to H1 and saves no publication.

**Current serial order.** No new mechanism: the full suite runs, then marks and closure, then a push. A later
head runs a fresh full matrix.

## Failure cases

Every case falls back to a fresh full matrix inside the same run, in the way scope already falls back. A
fallback is never a red result in itself, and never a reason to rerun. The proof JSON would be printed in the
run, as `reuse-verified` prints it today.

| Case | What the proof sees | Result |
|---|---|---|
| Base moved between H1 and H2, including backlog-only merges to main | `B2 ≠ B1` | Full matrix |
| Workflow, verifier, audit, backlog CLI, package or test helper changed anywhere in the PR | Path rule (5) or `W1` mismatch | Full matrix |
| Fork, untrusted head repository, no PR association, or one head SHA on two PRs | Rule (1) | Full matrix |
| R1 cancelled by H2's push (`cancel-in-progress`), still running, superseded, red, or rerun with overlapping or ambiguous attempts | `judgeProof` refusal | Full matrix |
| Tested-tree artefact expired, missing, duplicated, overwritten by a rerun with a different writer attempt, or from another head | `judgeProof` refusal | Full matrix |
| Force push, so H1 is not an ancestor of H2 | Rule (3) | Full matrix |
| The closure also mints, routes or edits another task, or edits the body or a criterion command | Rule (4) | Full matrix |
| `ci.reuse: false`, or an unreadable or malformed config | `readReuse` | Full matrix, and backlog skipping is off too |
| API error, rate limit, permission, or proof above 110000 bytes | Unknown | Full matrix; the token is never widened |
| Audit check fails, times out or is uncovered | Audit row and warning | `ci-ok` red under the proposed path; the task stays not accepted |
| Merge group | — | Always full, as today |
| A reused PR whose main run then fails | Main's own full run | The existing "Disabling unsafe reuse" procedure in docs/BATCH.md: halt dependent dispatch, land `ci.reuse: false`, fix with a regression test, re-enable in a second commit |

**Draft status proves nothing here.** The proof never reads draft state. Any writer can mark a PR ready, and
the overlap study's held-draft is a hold on merging, not evidence. **Merge authority does not change**: a
reused `ci-ok` is still only the required check, and merging still follows AGENTS.md, the yolo rules or the
plan's grant. Failures are recorded where they are today: the run log, the audit artefact and its warnings, the
unit's `unit-end` and its `ci_attempts`. Recovery is the ordinary path: push a fix, which gets a fresh proof or
a fresh matrix.

**Serial versus overlap use.** In the serial order, a closure-only head after green comes up only when closure
waits on hosted evidence. Overlap would create one in every unit. The proof's rules are the same in both, but
overlap also needs the held draft from the overlap study, because the local result has to precede the closing
push. Reuse does not relax that hold.

## Cost and attempts

**How often the narrow proof would apply.** [pr-closure-evidence-reuse.json](pr-closure-evidence-reuse.json)
covers PRs #389–#430: 42 PRs, 59 pull_request publications and 17 follow-up publications, each classified by
the diff between consecutive published heads:

| Delta from the previous published head | Follow-ups | Previous head green? |
|---|---:|---|
| Non-backlog paths (fixes, `docs/plans/…` evidence files, runbooks) | 14 | 10 green, 4 red |
| Backlog-only, but not only the closing task's file (#418's closure plus a mint and a route, #420's mint) | 2 | both red |
| Only the closing task's own file pair (#412) | 1 | green, but the body changed and the next publication changed docs |

Under rule (4), **no follow-up qualifies, and no hosted matrix would have been saved**. Loosening the rule to
the closing task's file with any body change admits #412's intermediate publication (run 39095087890). If that
run had also met rules 1–3 and 5, which the record does not verify (its base was not recorded here), skipping
its matrix would have saved **one execution**. The later full run on the final head would then have kept main's
ordinary reuse, so the main shift below would not have applied. So **intermediate reuse** differs from
**final-head reuse**: only the final head's run is what main's proof reads. The loose rule admits a body
change, which A1's AC2 shows can change a criterion's result, so it is not the boundary proposed here. #412 is
also the merged exception that the validation report leaves out of its accepted denominator. The backlog-only
cases come after red runs, which reuse can never carry.

**What a reused publication costs.** It is still a workflow run: scope, then lint, the scan and the audit on
X2, then `ci-ok`. Four recorded backlog-only PR runs (lint and scan, no audit) took **46–60 s** from run
creation to `ci-ok`, and #410's took 57 s. The acceptance-audit step alone took **0–80 s** on Ubuntu shard 1
across the recorded runs (80 s on #400's closing run 39008470260, 77 s on #404's) and 26 s on #429. The audit
needs the job's checkout and `npm ci` as well. Proof gathering on a PR (run pages, attempts, jobs, artefact
download) has not been measured. A reused closing publication is therefore about one to two and a half
minutes. **It is not free.**

**Where the matrix goes (final-head reuse).** Today, after a full PR run, main's verified reuse reaches `ci-ok` in 25–34 s
(median 29 s, n = 11, `statistics.merge_reuse_since_C2_s`). Under the candidate, main runs in full: about
`C` (476 s in the one three-shard observation, [overlap-local-suite-ci-refresh.json](overlap-local-suite-ci-refresh.json)).
In a program the next unit's green-base gate waits for that run. Per qualifying unit:

- PR side: `C − C_reuse`, about 476 − (60 to 150) s, so roughly 326–416 s sooner to a green `ci-ok`.
- Main side: `C_main − 29 s`, roughly 450 s longer before the base is green, on comparable runs.

The net wall time for the next unit is about zero or negative. **Compute and macOS minutes move from the PR
run to the main run; they are not saved.** Only a transitive main proof would keep both savings, and that is an
operator decision.

**Overlap with reuse.** Held-draft overlap plus reuse takes `max(Q + L, C1) + C_reuse`, against serial
`Q + L + C`. With the historical `L = 703.466 s`, `Q = 0` and `C = 476 s`, that is about 763–853 s against
1179.466 s. This is arithmetic on inputs from different units, not a measurement, and it still leaves the main
shift above. **Every unit publishes at least twice.** The 1.35 rule (EN-MV9GSKJYWB8L: more than 1.35 attempts
per PR over ten accepted units) uses the attempt sum of non-cancelled runs from `chain/briefs/AGENT.md`. With a
reused publication counted, as it must be because it is a non-cancelled run, ten accepted units give at least
**20/10 = 2.00**. That is above 1.35 with no defect at all, so the reversal would fire the first time it is
evaluated after rollout. Leaving reused publications out of the count would change the metric, which is an
operator decision. Any trial would keep the publication/rerun/cancellation breakdown, add a "reused" category,
and keep every publication in the count.
Since T-MW1G3UHXXI25 (2026-11-12) the brief records `orbit chain ci-rounds` instead: the `test` workflow's executed
attempts through the first green `ci-ok`, so a green first publication now counts 1 and a later one is not added.

**Serial order with reuse.** A qualifying unit still needs a second publication, so the count does not change
from today. The record holds no qualifying unit.

## Authority

These are **operator decisions**. The agent has not taken any of them and does not recommend taking them now:

1. **What "validated before main" means for a PR head.** Today the head's own merge tree executed the matrix
   and macOS, or the PR is backlog-only. The candidate adds: an ancestor head's tree executed them, and a pinned
   verifier proved the difference is closure-only. That changes the current trust boundary.
2. **The audit's coverage rule.** Accepting another revision's aggregate as `covered` (the proposed
   `--suite-proof` and `proof: 'reuse'`) moves the boundary that docs/BATCH.md sets: `runner.by: ci` is
   executed proof, and coverage is a dependency on the same revision.
3. **A transitive main proof.** Keeping main cheap after PR reuse means reversing "a parent's own matrix is not
   transitive proof of the final tip".
4. **Counting reused publications against 1.35.** Preserving the rule makes overlap fail it by construction.
   Changing it changes EN-MV9GSKJYWB8L's post-rollout semantics.
5. **Trusting the verifier's code.** Loading the verifier from the base rather than from the PR's checkout
   departs from today's model, in which the PR's own workflow and scripts decide its scope. That needs a trust
   review whether or not reuse ships.
6. **Making the audit gate a run.** The proposed `ci-ok` path has to fail on a `not-accepted` disposition. Today
   the audit gates nothing until twenty accepted units have been measured (docs/BATCH.md). Gating it for reused
   runs is a change to that rule.

What stays with the agent: this analysis, the found-work bug below, and any later technical design inside
limits the operator sets. Draft status, yolo rules and grants confer no evidence authority. The macOS placement
trial and EN-MV9GSKJYWB8L's release stay where they are.

**Found work.** Rule (4)'s premise exposed an existing gap. Today a backlog-only pull request runs only lint and
the scan, but suite tests read live task files: `tests/operator-docs.test.mjs` asserts that the open
EN-MV9GSKJYWB8L is BLOCKED. A backlog-only change to such a file can reach main green and turn the next full
run red. That is minted as BF-MVF5W26G1LBN. It is worth fixing for today's backlog-only path, and it is also
rule (9)'s prerequisite for any future reuse design.

## Critique

The cross-provider review is saved in
[pr-closure-evidence-reuse.socrates-codex.md](pr-closure-evidence-reuse.socrates-codex.md), and each finding has
a disposition in [pr-closure-evidence-reuse.dispositions.md](pr-closure-evidence-reuse.dispositions.md). Claude
wrote the study. Codex gave one read-only Socrates turn on the draft. It supported the deferral, and it pressed on
four points. It refuted the draft's claim that a looser rule saves nothing (#412's intermediate run). It found
that unchanged tests can read the closing task's path and status, which makes BF-MVF5W26G1LBN a prerequisite. It
noted that the audit step exits 0, so a reuse path would have to gate on dispositions. And it asked for the
result to be framed as a bounded deferral. This revision takes all four on board, and the dispositions record
each one. The reviewer did not review an implementation, because none exists.

The claim checks in `tests/operator-docs.test.mjs` pair this study's present-tense claims with the workflow,
the tested-tree judge, the acceptance audit, the backlog CLI and the recorded runs. They also check that each
proposed name is absent from the source. The AC1 heading check proves structure only. `tests/operator-help.test.mjs`
still applies, though this study adds no operator command.

## Recommendation

**Keep the current serial order.** Do not implement the narrow reuse proof, the pending-closure audit, or an
overlap with either.

- **Evidence.** In 42 recorded PRs (59 publications) no follow-up publication met the strict closure-only rule.
  A looser rule would have admitted at most one intermediate run, in the exception PR #412, with its other
  conditions unverified. The proof is not safe while suite tests read task files (rule 9). Reuse on the final
  head moves that matrix to main, where today's 25–34 s reuse would become a full run. Overlap with reuse
  publishes at least twice per unit, so the preserved 1.35 rule would fire immediately.
- **Assumptions left open.** The delta classification is limited to these 42 PRs and their publication habits.
  The cost of a reused publication is estimated from backlog-only runs and audit steps, not measured. Proof
  gathering on a PR is unmeasured. C and `C_main` are each one observation per configuration. The repository has
  no forks today. Agents might close more often after hosted evidence in future, which would change the counts.
- **Reconsider only when** BF-MVF5W26G1LBN has landed, and either recorded runs show qualifying closure-only
  follow-ups after green heads at a rate that outweighs the main shift, or the operator first decides
  questions 1–6 above. The design must then answer rule (5)'s verifier trust and the failure table with tests.

This is a bounded deferral. It does not prove that reuse cannot save hosted work; intermediate reuse in
particular stays an open question. No implementation task is minted for reuse, since this study recommends
against implementing it now. The one found-work task is the existing backlog-only gap above, which stands
whatever is decided about reuse.
