---
id: BF-MWXCPRALNLO3
title: Land seedling task changes when the configured backlog folder is an internal symlink
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Host landing detects new and tracked task changes under an internal backlog symlink, stages the target tasks, and refuses escaping links or mixed changes outside the target before publication.
    check:
      command: "grep -q 'landing through a backlog symlink' tests/seedling-land.test.mjs && node --test tests/seedling-land.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  effects:
    writes: [ops/seedling_land.mjs, tests/seedling-land.test.mjs]
  inputs:
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/seedling_land.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a21cb1-56c6-7c00-9dc1-232f3e09d18b, usage: { input: 77587, cache_read: 1576192, output: 8337 }, context_pct: 35.9 }
route: { class: product, detail: "rule-clash: personal seedling-security review is explicitly required before merge; this headless session can publish the tested PR but cannot supply the operator review. Proposed closure remains conditional on CI and that review." }
---

## Review note (2026-11-27, at the operator's request before the first Morse grant)

Routing fields only. The spec had no tier hint, and paired `consequence: high` with `complexity: small`. The
consequence stays high: its writes are on no severity list, but the code it changes publishes (it pushes the
landing commit and opens the pull request), and its criterion is about refusing links that escape the target.
A small task is one a cheap worker may take, which a high-consequence one is not, so it is now `complexity:
ordinary` with a frontier tier hint. The Router already treats any high-consequence task as consequential, so
this changes the record, not the route. Its check is unchanged and fails today.

The seedling can write a task through an internal backlog symlink. Git then lists
the task under its target directory. In `ops/seedling_land.mjs`, `prepare` filters
tracked and untracked changes by the lexical directory returned by `containedPath`
and can return early with no landing work. `perform` uses that directory as its
staging pathspec too. This was traced in the sibling search for BF-MWX8YRR8K51H.
The host lander can be exercised independently of a Codex launch.

## Tests that prove it

Add a named “landing through a backlog symlink” regression in the existing scratch
worktree fixture with its bare origin and fake gh. Commit a relative symlink to a
tracked internal folder on the fixture base. Create a new task and edit an existing
one through the alias. Run the test on the parent and record the failure, then verify
the pushed fixture commit contains both target paths and its PR body names both IDs.
Cover an escaping link and a mixed outside change with a valid task. Verify refusal,
an unchanged remote and no publication calls. Keep the host's existing containment,
branch and fork-point checks. Personal security review required before merge.

## Reproduction and root-cause hypothesis (2026-11-27)

Parent runtime: `21022f272387320f9bb261914efd1217f3f11333`, unchanged while adding the regression.
Command: `node --test --test-name-pattern='landing through a backlog symlink' tests/seedling-land.test.mjs`.
Observed exit 1: publication and mixed-outside cases fail because the host reports
`Seedling: no backlog changes to land.`; the escaping-link case passes (1 pass, 2 failures).

Hypothesis before the fix: `containedPath` validates the resolved destination but returns
its lexical path (`plugin/lib/paths.mjs:13`). `prepare` derives `dir` from that alias
(`ops/seedling_land.mjs:55`), whereas Git names changes under the target. Its untracked
filter and net diff therefore miss authored tasks and return early before the outside-change
check; `perform` would also stage the alias. Using the validated canonical target for the
Git-relative directory should make publication and mixed-change refusal pass while retaining
escape refusal. Failure of either regression after that substitution would refute this hypothesis.

## Fix and verification

Confirmed: canonicalising only the lander's Git-facing directory makes the new and
tracked task changes visible, stages both target files and names both IDs in the PR.
Use the existing `resolvePath` resolver after `containedPath`, retaining containment
validation without changing that shared helper's lexical return contract. A review
probe deleting the entire target folder exposed ENOENT with `realpathSync`; the
missing-path-aware resolver passes that probe and preserves task deletion handling.
The four symlink cases pass, including escape and mixed-prefix outside-change refusal
with unchanged remote refs, worktree/index snapshots and zero GitHub calls. Branch,
fork-point and worker revalidation remain in place.

Agent decision (2026-11-27, yolo): canonicalise the validated Git-facing backlog directory with resolvePath. Why: Git names the target and the resolver also handles deleted target directories. Alternatives: change containedPath globally (rejected: other callers rely on lexical paths); resolve with realpathSync (rejected: deleting the target directory fails with ENOENT).

Sibling search: prepareSeedlingBacklog already resolves its writable root, tracked by
BF-MWX8YRR8K51H. Mint confinement/recovery and refresh staging/rollback retain lexical
Git paths; found work BF-MWYVSJEY95ZA and BF-MWYVSJLQ6701 records those bounded successors.
No sibling runtime changes are included here.

Closure is proposed conditional on final-head CI and the operator's personal security
review. AC2 stays locally unset; the PR records CI evidence. Auto-merge must remain off
until that personal review is complete. Lesson: none; the invariant is captured in tests.
