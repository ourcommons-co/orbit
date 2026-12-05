---
id: BF-MW3FI0Z4GTSO
title: Give Socrates a temporary folder after the shared Codex preflight lands
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on:
  - BF-MW3DJISP8OAW
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A Codex Socrates review can run a zsh here-document in its private temporary folder while checkout writes and denied credential reads remain refused; its launch passes the shared policy preflight. Tests in tests/socrates.test.mjs prove it: 'socrates codex review temporary folder: a here-document runs there while checkout writes and credential reads stay refused' and 'socrates codex review temporary folder: ordinary and credential-protected reviews pass the shared preflight'."
    check:
      command: "grep -q 'socrates codex review temporary folder: a here-document runs there' tests/socrates.test.mjs && grep -q 'socrates codex review temporary folder: ordinary and credential-protected reviews pass the shared preflight' tests/socrates.test.mjs && node --test --test-name-pattern='socrates codex review temporary folder' tests/socrates.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.602378, session: 5596c2c6-a501-4734-8963-88803c67a8fe, usage: { input: 178, cache_creation: 237819, cache_read: 15788068, output: 77075 }, context_pct: 25.2 }
route: { class: ops, detail: "access: the operator reviews the new writable path personally; pull request #273 is green (ci-ok run 47515711369)" }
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

## Cause (2026-12-05, checked at 4fa5851)

Reproduced first, on Codex 0.174.0, with four named tests in tests/socrates.test.mjs run against 4fa5851:
`node --test --test-name-pattern='socrates codex review temporary folder' tests/socrates.test.mjs` failed all four.
The real-sandbox case runs socrates.mjs end to end with a double whose turn runs the real `codex sandbox` under the
review's own words, and recorded `zsh:1: can't create temp file for here document: operation not permitted` (a
20,000-byte here-document gave `0` bytes), with no temporary folder named (`tmp: null`). The preflight case found no
`debug prompt-input` call before the turn; the clean-up case found no folder while the turn ran; the evidence case
saw a review start (exit 0) on a policy answer that was not JSON.

Hypothesis, stated before the fix: `codexReviewConfig` (ops/socrates.mjs:64-67) gives Codex `sandbox_mode="read-only"`,
and `reviewerArgs` (:85) adds `-s read-only`, a policy with no writable root at all; zsh makes here-document files
under TMPPREFIX (default /tmp/zsh), which that policy refuses. Nothing compares the policy Codex would apply with the
words (only the MCP inventory is checked, :229-231), and `run()` (:104-118) has no clean-up or signal handling. It
would be refuted if a profile extending `:read-only` with one private writable folder, TMPDIR and TMPPREFIX pointing
at it, still refused the here-document.

Confirmed: with the review under a permission profile `orbit_review` extending `:read-only`, its one writable path a
private `orbit-socrates-*` folder named by TMPDIR and TMPPREFIX, the same real-sandbox test passed on Codex 0.174.0
for an ordinary and a `--deny-credentials` review: the here-document ran (20,000 bytes through it), and a write in the
checkout, a write in /tmp at large and (with `--deny-credentials`) a read of `~/.ssh` stayed refused.

The fix: `codexReviewConfig` builds that profile (`codexDenyProfile` gains `writable`; `codexTmpWords`, shared with
the seedling, names the folder), and `reviewerArgs` drops `-s read-only` (it would replace the profile) and, for
Codex, `--add-dir` (Codex makes that folder writable, where the preflight cannot see it). `reviewTurn` makes the
folder after routing, passes the shared preflight (`codexPreflight`, which now takes the profile's network setting
and whether it must deny reads, and returns the servers it saw) under the review's and the Router's words through
`checkCodexReview`, and removes the folder in `finally`; a SIGINT, SIGTERM or SIGHUP stops the turn, the folder goes,
and the signal is raised again. The policy stub in tests/helpers/codex-policy-stub.mjs now reports the network
switch from the words, as the real CLI does.

Siblings (found work, not minted: the drain mints only work its initiative needs). Demonstrated with the real CLI on
codex-cli 0.174.0: Aristotle's Codex profile (`aristotleProfile`, ops/brainstorm.mjs:377, `codexDenyProfile` with no
writable path) refuses a zsh here-document with the same error. The Router's read-only managed child
(lib/router/managed-child.mjs:136, `-s read-only`) runs under the very policy the task reported. Design-map repair
and distill are not in this repository; nothing was checked there.

## Agent decisions

- Agent decision (2026-12-05, yolo): the shared preflight takes the profile's expected network setting and whether it must deny reads (`codexPreflight({ network, requireDeny })`, defaults as before), and a Socrates review passes it with network off and no required deny. Why: one preflight, as the decision recorded with #1138 requires, and a review keeps the network off and an ordinary review denies nothing today. Alternatives: a second, review-only preflight (rejected: the rejected design); turn the review's network on, or deny credentials in every review, to fit the seedling's expectations (rejected: widens or changes what a review may do beyond this task).
- Agent decision (2026-12-05, yolo): a Codex review gets no `--add-dir` for a profile's corpus. Why: Codex documents it as a writable directory, `codex debug prompt-input` cannot take it, so it would be a second writable path the preflight never sees; `:read-only` reads the corpus anyway and the prompt names it. Alternatives: keep `--add-dir` (rejected: an unchecked writable path, inert only while the old `-s read-only` applied); copy the corpus into the temporary folder (rejected: a writable copy, and work the task does not ask for).
- Agent decision (2026-12-05, yolo): the preflight runs under the review's words plus the Router's (`-c`, `--enable`, `--disable`, and `-m` as `-c model=`), and the profile's model. Why: the turn runs under all of them, and the earlier inventory check ran under the review's alone. Alternatives: the review's words only (rejected: a model or provider override could change the tools offered); pass `-m` to `debug prompt-input` as is (rejected: `codex mcp list` takes only config overrides).
- Agent decision (2026-12-05, yolo): on SIGINT, SIGTERM or SIGHUP a Codex review stops its turn, removes the folder, then raises the signal again. Why: the process still ends as the signal meant (an eval or panel does not carry on), and nothing is left behind. Alternatives: rely on `finally` alone (rejected: a signal's default action skips it); exit with a status after clean-up (rejected: an in-process caller such as eval would lose the signal's meaning).
