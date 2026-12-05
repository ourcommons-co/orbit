---
id: BF-MWXCEF9Z925D
title: Deny relocated Codex logins in Claude seedling and protected reviewer read policies
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [BF-MW3DJJAYOZQ9]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Claude seedlings and credential-protected Claude Socrates reviewers deny the default and relocated Codex auth.json paths, including symlink targets, in both the shell sandbox and the Read rules; a CODEX_HOME the walls cannot name (a relative path) refuses the launch. Three scratch-home tests in tests/ops-brainstorm.test.mjs fail before the fix and pass after: 'relocated Codex login is denied to a Claude seedling: CODEX_HOME and its link target, in the shell sandbox and Read rules', 'relocated Codex login is denied to a Claude seedling: a CODEX_HOME the walls cannot name refuses the launch' and 'authenticated review: a credential-protected Claude reviewer denies the relocated Codex login'."
    check:
      command: "[ \"$(grep -cE 'relocated Codex login is denied to a Claude seedling|credential-protected Claude reviewer denies the relocated Codex login' tests/ops-brainstorm.test.mjs)\" -ge 3 ] && node --test --test-name-pattern='relocated Codex login|Claude reviewer denies the relocated' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  effects:
    writes: [ops/brainstorm.mjs, ops/socrates.mjs, tests/ops-brainstorm.test.mjs, docs/research/seedling-sandbox.md]
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/socrates.mjs }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: ops/socrates.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at 43cd7f01)

The sweep (DO-MWXJLF7QVFTQ) found this task's one check passing with nothing done: it ran all of
tests/ops-brainstorm.test.mjs, which passes today, with no named test. The criterion now names three tests and the
check counts them before running them by name, so it fails today.

The defect is real and reproduces. `credentialFiles` (ops/brainstorm.mjs line 155) adds only the GitHub folders, and
the Claude sandbox (line 304) and Read deny rules (line 346) use only that list. `codexLoginFiles` (line 419) is
used for the Codex profile, and ops/socrates.mjs adds it only when the reviewer is Codex. With `CODEX_HOME` set to a
relocated folder, the Claude seedling's settings deny neither path, and a relative `CODEX_HOME` does not refuse the
launch. #1547 fixed the Codex reviewer only (BF-MWX8OEB5W1VI).

One constraint on the fix: tests/ops-brainstorm.test.mjs (about line 2210) asserts that `credentialFiles(...)`
equals `CREDENTIAL_FILES` when nothing is relocated. Adding the Codex login inside `credentialFiles` breaks that
test, so the change belongs in its callers (the Claude sandbox, the Read rules and the Claude reviewer branch).
Model the tests on the GitHub ones beside it (the `walls` helper and `credentialReviewFixture`).

`consequence: high` stays although no write is on a severity list: this is a credential wall. `tier_hint` is
frontier by the review's rule for a high consequence. tests/ops-brainstorm.test.mjs is also written by
BF-MWRSQZB0K6SP, and ops/brainstorm.mjs by T-MVULFARGQSIW and BF-MW3DJISP8OAW: no prerequisite among them; whichever
lands later merges `origin/main` first.

Sibling of BF-MWX8OEB5W1VI: Claude sandbox and Read denies still consume credentialFiles(), which names only the default Codex login. A relocated CODEX_HOME auth.json remains outside those deny lists. Reproduce with scratch homes and require personal security review.

Source evidence: `sandboxFilesystem` and `claudeSettings` in `ops/brainstorm.mjs`
call `credentialFiles`, whose dynamic paths cover gh only. Socrates protects the
relocated Codex login only for Codex reviewers. A Claude process with broad reads can
read the same relocated login even though it does not use that login to authenticate.
This is a code-traced sibling, not a demonstrated live credential read. The original
BF-MW3DJIGHR527 fixed Codex's profile, not these Claude enforcement layers;
T-MW3FISJT0JGS concerns the different CLAUDE_CONFIG_DIR credential location.

## Tests that prove it

Before fixing, add a named relocated Codex login case beside the authenticated review
cases in `tests/ops-brainstorm.test.mjs`. Use only scratch homes and synthetic files;
assert both the Claude shell sandbox and Read rules deny both paths and a symlink's
target. Include an unnameable-path failure proving no model turn starts. Follow
`templates/kinds/bugfix.md`: reproduce, record one hypothesis, consult the design map,
fix, rerun, search siblings and record the cause. Never merge on a green check alone:
the operator personally reviews this security change.

Minted by the execution agent under the yolo found-work grant; standalone CLI provenance retained.

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done BF-MWXCEF9Z925D) on the pull request branch before routing (ops/backlog_cli.mjs route BF-MWXCEF9Z925D ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.
