# Socrates S1 revisit — platform-evidence trust (macOS placement), 2026-10-17

The runbook requires revisiting the design gate for a material change to platform coverage or evidence trust.
This record covers that revisit for runbook row 6b (CH-MVBUSEHRW81N). Two cross-provider critiques ran through
Orbit's Socrates wrapper with Codex (profile `default`, SHA-256
`a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718`, skipped parts none), read-only against the dev
worktree. The reviewed notes, the critiques and the full checksum list live in the configured ideas directory, folder
`rs-mva7-prelim-2026-10-17/` (`MACOS-PLACEMENT.md`, SHA-256 prefix `b0ea4a8e`; `A-REVISIONS.md`, prefix `0d62d88e`;
`SHA256SUMS`). The critique texts below are verbatim except that local file links are rewritten as
repository-relative paths.

**Operator decision (2026-10-17):** option A as a bounded trial; one task with two ordered commits (safeguards, then
placement); dispatched after row 6a lands and before #7; `actions: read` on the `scope` job beside read-only
repository access and nothing broader; trial through the qualification stage, reviewed at S2; ambiguous execution
provenance rejects reuse. Performance rollback (revert the placement commit; safeguards stay) is distinct from
disabling unsafe reuse (the revision-bound switch). S2 remains conditional on the trial's measurements.

## Part 1 — critique of the placement options (03:01 UTC, 1.0 min)

The note compared: (C) the status quo (macOS after merge), (A) macOS required on the pull request with reuse on
`main`, (B) macOS advisory on the pull request with conditional reuse, asking for examination of cancelled or
unfinished PR jobs, reruns, exact tested-tree identity, ambiguous or missing evidence, fallback `main` validation,
the trust path, the time-to-trustworthy-evidence metric and cost; it did not use the 2026-10-05..08 window
(8 of 110 completed `main` runs failed on macOS timing fixtures) as a future probability.

> 1. **The problem is real for Orbit's operator and sequential BATCH units.** Complete platform evidence gates
> subsequent work. The supplied report (§§4–5, ideas folder) records 7m34s–8m07s after merge for tasks #3–#5. Moving
> macOS earlier could remove that serial wait. This establishes an Orbit delivery problem, not a demonstrated
> bottleneck for every adopting project.
>
> 2. **Much already exists.** `backlog/archive/ch-mv9f0fmk9u1x.md` implemented tree-equal reuse;
> `backlog/archive/ch-mv9f0fmrn54s.md` deliberately moved macOS after merge; `backlog/archive/en-mv9avsekqun6.md`
> added backlog-only reuse. A revisits an explicit operator decision; B adds new cross-run evidence selection.
> Qualification already belongs to `backlog/rs-mva7hzqgj4pk.md`.
>
> 3. **Several claims need correction or proof.**
>    - **Tree identity:** main=head does not establish main=tested-PR-tree. GitHub's default PR checkout tests a
>      synthetic merge commit; the reader (`chain/base-verdict.mjs`, around line 160) records head trees and
>      successful job names, not checkout-tree provenance. This is an existing assumption affecting A too.
>    - **Fallback precedence:** the legacy path (`chain/base-verdict.mjs`, around line 98) returns green during a
>      pending main run when full-platform PR proof exists. B's promised "pending while fallback runs" therefore
>      requires changes, especially if PR macOS finishes after fallback starts.
>    - **Merge timing:** `ci-ok` already needs `test-macos` (`.github/workflows/test.yml`). Merely enabling
>      advisory macOS makes it wait; unchanged Ubuntu-bound merge time requires different dependencies.
>    - **Evidence/sample:** report §4 contains three full-matrix PR runs; the fourth full-matrix run is main. It
>      documents 12 runs through #5, not the additional #6 observations. The proposed metric also needs final-push
>      timestamps, rather than PR-open timestamps.
>    - **Reruns:** newest-run ordering is insufficient provenance. Preserve run, attempt, job, workflow revision and
>      tested tree; distinguish carried-over success from re-execution. GitHub provides attempt-specific jobs.
>
> 4. **The biggest risk is falsely declaring a tree proven.** Prefer a bounded A trial with verified tested-tree
> reuse and full main validation whenever proof is absent. B's "wait for completion, ignore failure" variant still
> needs the evidence machinery. Under the reported timings, successful A/B reuse could save roughly seven minutes; C
> pays PR wait + merge + main macOS. As Ubuntu accelerates, A becomes macOS-bound; nonwaiting B increasingly falls
> back, matching C's latency while consuming extra macOS capacity. A also pays per fix-up push. Pin both test suites
> against moved bases, workflow changes, partial reruns, missing/cancelled jobs, API failures, fallback pending/red
> precedence and merge groups. Read-only API access is reasonable; any uncertainty must select fallback. Persist the
> selected proof for audit.
>
> 5. **Ready for a bounded idea, not B implementation.** The note appropriately leaves selection open. Revisit S1:
> the runbook explicitly includes evidence-trust changes. Qualification should measure final-push→complete verdict,
> accepted units/hour, fallback frequency, duplicate minutes, queueing and macOS defect recovery after Ubuntu
> optimizations.

