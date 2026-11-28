---
id: BF-MWX8OEB5W1VI
title: Deny the actual CODEX_HOME login in Socrates credential-protected reviews
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With --deny-credentials, a Codex Socrates review denies both the default login and the final CODEX_HOME auth.json, including a routed worker home. Scratch-home regression fails before the fix and passes after; unreadable policy or an unnameable home refuses the review.
    check:
      command: node --test tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  effects:
    writes: [ops/socrates.mjs, ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, docs/research/seedling-sandbox.md]
  inputs:
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
  outputs:
    - { kind: path, ref: ops/socrates.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
  consequence: high
  complexity: ordinary
route: { class: product, detail: "rule-clash: This credential-boundary security change explicitly requires personal operator review before merge. Review the draft PR; green CI alone does not authorize landing." }
actuals: { model: gpt-6-astra, harness: codex, session: 01a21725-3acd-7c20-a4f0-28679923a4b8, usage: { input: 123209, cache_read: 4768896, output: 16637 }, context_pct: 53.6 }
---

The credential-protected Socrates review builds denyRead before routing from credentialFiles(), which contains only the default Codex auth.json. A relocated or routed worker login can therefore remain readable to the reviewer and be quoted back to the seedling. Reproduce in scratch homes, resolve denies under the final routed environment, and retain default login denial. Security change requiring personal operator review.


Found while checking BF-MW3DJIGHR527. Source evidence: `ops/socrates.mjs` builds
`denyRead = credentialFiles()` in its CLI before `reviewTurn` selects `routed.env`;
`credentialFiles` includes only the fixed `~/.codex/auth.json` for Codex. The current
seedling fix adds relocated login denies to `codexFilesystem`, which the reviewer does
not call. This sibling has been traced in code, not exercised against a real review turn.

## Tests that prove it

Add a named regression beside the authenticated reviewer cases in
`tests/ops-brainstorm.test.mjs`: a scratch operator home and a different routed worker
home, no real login, asserting the final policy denies both auth paths. Run it against
the parent before fixing. Add a malformed/unreadable config or unnameable CODEX_HOME
failure case proving no review starts. If probing the CLI, use scratch homes and no
model turn. Follow templates/kinds/bugfix.md for reproduce, hypothesis, design-map
consultation and sibling search. The operator personally reviews this security change;
never merge it from a green check alone.

Minted by the execution agent under the operator’s yolo found-work grant; the CLI’s standalone provenance is retained.

## Reproduction and root-cause hypothesis

Before changing production code, `node --test --test-name-pattern BF-MWX8OEB5W1VI tests/ops-brainstorm.test.mjs`
exited 1: the final `permissions.orbit_review.filesystem` omitted the routed worker's
`auth.json`, while retaining the default login deny. The fixture uses the real Router
activation and Socrates CLI with scratch homes, synthetic credentials and a provider double;
no real login or model turn is used. The relocated fixed-home case also failed; unreadable
config and unnameable-home refusal cases already passed.

Hypothesis: parent `7fcad4acdfe6ee0bd89fe129def63bae6cf77c49`, `ops/socrates.mjs:223`
derives credentials from the default-only Codex entry in `credentialFiles`, before
`reviewTurn` selects `routed.env` at line 135 and builds the policy at line 142. The
seedling's canonical login resolver is only used by `codexFilesystem`, which Socrates
never calls. Resolving and adding the final routed login while retaining all initial
denies should make both missing-path assertions pass; continued omission would refute
this hypothesis. Failure cases must still start no reviewer turn.

## Fix and verification

The new named regression confirms the hypothesis: retaining the credential-protection
intent through routing and adding the shared `codexLoginFiles` result under `routed.env`
puts the worker login into the final policy. The initial relocated login is also kept,
along with every default deny. The four targeted regressions pass (exit 0), including
the unreadable worker config and unnameable home refusing before any `exec` turn.
The first full-file run had three pre-existing stderr assertions obscured by the
inherited FORCE_COLOR/NO_COLOR warning; they pass with FORCE_COLOR unset. The
30-file affected run passed 934 of 937 checks; its three scanner findings were fixed
by declaring the new fixture imports in a coverage map and creating the fixture log
before reading it. The scanner rerun passes all 52 checks. Socrates eval and the
generality scan pass all 35 checks. AC2 remains conditional on final-head CI; no
local full suite is run.

Final standalone AC1: `env -u FORCE_COLOR node --test tests/ops-brainstorm.test.mjs`
exited 0 with 87/87 passing. The environment adjustment only removes Node's
conflicting color warning; it does not disable a test or security guard.

## Agent decisions

Agent decision (2026-11-26, yolo): Reuse the existing canonical Codex login resolver and preserve the initial and final login denies only for credential-protected Codex reviews. Why: it fixes the evidenced routed-home gap without changing study or ordinary reviewer policies. Alternatives: add all Codex paths to credentialFiles for every provider (rejected: expands into Claude enforcement policy); replace the initial deny list with the worker list (rejected: exposes the operator's login).

Personal operator security review is mandatory before merge. Publish as a draft and
route to the operator; any task closure is proposed only, conditional on that review,
the final-head CI check and merge.

## Sibling search / Found work

Searched `credentialFiles`, `codexLoginFiles` and `codexDenyProfile` callers in ops and
lib. Codex seedlings already use the canonical resolver. Study profiles deny study
roots rather than claiming credential protection. Aristotle disables direct file and
shell tools and restricts host reads, so the default-only list alone does not establish
the same exposure there. Claude seedling sandbox and Read policies and protected
Claude reviewers still omit relocated Codex logins: minted BF-MWXCEF9Z925D,
"Deny relocated Codex logins in Claude seedling and protected reviewer read policies".
No production changes for that sibling are included here.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when Socrates credential denies and routed CODEX_HOME changed"; "Prefer scratch-home regression tests through real routing when credential policy depends on the final launch environment"; "Prefer a shared canonical login path resolver when multiple launchers deny the same credentials"; "Prefer failing closed before launch when credential paths or security configuration cannot be resolved"
- PHD9A43CF2D5D16B24445D-S1-CREDENTIAL_PATHS_DENIED_EVERY_LAYER: applied: Socrates adds the actual routed login to its own permission profile.
- SEAG-11-SIZE_AND_SCOPE_DISTINCT: applied: scratch-home CLI tests use the real router and a provider double to verify the final launch policy.
- TF-03-SEPARATE_SIMILAR_ROUTINES_COMMON_FROM_DI: applied: export and reuse codexLoginFiles rather than duplicating canonical path handling.
- FDSD-06A-CONFIG_CHANGES_RISK_AS_CODE: applied: unreadable worker configuration refuses before review; personal security review is required.

## Lesson

Lesson: none. The violated credential invariant is captured by regression tests.
