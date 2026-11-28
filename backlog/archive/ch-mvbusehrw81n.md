---
id: CH-MVBUSEHRW81N
title: "macOS validates pull requests again as a bounded trial; main and the green-base gate reuse a PR run's evidence only on its recorded tested tree with unambiguous execution-level proof, every missing, inconsistent or ambiguous proof runs the full matrix, and a revision-bound switch disables all reuse"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [ CH-MVBT0995Y5FA ]
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml: a pull request run executes scope, both Ubuntu shards and test-macos and ci-ok requires all three; scope on a pull request writes the tested-tree artifact (schema tested-tree/1: run_id, writer_attempt, head_sha, base_sha, merge_sha, tested_tree, workflow_blob; overwrite) and prints it; scope on a push whose merge commit has a second parent runs node chain/base-verdict.mjs proof and outputs proven=true only when the judge proves it, and then the one-step reuse-verified job runs, prints the judge's JSON and test and test-macos are skipped; every other case runs the full matrix and test-macos; merge groups always run the full matrix and test-macos; a backlog-only push runs lint and scan only unless reuse is disabled, in which case it runs the full matrix and test-macos too; ci-ok accepts exactly one of backlog, reuse-verified, or matrix plus macOS; scope's permissions are exactly contents: read and actions: read; no actions/checkout step sets ref. tests/ci-workflow.test.mjs pins each case through the aggregate harness and a scope fixture with injected gh responses, asserts the safeguard cases with test-macos's event condition both ways (trial on, trial reverted) so a revert of the placement commit cannot drop them, and fails on the parent commit; the extracted scripts pass shellcheck -S warning."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "chain/base-verdict.mjs exports the proof judge that scope and the green-base verdict share. Proof requires, in order: the reuse switch (ci.reuse in the judged tip's .orbit/config.json; false, unreadable or malformed disables every reuse form including backlog-only inheritance); the newest pull_request run of test.yml for the merged head, which must be completed and success (a newer failed, cancelled or running run is never skipped over); all jobs of all attempts read with pagination, executions keyed by their timestamps, the effective execution of test (ubuntu-latest, 1), test (ubuntu-latest, 2) and test-macos being the latest completed one and success, with its executing attempt derived from the attempts' run_started_at; the run re-read after gathering and refused on any change of status, conclusion, run_attempt or updated_at; the artifact present, unexpired, schema tested-tree/1, naming this run_id and head_sha; the recorded tested_tree reproduced by git merge-tree --write-tree base_sha head_sha as a clean merge (or, without that git feature, base_sha an ancestor of head_sha and tested_tree equal to the head's tree), and workflow_blob resolving to the tested tree's .github/workflows/test.yml; and tested_tree equal to the judged tree, or, for the reader only, differing only under backlog/ with lint and scan succeeding on a checkout pinned to the tip, compared directly with the final tip through any first-parent walk. The verdict is green via tree or tree-backlog only on that proof, green via run on the tip's own completed matrix-and-macOS run, pending while a main run lacks proof or is executing its own tests, red when it failed, unknown on cancelled, missing or unreadable evidence; the pre-change head-tree reuse paths yield pending or unknown; detail names run id, executing attempts, job ids, tested tree, workflow blob and switch state, and the proof output embeds the raw responses relied on. tests/base-verdict.test.mjs pins every case over pure fixtures and injected gh/git runners, including the observed re-run 38704568701's job lists with only URL identity redacted (operator-approved 2026-10-17), a run that changed between reads, a newer failed run, pagination beyond one page, artifact of another run or schema, an expired artifact, a merge-tree mismatch, a workflow-blob mismatch, moved base, partial and full reruns, missing and cancelled jobs, API and permission failure, switch off, pending and red precedence, backlog-only with lint or scan failing, and merge groups."
    check:
      command: node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Ambiguous execution provenance rejects reuse. The timestamp reconstruction of executions is grounded in one observed re-run and GitHub's documented filter semantics, not a universal guarantee, so the judge returns not proven, and both consumers select full validation, whenever a required job's listing lacks started_at or completed_at or carries an unparsable one, whenever two listings of one job name have the same timestamps but different conclusions or different timestamps that cannot be ordered, whenever an execution's started_at precedes every attempt's run_started_at or falls between attempts in a way that no single attempt contains it, whenever the attempts' run_started_at values are missing, unordered or fewer than the run's run_attempt, or whenever the artifact's writer_attempt exceeds the run's run_attempt. A legitimate re-run that loses the optimisation is the intended outcome; uncertain evidence is never accepted. tests/base-verdict.test.mjs proves each of these cases negatively (not proven; fallback selected), and tests/ci-workflow.test.mjs proves that scope's fallback runs the full matrix and test-macos on each such judge output."
    check:
      command: node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/BATCH.md ('CI concurrency budget' and the base-verdict section) says: macOS validates pull requests as a bounded trial (dated); main and the green-base gate reuse a PR run's evidence only on its recorded tested tree with unambiguous execution-level job proof; what makes proof fail, including ambiguous provenance, and that every failure runs the full matrix and macOS; the backlog-only exception (reader only; lint and scan on the pinned tip); the reuse switch and the ordered safety procedure (halt dispatch, disabling commit, fix, install, re-enable); that performance rollback reverts the placement commit while the safeguards stay, which is distinct from disabling unsafe reuse; and what the trial measures and that RS-MVA7HZQGJ4PK reports it. AGENTS.md's CI sentence names macOS on pull requests. chain/base-verdict.mjs's header states the new rule. Nothing the docs say is now wrong."
    check:
      command: grep -q 'tested tree' docs/BATCH.md && grep -q 'bounded trial' docs/BATCH.md && grep -q 'reuse-verified' docs/BATCH.md && grep -q 'ci.reuse' docs/BATCH.md && grep -q 'macOS' AGENTS.md
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "Review item, pre-merge observations only: docs/plans/validation-delivery/ci-evidence/CH-MVBUSEHRW81N.md opens with the configuration id this task will start, the installed revision and the workflow blob, and records this task's own pull request run (macOS on the PR: each job's created, started and completed times, which job bounded ci-ok, the tested-tree artifact's contents, attempts), the proof judge run from the worktree against that run with the expected merge tree (or the statement that main moved and the dry run could not predict it), the installed reader's verdicts over the new run shapes as observed from a scratch copy of its revision's chain/base-verdict.mjs, and the trial's measurement fields with every post-merge field marked not yet observed and its capture assigned to activation checkpoint C and RS-MVA7HZQGJ4PK. No figure is presented as a saving."
    check:
      command: test -s docs/plans/validation-delivery/ci-evidence/CH-MVBUSEHRW81N.md && grep -q 'tested_tree' docs/plans/validation-delivery/ci-evidence/CH-MVBUSEHRW81N.md && grep -q 'not yet observed' docs/plans/validation-delivery/ci-evidence/CH-MVBUSEHRW81N.md
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes once on the final implementation revision through the installed slot (orbit load run --priority side -- npm test); the closing commit after it changes only docs, criteria and the task's archive and is revalidated with the scan, review-inventory and operator-docs tests and the backlog lint."
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: faster accepted delivery with quality preserved. A tip is never green without a successful macOS execution on the exact tree it reuses, and uncertain evidence is never accepted.**