| # | Finding | Disposition |
|---|---|---|
| 1 | Real problem for the operator and sequential units; not shown for adopting projects. | Accepted; no claim about adopting projects. |
| 2 | A revisits CH-MV9F0FMRN54S; B adds cross-run selection; RS-MVA7HZQGJ4PK owns qualification. | Accepted; the operator revisited that decision; RS-MVA7HZQGJ4PK is extended by name in the runbook. |
| 3a | Tree identity: head-tree equality is not tested-tree identity. | Accepted; the PR run records its tested tree and reuse compares the merge commit's tree with it (task AC1–AC2). |
| 3b | Legacy path returns green on a pending main run. | Accepted and verified in the reader; under A the pre-change head-tree reuse paths are removed. |
| 3c | `ci-ok` already needs `test-macos`. | Accepted and verified in the workflow; the design states the dependency changes. |
| 3d | Sample: three PR runs and one main run; final-push timestamps. | Accepted; corrected in the task's Why and the metric. |
| 3e | Reruns need run, attempt, job, workflow and tested tree; distinguish carried-over success. | Accepted; see Part 2 (observed re-run) and task AC2–AC3. |
| 4 | Prefer a bounded A with verified reuse and full main validation when proof is absent; pin the listed cases; persist the proof. | Accepted; changed the recommendation from B to A. |
| 5 | Revisit S1; measure the listed quantities at qualification. | Accepted; this record is the revisit; the runbook's measurement section lists the quantities. |

## Part 2 — critique of the concrete revisions (03:38 UTC, 1.2 min)

The note set out, after the operator's review of the first draft: the two rollbacks (performance versus disabling
unsafe reuse by a revision-bound switch), the publication sequence (one pull request, criteria for observed facts
only), execution-level proof built on the observed re-run 38704568701 (whose attempt-2 job list re-lists carried-over
jobs with `run_attempt: 2`, new job ids and their original timestamps) and GitHub's documented `filter` semantics and
same-`GITHUB_SHA` rule, the installed older reader's behaviour against the new workflow, and the backlog-only
exception.

