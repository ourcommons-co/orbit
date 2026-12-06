---
id: BF-MWXCEF9Z925D
title: Deny relocated Codex logins in Claude seedling and protected reviewer read policies
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: [BF-MW3DJJAYOZQ9]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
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
actuals: { harness: antigravity, session: eb8bb9bf-2701-45f2-b3c3-386e12fa6e3b }
route: { class: ops, detail: "access: git push to origin was refused with HTTP 403 using the repository token; committed fix and staged DONE closure are preserved on branch feat/bf-mwxcef9z925d-deny-relocated-codex-logins-in-claude-se (commit ecbe5ef) for push, PR creation, CI verification, and the operator's personal security review" }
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

## Reproduction and root-cause hypothesis

- **Reproduce-first command (parent commit `c04a6aa`):**
  `[ "$(grep -cE 'relocated Codex login is denied to a Claude seedling|credential-protected Claude reviewer denies the relocated Codex login' tests/ops-brainstorm.test.mjs)" -ge 3 ] && node --test --test-name-pattern='relocated Codex login|Claude reviewer denies the relocated' tests/ops-brainstorm.test.mjs`
- **Observed failures on `c04a6aa` (4/4 failed):**
  1. `authenticated review: a credential-protected Claude reviewer denies the relocated Codex login` — Claude reviewer's `--settings` `permissions.deny` included only the default `<home>/.codex/auth.json`, omitting the relocated `CODEX_HOME` link (`operator-link/auth.json`), its directory target (`operator/auth.json`), and the `auth.json` symlink target.
  2. `relocated Codex login is denied to a Claude seedling: CODEX_HOME and its link target, in the shell sandbox and Read rules` — `sandbox.filesystem.denyRead` contained only `CREDENTIAL_FILES`, omitting `<direct-codex>/auth.json` and symlink targets.
  3. `relocated Codex login is denied to a Claude seedling: a CODEX_HOME the walls cannot name refuses the launch` — `claudeSettings({ ...BS, env: { CODEX_HOME: 'relative/codex' } })` did not throw.
  4. `relocated Codex login is denied to a Claude seedling: the real Claude sandbox and Read tool` — the real Claude Code OS sandbox read the synthetic relocated `auth.json` (`{"token":"fake-codex-auth-token"}target=0`, `folder=0`, `linked=0`).
- **Localisation:**
  - `ops/brainstorm.mjs:170-179` (`credentialFiles`) expands only `GH_CONFIG_DIR`, `XDG_CONFIG_HOME`, and `~/.config/gh`; it never resolves `CODEX_HOME` or Codex auth symlink targets.
  - `ops/brainstorm.mjs:292-293` (`sandboxFilesystem`) and `ops/brainstorm.mjs:328-355` (`claudeSettings`) read only `credentialFiles({ env })` (and `claudeSettings` recomputes it separately instead of reusing `filesystem.denyRead`).
  - `ops/brainstorm.mjs:440-449` (`codexHome`, `codexLoginFiles`) resolves `codexHome` immediately with `realish`, so `codexLoginFiles` drops the named symlink path (`join(resolve(env.CODEX_HOME), 'auth.json')`) when `CODEX_HOME` itself is a symlink, and both default `home` to `homedir()` instead of `env.HOME || homedir()`.
  - `ops/socrates.mjs:248-252` (`reviewTurn`) gates `codexLoginFiles({})` behind `reviewer === 'codex'`, excluding credential-protected Claude reviewers.
- **Root-cause hypothesis:** Relocated `CODEX_HOME` logins and their symlink targets leak to Claude seedlings and credential-protected Claude Socrates reviewers because `credentialFiles()` omits relocated/linked Codex login paths (unlike `gh`), `codexLoginFiles()` omits the named path when `CODEX_HOME` is a symlink, and `ops/socrates.mjs` restricts `codexLoginFiles({})` to `reviewer === 'codex'`.
  - **Confirming evidence:** Adding relocated/linked Codex auth paths to `credentialFiles()` (filtering out the unmodified default `join(home, '.codex', 'auth.json')` just as `gh` filters out `join(home, '.config', 'gh')`), including both named and resolved paths in `codexLoginFiles()`, deriving Claude's Read deny rules from `filesystem.denyRead`, and removing the `reviewer === 'codex'` guard in `ops/socrates.mjs` makes all 4 reproduction tests pass (including the real Claude sandbox and Read tool) while keeping `credentialFiles({ env, home })` equal to `CREDENTIAL_FILES` when nothing is relocated.
  - **Refuting evidence:** If any of the 4 tests still fails (especially the real Claude sandbox or Read tool denying `targetAuth`, `folderAuth`, or `linkAuth`), or if existing `credentialFiles`/`codexFilesystem`/`codexPolicyProblem` tests break, the hypothesis is incomplete and needs further investigation.

## Confirmed cause, fix and siblings