Validation delivery runbook row 6b; depends on CH-MVBT0995Y5FA (row 6a). Dispatched after 6a lands and before
#7; alone in the CI workflow and base-verdict chain; activation checkpoint C follows it before any dependent
dispatch. Operator decisions 2026-10-17: option A as a bounded trial; one task, two ordered commits; dispatch before
#7; actions: read on scope only; trial through the qualification stage, reviewed at S2; ambiguous execution
provenance rejects reuse.

## Why

Since the macOS split (CH-MV9F0FMRN54S) every merge waits 7m27s–8m07s after landing for main's macOS job before
the tip has complete platform evidence (main runs 38875867314, 38895755822, 38901989252, 38994542597). In the three
full-matrix pull request runs and one main run on record before the split (38859645986, 38861237281, 38867025786,
38862621182) the macOS job (400–472 s) finished before the slowest Ubuntu shard (528–706 s). Whether validating on
the pull request shortens the path to trustworthy evidence is what this trial measures; no saving is assumed.

The S1 revisit (docs/plans/validation-delivery/SOCRATES-S1-REVISIT-MACOS.md: two cross-provider critiques and
their dispositions) found that today's reuse compares the merge commit's tree with the pull request head's tree
rather than the tree the run checked out, reads only successful job names, and judges a pending main run green on
head-tree equality; that a re-run's latest-attempt job list re-lists carried-over jobs under the new attempt with
their old timestamps (observed on run 38704568701), so a job's run_attempt does not identify its executing attempt;
and that a safety rollback must switch reuse off for both consumers at once. The safeguards here close those
regardless of where macOS runs and stay if the placement is reverted.

## Design

**Placement (commit 2, the trial):** test-macos runs on pull requests and ci-ok requires it there beside the two
Ubuntu shards. A push to main whose merge commit's tree is verified to be the tree a successful PR run executed on
both platforms runs the one-step reuse-verified job and no tests; every other push and every merge group runs the
full matrix and macOS.

**Safeguards (commit 1; stay whatever happens to placement):**

- Tested-tree record: on a PR run, scope (on the merge-ref checkout) writes artifact `tested-tree` (overwrite):
  `{ schema: "tested-tree/1", run_id, writer_attempt, head_sha, base_sha, merge_sha: github.sha,
  tested_tree: HEAD^{tree}, workflow_blob: HEAD:.github/workflows/test.yml }` and prints it.