> 1. **The problem is real for Orbit's sequential BATCH workers and operator.** Waiting for platform evidence delays
> the next unit; `backlog/archive/en-mv9avsekqun6.md` records approximately eleven-minute waits. That establishes the
> problem, not the proposed placement's net saving: moving macOS back onto PRs needs the bounded measurement trial.
>
> 2. **Much already exists.** `backlog/archive/ch-mv9f0fmrn54s.md` implemented post-submit macOS and platform-aware
> verdicts; EN-MV9AVSEKQUN6 added backlog-only reuse and pinned-tip lint. `chain/base-verdict.mjs` (around line 75)
> still compares head trees and successful job names. Tested-tree artifacts, execution reconstruction and the reuse
> switch are new. `backlog/rs-mva7hzqgj4pk.md` already owns the measurement decision; extend it explicitly.
>
> 3. **Several corrections remain necessary.**
>    - **R3 needs a consistent, complete snapshot.** Select the newest run of the intended workflow first, then
>      require success—not the newest successful run. Paginate jobs: GitHub's API defaults to 30 entries. Re-read run
>      status/attempt after gathering and reject changes; otherwise a rerun can start between the successful-run read
>      and subsequent evidence reads. Preserve raw responses supporting the timestamp reconstruction; one reported
>      observation is not a documented timestamp-identity guarantee.
>    - **Artifact consistency needs explicit checks.** R3 validates schema/run/head but leaves `merge_sha` and
>      `workflow_blob` unchecked. Require the recorded tree and workflow blob to resolve from the recorded checkout
>      commit, and bind that commit to execution evidence. Tree equality cannot independently validate a mistaken
>      artifact writer.
>    - **R4's fallback row is wrong.** With a successful full-platform PR and equal head/tip trees, the old reader
>      (`chain/base-verdict.mjs`, around line 98) returns green while main is pending—even when main is running
>      fallback tests.
>    - **R2 still overclaims unless criteria change.** The draft AC4 includes post-merge evidence; AC5 requires a
>      suite on the final revision. A boolean criterion cannot be "partly done." Rewrite those criteria before
>      archiving. Landing evidence has a reasonable home, but make its later capture an explicit obligation.
>    - **R5 bounds paths, not all validation.** Backlog lint alone omits the separate secret/generality scan required
>      by the workflow (`.github/workflows/test.yml`, the backlog job). Require both before granting backlog reuse,
>      and compare the proof tree directly with the final tip through every ancestry walk.
>
> 4. **The biggest risk is an unjustified green verdict during transition or rollback.** Tip-bound configuration is
> appropriate for reproducibility, but cannot stop an older installed reader or already-running work. Halt dependent
> dispatch immediately on a safety trigger; then land the disabling commit. Explicitly make disabled reuse override
> backlog skipping too. Checkpoint C is necessary: verify installed revision and negative fixtures, not merely a green
> detail string. Keep #7 to read-only preparation until C, consistent with the runbook.
>
> 5. **Ready for a revised backlog task, not dispatch unchanged.** The smallest worthwhile version is the proposed two
> implementation commits, conservative fallback, explicit activation gate and qualification-stage trial. Keep S2
> conditional; resolve proof completeness, criterion wording and emergency dispatch suspension before publication.

| # | Finding | Disposition |
|---|---|---|
| 1 | Real problem; the trial measures the placement's net effect. | Accepted; the task makes no saving claim. |
| 2 | Existing work; extend RS-MVA7HZQGJ4PK explicitly. | Accepted; the runbook's measurement section names it. |
| 3a | Newest run first then success; paginate; re-read and refuse on change; preserve raw responses; one observation is not a guarantee. | Accepted; task AC2 and AC3: ambiguous or unclassifiable provenance rejects reuse, with negative tests. |
| 3b | `merge_sha` and `workflow_blob` unchecked; corroborate the writer. | Accepted; `git merge-tree --write-tree base_sha head_sha` must reproduce the tested tree (ancestor-rule fallback), and the workflow blob must resolve from the tested tree; the merge commit object is not relied on. |
| 3c | The old reader is green via tree while `main` runs fallback tests. | Accepted; the compatibility table corrected; checkpoint C made mandatory before dependent dispatch. |
| 3d | AC4/AC5 wording; make later capture an obligation. | Accepted; AC5 (evidence) names pre-merge facts only; AC6 names the final implementation revision; checkpoint C and RS-MVA7HZQGJ4PK carry the post-merge evidence. |
| 3e | Backlog reuse needs lint and scan; compare the proof tree directly with the final tip. | Accepted; task AC2. |
| 4 | Halt dispatch first, then the disabling commit; disabled reuse overrides backlog skipping; checkpoint C verifies revision and negative fixtures; #7 read-only until C. | Accepted; the runbook's safety trigger and checkpoint C say exactly this. |
| 5 | Revised task, not dispatch unchanged; S2 conditional. | Accepted; the task was revised before publication; S2 remains conditional. |

No finding of either critique was rejected. The operator additionally required (2026-10-17) that ambiguous
execution provenance reject reuse with negative tests proving it, which became task AC3.
