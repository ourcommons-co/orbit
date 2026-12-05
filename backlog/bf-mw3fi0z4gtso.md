---
id: BF-MW3FI0Z4GTSO
title: Give Socrates a temporary folder after the shared Codex preflight lands
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MW3DJISP8OAW
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A Codex Socrates review can run a zsh here-document in its private temporary folder while checkout writes and denied credential reads remain refused; its launch passes the shared policy preflight. Tests in tests/socrates.test.mjs prove it: 'socrates codex review temporary folder: a here-document runs there while checkout writes and credential reads stay refused' and 'socrates codex review temporary folder: ordinary and credential-protected reviews pass the shared preflight'."
    check:
      command: "grep -q 'socrates codex review temporary folder: a here-document runs there' tests/socrates.test.mjs && grep -q 'socrates codex review temporary folder: ordinary and credential-protected reviews pass the shared preflight' tests/socrates.test.mjs && node --test --test-name-pattern='socrates codex review temporary folder' tests/socrates.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: regression-test
    text: "Success, spawn failure, preflight refusal and cancellation remove the review's temporary folder; malformed or mismatched policy evidence prevents the review from starting. Tests in tests/socrates.test.mjs prove it: 'socrates codex review temporary folder: success, spawn failure, refusal and cancellation remove it' and 'socrates codex review temporary folder: malformed or mismatched policy evidence stops the review'."
    check:
      command: "grep -q 'socrates codex review temporary folder: success, spawn failure, refusal and cancellation remove it' tests/socrates.test.mjs && grep -q 'socrates codex review temporary folder: malformed or mismatched policy evidence stops the review' tests/socrates.test.mjs && node --test --test-name-pattern='socrates codex review temporary folder' tests/socrates.test.mjs tests/socrates-profile.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "the shared Codex policy preflight", from: BF-MW3DJISP8OAW }
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/socrates.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/socrates.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/socrates.mjs, tests/socrates.test.mjs, docs/research/seedling-sandbox.md, changelog.d/bf-mw3fi0z4gtso.md]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at 086665a8)

Still wanted, and it still waits on BF-MW3DJISP8OAW, which builds the shared preflight this task reuses (the
decision recorded with #1138 rejects a second preflight). Both checks used to pass with nothing done: they ran
whole test files, one of them unrelated. Each now greps for two named tests and runs them by name, so both fail
today.

Where the code is: `codexReviewConfig` (ops/socrates.mjs, about line 57) uses `sandbox_mode="read-only"` or a deny
profile with no temporary path; line 75 adds `-s read-only`, which would replace a profile; only the server
inventory is checked before a review; `run()` (104-118) has no clean-up and no signal handling. The seedling's
checker is still specific to the brainstorm profile (ops/brainstorm.mjs, about lines 581-648).

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route BF-MW3FI0Z4GTSO ops --detail "access: the operator reviews the new writable path personally; pull request
#<n> is green"`) instead of queueing the merge.

Model the tests on the routed-reviewer fixture in tests/socrates.test.mjs and the real-sandbox here-document case
in tests/ops-brainstorm.test.mjs, without the fixtures' `TMPDIR: base`, so the folder's removal is asserted.
Points: 3. Files this task creates: changelog.d/bf-mw3fi0z4gtso.md. ops/socrates.mjs is also written by
BF-MWXCEF9Z925D and T-MW30UALEB0FT: no prerequisite among them.

Confirmed here-document EPERM under Socrates' Codex read-only policy; the current seedling-specific checker cannot qualify its review profile. Reuse the shared preflight once available, retain credential denials and read-only checkout, clean up every exit, and reserve the writable-path change for operator review.

## Evidence and scope

Found while executing BF-MW3EW1YQ0DAT at parent 9f0606bc. On Codex 0.166.0,
`codex -c 'sandbox_mode="read-only"' -c 'approval_policy="never"' sandbox -- /bin/zsh -f -c <script>`
with a 20,000-byte literal here-document exits 1: `can't create temp file for here document: operation not permitted`.
`ops/socrates.mjs` supplies that read-only policy and no temporary path. `codexPolicyProblem` in
`ops/brainstorm.mjs` currently reads only the seedling profile and requires network on; it cannot qualify
Socrates' read-only/credential-denying review profile. The shared preflight is owned by BF-MW3DJISP8OAW,
which was still TODO at investigation time. Follow its landed interface instead of adding a second preflight.

Reproduce first with a named regression in tests/socrates.test.mjs before changing production code. State the
root-cause hypothesis, consult the routed design map, and keep the regression. Cover ordinary reviews and
`--deny-credentials`, plus the failure modes in AC2. Inspect review-inventory and socrates-profile callers for
argument-contract changes. Use the existing invocation cleanup paths; preserve the checkout and credential
boundaries. Search sibling read-only model workers (design-map repair/distill) and report only demonstrated
failures as found work, without expanding this task.

This adds a writable path: the operator must personally review the pull request before merge. CI green alone,
yolo and drain grants do not authorize its merge. Record measured sandbox evidence and all granted paths in the PR.

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done BF-MW3FI0Z4GTSO) on the pull request branch before routing (ops/backlog_cli.mjs route BF-MW3FI0Z4GTSO ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.