- **Confirmed cause:** All four localized gaps held and were confirmed by both unit tests and a real Claude Code 2.1.332 macOS sandbox/Read test (loopback Messages server, scratch HOME, synthetic `auth.json`, no login/model turn):
  1. `credentialFiles` (`ops/brainstorm.mjs:171-181`) now includes `realish(join(home, '.codex', 'auth.json'))` and `codexLoginFiles({ env, home })`, filtering out the unmodified default `join(home, '.codex', 'auth.json')` just as it filters out `join(home, '.config', 'gh')` — keeping `credentialFiles({ env, home }) === CREDENTIAL_FILES` when nothing is relocated while closing the gap for every caller.
  2. `codexHome` and `codexLoginFiles` (`ops/brainstorm.mjs:442-454`) now default `home` to `env.HOME || homedir()`, and `codexLoginFiles` returns the named path (`join(resolve(env.CODEX_HOME || join(home, '.codex')), 'auth.json')`), the resolved directory's `auth.json`, and `realish` of that file so both a symlinked `CODEX_HOME` and a symlinked `auth.json` are denied at every link and target path.
  3. `sandboxFilesystem` (`ops/brainstorm.mjs:295-296`) passes `{ env, home }` to `credentialFiles`, and `claudeSettings` (`ops/brainstorm.mjs:331-358`) builds its `Read(...)` deny rules from `filesystem.denyRead` so the shell sandbox and Read rules cannot drift apart.
  4. `reviewTurn` (`ops/socrates.mjs:248-252`) removes the `reviewer === 'codex'` guard on `codexLoginFiles({})`, so credential-protected Claude reviewers (fixed and routed) deny default, relocated, and symlinked Codex logins and refuse unnameable `CODEX_HOME` before starting a turn or publishing a critique; `antigravityTurn` (`ops/socrates.mjs:218`) inherits the same protection via `credentialFiles({ env, home })`.
- **Confirming evidence:** All 4 tests in `tests/ops-brainstorm.test.mjs` failed on parent `c04a6aa` (including the real Claude sandbox reading the synthetic relocated token) and pass after the fix (including real Claude OS sandbox and Read refusals for the symlinked `CODEX_HOME`, its directory target, and the `auth.json` symlink target, with unaware controls reading the token). Existing `credentialFiles` non-relocation assertions and `tests/brainstorm-codex-walls.test.mjs`, `tests/socrates.test.mjs`, `tests/brainstorm-github-read.test.mjs`, and `tests/aristotle-research.test.mjs` all pass.
- **Siblings searched (not minted; outside Wave 9 seedling/reviewer scope):**
  - `plugin/lib/pm-guard.mjs` (`pmSecretPaths` lines 54-63, `pmClaudeDeny` lines 232-242): dynamically resolves `GH_CONFIG_DIR` and `XDG_CONFIG_HOME/gh`, but denies only `~/.codex/auth.json` and does not resolve `CODEX_HOME` (or symlink targets in `pmClaudeDeny`).
  - `ops/brainstorm.mjs` (`aristotleProfile` lines 395, 404): uses static `CREDENTIAL_FILES` instead of `credentialFiles({ env, home })`, though Aristotle runs with `--tools ''` (Claude) and `shell_tool=false` / `unified_exec=false` (Codex) and `ops/aristotle_session.mjs:56` already blocks any path segment named `auth.json`.
  - `CLAUDE_CONFIG_DIR` / `CLAUDE_SECURESTORAGE_CONFIG_DIR` remain tracked separately by `T-MW3FISJT0JGS`.
- **Agent decisions:**
  - Agent decision (2026-12-06, yolo): resolve relocated and linked Codex logins inside `credentialFiles` (filtering out unmodified `join(home, '.codex', 'auth.json')` just as `gh` filters out `join(home, '.config', 'gh')`), derive `claudeSettings` Read rules from `filesystem.denyRead`, and drop the `reviewer === 'codex'` guard in `ops/socrates.mjs`. Why: preserves the non-relocation `credentialFiles === CREDENTIAL_FILES` test, keeps existing `denyRead === brainstorm.credentialFiles()` tests green even when `process.env.CODEX_HOME` is relocated, prevents drift between shell sandbox and Read rules, and covers `antigravityTurn` automatically. Alternatives: add `codexLoginFiles` only in callers outside `credentialFiles` (rejected: breaks existing `tests/ops-brainstorm.test.mjs` assertions whenever `process.env.CODEX_HOME` is set and leaves `antigravityTurn` uncovered); add `codexLoginFiles` unconditionally inside `credentialFiles` without filtering the default path (rejected: breaks the non-relocation `CREDENTIAL_FILES` equality test).
  - Agent decision (2026-12-06, yolo): follow the task's operator decision (stage `done`, commit `route ... ops`, and do not queue `gh pr merge --auto`) over the drain note's general self-merge grant. Why: the task and `EN-MX9ZG5F7A8DU` explicitly hold the 7 Seedling security PRs for personal review and live merge under `pm.allowMerge`. Alternatives: queue `gh pr merge --auto` under the drain grant (rejected: contradicts the dated operator decision); leave the task unrouted (rejected: the PM/operator queue would not pick it up).