- Proof judge (`chain/base-verdict.mjs proof`, pure over gathered facts, one implementation for scope and the
  reader), for a judged commit T with second parent H, in order: (1) the reuse switch from `T:.orbit/config.json`;
  (2) the newest pull_request run of test.yml with head_sha H, required completed and success, never skipping a
  newer failed, cancelled or running run; attempts 1..n read for run_started_at; (3) all jobs of all attempts
  (`?filter=all&per_page=100`, paginated), executions keyed by (started_at, completed_at), carried-over listings
  recognised as the same execution, the effective execution per required job the latest completed one, required
  success, executing attempt the greatest k with run_started_at(k) at or before started_at; (4) the run re-read
  after gathering and refused on any change; (5) the artifact present, unexpired, schema tested-tree/1, naming this
  run_id and head_sha; (6) `git merge-tree --write-tree base_sha head_sha` a clean merge reproducing tested_tree
  (fallback without that git feature: base_sha an ancestor of head_sha and tested_tree equal to the head's tree),
  and workflow_blob resolving from the tested tree; (7) tested_tree equal to T's tree (the only form scope applies)
  or the reader's backlog-only exception; (8) output `proven`, the reason, and the raw run, attempts and job
  responses relied on, printed by reuse-verified so the decision is auditable from the run alone. Any API or
  permission error, missing object, unparsable field, or ambiguity named in AC3 is not proven.
- Why the reconstruction is bounded this way: GitHub documents that a re-run uses the original event's GITHUB_SHA
  and that `filter=all` returns every execution while `latest` returns the most recent execution; the one observed
  re-run showed carried-over jobs re-listed under the new attempt with new job ids and old timestamps. That is
  evidence for the rule, not a guarantee, which is why AC3 rejects every shape the rule cannot classify.
- Reader: green via tree or tree-backlog only on the proof judge; a completed successful main run containing
  reuse-verified and ci-ok is complete evidence; a pending main run without proof is pending; a main run executing
  its own matrix keeps newest-run precedence; the pre-change head-tree reuse paths are removed.
- Backlog-only exception (reader only): `git diff --name-only --no-renames -z tested_tree T^{tree}` non-empty and
  every path under backlog/, and on a disposable checkout pinned to T both `node ops/backlog_cli.mjs lint` and
  `node --test tests/scan.test.mjs` succeed; then the code outside backlog/ is byte-identical to what the run
  executed on both platforms. Lint or scan failure is red; unreadable is unknown; any other path means no reuse.
  Through a first-parent walk the proof's tested tree is compared with the final tip directly, never transitively.
- Workflow: scope gets `permissions: { contents: read, actions: read }` and nothing else; reuse-verified replaces
  tree-equal; with reuse disabled scope forces the full matrix and macOS even for backlog-only pushes.

## Plan

1. Red first (tests/base-verdict.test.mjs, tests/ci-workflow.test.mjs): every case AC1–AC3 name, with the observed
   re-run's job lists as fixtures and the ambiguous-provenance shapes as negative cases.
2. Commit 1, safeguards: the record step in scope (PR); `proof` in chain/base-verdict.mjs (gather: run selection,
   attempts, paginated jobs, re-read, artifact via `gh run download -n tested-tree` into a temp dir, merge-tree
   corroboration, switch; judge: pure); scope on pushes (setup-node, npm ci, permissions, GH_TOKEN) calls it;
   reuse-verified replaces tree-equal while ci-ok still requires test-macos on pushes; the reader uses the judge;
   docs for commit 1.
3. Commit 2, placement: test-macos on pull_request; ci-ok requires it on PRs and no longer on a reuse-verified
   push; proof requires the macOS execution; docs and the AGENTS.md sentence.
4. Targeted checks, shellcheck on the extracted scripts, independent read-only review, one slot suite on the
   implementation revision.
5. Push, open the PR, no auto-merge. Watch checks (`gh pr checks <n> --watch --interval 60 --fail-fast`). Read the
   PR run (the first macOS-on-PR observation) and the artifact; run the judge from the worktree against it; run the
   installed reader's copy over the new shapes; write the evidence record (AC5) with post-merge fields marked not
   yet observed.
6. Closing commit: evidence record, criteria marked, task archived; push; inspect the repeated PR run (the second
   observation); merge once. After the merge, write the Landing evidence section of the PR body: main's run
   (scope's proof line, reuse-verified executed, no tests run, whether actions: read took effect), the new reader's
   verdict on the merged tip and the old reader's. If the grant was refused or the proof read failed, the fallback
   must have run the full matrix and macOS: record it and route the permissions question; do not widen the token.

## Trial bound and measurement

From this task's merge through the qualification stage; RS-MVA7HZQGJ4PK reports it and S2 reviews it. Per merge:
final-push to ci-ok; ci-ok to merge; merge to trustworthy verdict (new reader green); each job's queue time with
macOS singled out (five concurrent macOS jobs); which job bounded ci-ok; macOS failures on pull requests with cause
class (defect, timing fixture, infrastructure) and recovery time; fallbacks on main with their cause, including
ambiguous-provenance rejections; macOS minutes per merge; the same spans under C0/C1 from #3–#6 and the pre-split
runs. No rate is assumed from any earlier window. Safety trigger (immediate, see Rollback): a tip judged green
without a successful macOS execution on its recorded tested tree, or a proof accepted that its record cannot
substantiate. Everything else is reported at S2.

## Rollback

Two distinct actions. Performance rollback (the placement disappoints): `git revert` of commit 2; macOS returns to
pushes and merge groups; the safeguards stay, as tests/ci-workflow.test.mjs asserts with the macOS event condition
both ways. Disabling unsafe reuse (a false green or an unsubstantiated proof): halt dependent dispatch and stop any
program at its next boundary; land `ci.reuse: false` in .orbit/config.json (its own PR run executes the full matrix
and macOS; from then on every push validates fully and the reader is green only via run); fix with a regression
test; `orbit update` at an idle boundary; re-enable by a second commit. The installed reader is replaced at
activation checkpoint C after this task lands; until then its verdicts are the observed older behaviour recorded in
the evidence file (green via tree on head-tree equality in every pending or test-skipping main shape), not a
guarantee. Post-merge evidence is captured at checkpoint C by the coordinator and carried by RS-MVA7HZQGJ4PK.

## Not in scope

The Ubuntu setup (CH-MVBT0995Y5FA), shard balancing and timings, test-file concurrency, local suite ordering,
chain-isolation's nested run, the required ci-ok check, the ruleset, runner purchases.

## Decisions

Agent decision (2026-10-17, yolo): one task with two ordered commits, safeguards then placement, with performance rollback as a revert of the placement commit and disabling unsafe reuse as the revision-bound switch. Why: the operator chose the one-task form, and a single revert must neither drop the safeguards nor be the only answer to a false green. Alternatives: two tasks (rejected: the operator chose one task, since two would add a pull request cycle for the same validated change); one commit (rejected: reverting the trial would remove the tested-tree and execution safeguards).

Agent decision (2026-10-17, yolo): one proof implementation in chain/base-verdict.mjs called by scope and by the reader, reading the reuse switch from the judged tip. Why: the trust rule must not diverge between the workflow and the green-base gate, a pure judge is testable over fixtures, and a tip-bound switch is reproducible. Alternatives: bash and jq inside scope (rejected: two implementations of the same rule); a repository variable as the switch (rejected: not revision-bound, invisible to a checkout-based reader).

Agent decision (2026-10-17, yolo): executions are reconstructed from all attempts' job lists by timestamps against each attempt's start, every unclassifiable shape rejects reuse, and the artifact is corroborated by recomputing the merge tree from base_sha and head_sha. Why: the observed re-run re-lists carried-over jobs under the new attempt with old timestamps, one observation is not a guarantee, and tree equality alone cannot validate a mistaken writer. Alternatives: trust the job's run_attempt (rejected: it labels carried-over listings with the new attempt); require all jobs re-executed in the latest attempt (rejected: refuses a legitimate failed-job rerun on the same commit, but ambiguity still rejects).

Agent decision (2026-10-17, yolo): a new job name reuse-verified instead of reusing tree-equal. Why: the reader must tell verified full reuse from the earlier tree-equal runs that carried Ubuntu-only reuse. Alternatives: keep tree-equal (rejected: ambiguous in the jobs API); signal through ci-ok's output (rejected: job outputs are not readable through the jobs API).


Operator decision (2026-10-17): redact repository owner/name only in the observed rerun fixture's URL fields;
preserve all execution data exactly and record original response hashes. This is the approved exception to
"verbatim" in AC2 and the test plan, required by AGENTS.md's generality rule.

Agent decision (2026-10-17, yolo): support ci.reuse in the central config schema and reject misspelled ci keys in the revision reader. Why: the disabling commit must remain usable by Orbit and malformed switches must fail closed. Alternatives: accept an unrecognised config key (rejected: breaks config consumers); keep a separate switch file (rejected: contradicts the revision-bound config design).

Agent decision (2026-10-17, yolo): recheck newest PR selection and main run snapshots, flush CLI JSON, and reject proof transport above 110000 UTF-8 bytes before selecting reuse. Why: changing API snapshots and runner string limits must not create false greens or break the fallback path. Alternatives: trust the first status read (rejected: a rerun races it); pass unlimited proof through a job environment variable (rejected: Linux limits each string to 128 KiB).
