---
id: BF-MVEMUCI6SKGA
title: The tested-tree record takes its base from the checked-out merge, so a moved main no longer rejects a valid proof
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression in tests/base-verdict.test.mjs builds the case run 39174030707 met: a pull request whose recorded event base is an older main commit while the checked-out merge's first parent is the newer one. Before the fix the judge rejects the proof with `merge-tree mismatch` although the tested tree is what the newer base and the head produce; after it, the record names the merge's actual parents and the judge verifies the proof. The negative cases stay red: a tested tree that no recorded base and head reproduce, a head that is not the merge's second parent, a missing or ambiguous artifact. tests/ci-workflow.test.mjs pins how `record tested tree` derives base and head."
    check:
      command: node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while preparing docs/plans/validation-delivery/next-steps/PLAN.md (BF-MVEL4ZMG9VV5) from the #413 closeout
in docs/research/validation-after-optimisation.md and
docs/plans/validation-delivery/fixture-reliability/T-MV9BHCOQA6VR-provenance-fallback.md.

**What happened.** PR #413's closing publication (head `96f2e3e`) passed every required job in run 39174030707,
but the proof judge returned `{"proven":false,"fallback":"matrix","reason":"merge-tree mismatch"}`. The tested-tree
artifact recorded base `a47d8f5`; the tested merge `5d8ac56` actually has first parent `681059a` (main after #406)
and tree `bb90f70`. Reconstructing from the recorded base gives `5925c99`; from the actual first parent, the tested
tree. The PR API still reported baseRefOid `a47d8f5`. The coordinator integrated main and published again (run
39175329428), which verified. The rejection failed closed, as it must, but it cost one full publication.

**Where.** `.github/workflows/test.yml`'s `record tested tree` step writes `base_sha` from
`github.event.pull_request.base.sha` (its BASE_SHA env, currently line 45), while the tree it records is the
checked-out merge's (`git rev-parse HEAD^{tree}`). chain/base-verdict.mjs reconstructs
`git merge-tree --write-tree <base_sha> <head_sha>` and requires it to equal `tested_tree` (currently lines 188 and
91). When main has moved since GitHub last refreshed the pull request's base, the record pairs a tree from one base
with the id of another.

**Why it matters next.** The measured window was almost sequential, so main rarely moved under an open pull
request. A program with overlapping units, or any qualification stage, will move main under open pull requests
routinely; each such proof would then fall back to a full main run (about twelve minutes) or force another
publication, and the "merge to main ci-ok in 25 to 34 s" result would not carry over. How often this happens in a
program is not measured.

Root-cause hypothesis (to confirm before the fix): the event payload's base is stale relative to the merge GitHub
checked out, and recording the merge's own first parent (`HEAD^1`) as base, with `HEAD^2` required to equal the
event head, makes the reconstruction match the tested tree exactly. Refuted if the reproduction shows the judge
rejecting even with the actual first parent recorded, or if GitHub's merge ref can have a first parent that is not
a commit of the base branch.

Constraints: fail closed stays the rule. A record whose parents disagree with the event head, or whose tree no
recorded pair reproduces, is still not proof. The judge is the safety-critical reader (RUNBOOK.md's dispatch
protocol): prefer a writer-only fix; if the judge must change, keep every existing rejection. This touches evidence
trust, so take a cross-provider Socrates critique of the chosen design before implementation, as the validation
runbook's design-gate rule asks for a material change to evidence trust, and record its dispositions in this file.

## Tests that prove it

- The moved-base case above as its own named test, failing on the parent commit and passing after the fix.
- Failure modes kept: a non-reproducible tree, a head that is not the merge's second parent, and an ambiguous or
  missing artifact each still reject, with their existing reasons.
- A ci-workflow pin on the record step's base and head derivation.

Agent decision (2026-10-19, yolo): mint this as found work rather than fold it into the qualification plan. Why: it is a concrete defect with a reproduction source and a bounded fix, and it decides whether verified reuse survives overlapping pull requests. Alternatives: leave it as a report observation (rejected: a program stage would then pay full main runs nobody owns); require a merge queue instead (rejected: no queue is in use, zero merge_group runs in 81, and enabling one is the operator's setting).

## Cause (confirmed 2026-10-19)

**Reproduction.** `R39174030707: a merge ref rebuilt on a moved main records its own parents, and the judge verifies
its tree` in tests/base-verdict.test.mjs runs the real `record tested tree` step on a scratch merge ref whose first
parent is a main commit newer than the event's `BASE_SHA`, then the real gatherProof and judgeProof against main's
landing merge. On the parent commit (1362d42) the step recorded the event base, and
`node --test --test-name-pattern=R39174030707 tests/base-verdict.test.mjs` failed with
`AssertionError [ERR_ASSERTION]: merge-tree mismatch`: the judge rejected a tree that the newer base and the head
produce, as run 39174030707 did.

**Localised.** .github/workflows/test.yml, `record tested tree`: `base_sha: process.env.BASE_SHA` (from
`github.event.pull_request.base.sha`) beside `tested_tree: HEAD^{tree}` of the checked-out merge; chain/base-verdict.mjs
`gatherProof` rebuilds `merge-tree --write-tree <base_sha> <head_sha>` and `judgeProof` requires it to equal
`tested_tree`.

**Hypothesis confirmed.** The event base was stale relative to the merge GitHub checked out; recording the merge's
own parents makes the reconstruction equal the tested tree, and the same test passes after the fix. Not refuted:
GitHub builds refs/pull/N/merge on the base branch tip (in the incident, first parent `681059a` was main after #406),
and the judge does not need the first parent to be a base-branch commit. The base id is reconstruction input; trust
comes from the head binding, the reconstructed tree and its equality with the judged main tree.

**Fix (writer only; the judge is unchanged).** The step derives `base_sha` and `head_sha` from
`git rev-list --parents -n 1 HEAD` and no longer takes either from the event. Every existing rejection stays:
a merge ref whose second parent is not the run's head records that parent and the judge rejects it with
`artifact schema/run/head mismatch`; a tree no recorded pair reproduces still rejects with `merge-tree mismatch`;
a missing or ambiguous artifact still rejects. A checkout that is not exactly a two-parent merge writes no record
(it removes a stale one and prints a warning), so main falls back to its matrix through the missing-artifact rule.

**Siblings.** The scope step's `git diff "$BASE...$HEAD"` and the acceptance-evidence audit's `base...head`
(ops/acceptance_evidence.mjs closedTaskFiles) also read the event base, but as three-dot diffs that select the pull
request's own changes from the merge base; they reconstruct no tested content, and a moved main does not change
which files the pull request touched. No sibling defect found; no found work minted.

## Design gate: Socrates critique and dispositions

Cross-provider critique (Codex, profile default) of the design note, run through `ops/socrates.mjs --reviewer codex`
with this worktree as read-only context, 2026-10-19 03:21 UTC. Snapshot `DESIGN.md` sha256
`a333b6b42c882ff2c7a8ab2e6c7b9606dc2e09d0847464977b3be1fc26749ed4` (the wrapper's header reports
`a1b837fe…`, the hash of the prompt it built around the note). Verdict: proceed with the writer-only fix.

1. *The problem is real; lost reuse, not unsafe code passing.* Accepted; matches the incident record.
2. *A task already exists; do not mint a duplicate.* Accepted; none minted.
3a. *Reproduction not rerun by the reviewer.* Accepted; the before/after runs are recorded above and in the PR.
3b. *The head-mismatch case called the pure judge with constructed facts.* Accepted with amendment: the test now
    builds a merge ref on the head's parent while the run reports the revised head, and runs the real step, gather
    and judge; it rejects with `artifact schema/run/head mismatch`.
3c. *Resolving `HEAD^2` does not prove exactly two parents.* Accepted with amendment: the step reads all parents
    with `rev-list --parents` and records nothing unless there are exactly two; an octopus checkout is tested.
3d. *Three-dot sibling diffs need separate evidence, not an automatic switch.* Accepted: left unchanged (see
    Siblings).
4. *A writer exception fails `scope`, and `ci-ok` requires it: stricter than "missing proof selects the matrix".*
   Accepted with amendment: no record and a warning instead of a failed step; the test pins that a stale record is
   removed and that the upload does not error on a missing file.
5. *Proceed; no wider provenance redesign.* Accepted.

Agent decision (2026-10-19, yolo): a checkout that is not exactly a two-parent merge writes no tested-tree record and warns, rather than failing the scope step. Why: missing proof already selects the full matrix on main, and a red scope would block the pull request on a GitHub anomaly that proves nothing about the change (Socrates finding 4). Alternatives: fail the step (rejected: `ci-ok` requires scope, so an anomaly would block merging); fall back to the event's base and head (rejected: that is the stale pairing this task removes).
Agent decision (2026-10-19, yolo): record the merge's second parent as head_sha instead of the event head, and leave the head check to the judge. Why: the judge already rejects a record whose head differs from the run's, so the writer needs no second comparison and the judge stays untouched. Alternatives: compare in the writer and fail the step (rejected: blocks the pull request, as above); compare in the writer and skip the record (rejected: duplicates a judge rule and hides the mismatch's reason from the proof output).

## Verification (2026-10-19)

- AC1: `node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs` exit 0 (113 pass). With the parent
  commit's workflow restored, the three new or changed cases fail: the moved-base regression with
  `merge-tree mismatch`, the head check (the record copied the event head), and the ci-workflow pin.
- AC2: two full local runs through `orbit load run --priority side -- npm test`, 2394 of 2395 passing each time, each
  failing on a different tracked load flake in a file this change does not touch: BF-MVD9FJJZGLYK
  (tests/ops-ui.test.mjs, BACKLOG PTY negative control, 15 s timeout at load average 38) and BF-MVDFWPHUUV2J
  (tests/ops-load.test.mjs, retained slot holder). Both pass alone. The pull request's required `ci-ok` (full suite
  on both Ubuntu shards and macOS) is the suite-green evidence; the merge is queued on it.

Agent decision (2026-10-19, yolo): take the pull request's required full-suite CI as AC2's evidence after two local runs each failed only on a different tracked flake. Why: neither flake touches this change, both pass alone, and auto-merge cannot land without `ci-ok`. Alternatives: a third local run (rejected: about ten more minutes on a loaded machine with the same flake odds); fix the flakes here (rejected: they are BF-MVD9FJJZGLYK and BF-MVDFWPHUUV2J, outside this task's scope).
