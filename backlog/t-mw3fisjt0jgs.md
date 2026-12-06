---
id: T-MW3FISJT0JGS
title: "Deny a relocated Claude login to a seedling: CLAUDE_CONFIG_DIR moves the credentials file the wall names by a fixed path"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: [BF-MWXCEF9Z925D]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With CLAUDE_CONFIG_DIR set, the credentials file under it is denied to a seedling's shell and Read tool, for Claude and for Codex, and the default path stays denied. The same holds for `CLAUDE_SECURESTORAGE_CONFIG_DIR`, which Claude Code prefers for the credentials file. A value the walls cannot name refuses the launch, and the default location counts as no relocation. At least four tests named 'relocated Claude login is denied to a seedling: ...' in tests/ops-brainstorm.test.mjs prove the shell wall, the Read rules, the Codex profile and the refusal."
    check:
      command: "[ \"$(grep -c 'relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs)\" -ge 4 ] && node --test --test-name-pattern='relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/plan-limits.mjs }
    - { kind: fixture, ref: tests/helpers/seedling-sandbox.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, docs/OPS-MENU.md, docs/research/seedling-sandbox.md, changelog.d/t-mw3fisjt0jgs.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { harness: antigravity, session: ad9defc7-78c9-4ae1-8b05-42b1636de7e7 }
route: { class: ops, detail: "access: the operator reviews this credential wall personally; pull request #280 is green (ci-ok run 47615655414, head 9343489)" }
---

## Review note (2026-11-27, checked at 086665a8)

Still present. `CREDENTIAL_FILES` (ops/brainstorm.mjs lines 132-135) names `~/.claude.json` and
`~/.claude/.credentials.json` by fixed paths, and `credentialFiles` (155-164) follows only gh's config folder.
Two things widen what the text below says, and AC1 now names the first:

- Claude Code prefers `CLAUDE_SECURESTORAGE_CONFIG_DIR` over `CLAUDE_CONFIG_DIR` for the credentials file
  (ops/plan-limits.mjs line 111).
- `~/.claude.json` also moves under `CLAUDE_CONFIG_DIR`. Deny the moved file if it can hold a credential, and say
  in the pull request what it holds.

`aristotleProfile` uses `CREDENTIAL_FILES` directly: check it gets the same treatment. One constraint:
tests/ops-brainstorm.test.mjs (about line 2210) asserts `credentialFiles(...)` equals `CREDENTIAL_FILES` when nothing
is relocated, and a fixture sets the default location, which must count as no relocation. BF-MWXCEF9Z925D does the
same move for a relocated Codex login and names its tests 'relocated Codex login is denied to a Claude seedling: ...':
keep the names apart, and whichever of the two lands later merges `origin/main` first. T-MW3FIT16GT1W touches the
same list.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route T-MW3FISJT0JGS ops --detail "access: the operator reviews this credential wall personally; pull request
#<n> is green"`) instead of queueing the merge.

The check counts four named tests and runs them by name; it fails today. Model them on the `walls` helper and the
gh tests beside it. Files this task creates: changelog.d/t-mw3fisjt0jgs.md. `consequence: high`,
`complexity: consequential`: a wall that, if wrong, exposes a login.

Found while closing BF-MW3DJI45M3EV. `CREDENTIAL_FILES` names `~/.claude/.credentials.json` by a fixed path, but Claude Code keeps its login under CLAUDE_CONFIG_DIR when that is set (plugin/lib/claude-paths.mjs, and ops/plan-limits.mjs reads it there). So on a machine that sets it, a seedling's shell may read the real login beside an open network. Read from the code; not run. Check it before fixing it, and say in the pull request if it does not hold. On macOS the default login is in the keychain, which BF-MW3DJI45M3EV denied; a credentials file is the fallback.

`credentialFiles` in ops/brainstorm.mjs is the place: BF-MW3DJI45M3EV does this for gh's config folder, and BF-MW3DJIGHR527 owns the same move for CODEX_HOME, so this covers Claude's only. Test with a fake file in a temporary HOME; tests/helpers/seedling-sandbox.mjs runs the real Claude sandbox and Read tool with no login.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done T-MW3FISJT0JGS) on the pull request branch before routing (ops/backlog_cli.mjs route T-MW3FISJT0JGS ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.

## Reproduction and root-cause hypothesis

- **Empirical check on Claude Code 2.1.332 (scratch HOME, no real credentials):**
  - Running `claude mcp add --scope user dummy -e SECRET_TOKEN=fake123 -- /usr/bin/true` with `CLAUDE_CONFIG_DIR=<cfg>` wrote `<cfg>/.claude.json` containing the `mcpServers` entry and its `env.SECRET_TOKEN` (not `$HOME/.claude.json`).
  - Running the same command with `CLAUDE_CONFIG_DIR=$HOME/.claude` (the default folder) wrote `$HOME/.claude/.claude.json` (not `$HOME/.claude.json`).
  - Running the same command with `CLAUDE_SECURESTORAGE_CONFIG_DIR=<dir>` alone left `.claude.json` at `$HOME/.claude.json`; Claude Code prefers `CLAUDE_SECURESTORAGE_CONFIG_DIR` over `CLAUDE_CONFIG_DIR` for `.credentials.json` (`ops/plan-limits.mjs:124,134`).
- **Reproduce-first command (parent commit `cf1e67e`):**
  `[ "$(grep -c 'relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs)" -ge 4 ] && node --test --test-name-pattern='relocated Claude login is denied to a seedling' tests/ops-brainstorm.test.mjs`
- **Observed failures on `cf1e67e` (5/5 failed):**
  1. `relocated Claude login is denied to a seedling: CLAUDE_CONFIG_DIR and CLAUDE_SECURESTORAGE_CONFIG_DIR in the shell wall and Read rules` — `sandbox.filesystem.denyRead` contained only `CREDENTIAL_FILES`, omitting `<direct-claude>/.credentials.json` and relocated `.claude.json`/symlink targets.
  2. `relocated Claude login is denied to a seedling: Codex profile denies CLAUDE_CONFIG_DIR and CLAUDE_SECURESTORAGE_CONFIG_DIR` — `codexFilesystem` denied only default `CREDENTIAL_FILES`, omitting relocated Claude files.
  3. `relocated Claude login is denied to a seedling: a value the walls cannot name refuses the launch` — `claudeSettings({ ...BS, env: { CLAUDE_CONFIG_DIR: 'relative/claude' } })` did not throw.
  4. `relocated Claude login is denied to a seedling: the real Codex sandbox` — `codex-cli 0.174.0` sandbox shell read all three synthetic tokens (`fake-claude-oauth-token`, `fake-claude-mcp-token`, `fake-claude-secure-token`) with exit status `0` across direct, folder, and symlinked paths.
  5. `relocated Claude login is denied to a seedling: the real Claude sandbox and Read tool` — Claude Code `2.1.332` OS sandbox shell read all three synthetic tokens with exit status `0` across direct, folder, and symlinked paths.
- **Localisation:**
  - `ops/brainstorm.mjs:147-150`: `CREDENTIAL_FILES` names `'~/.claude.json'` and `'~/.claude/.credentials.json'` by fixed paths and does not include `'~/.claude/.claude.json'`.
  - `ops/brainstorm.mjs:171-182`: `credentialFiles({ env, home })` resolves only `GH_CONFIG_DIR`, `XDG_CONFIG_HOME/gh`, and `CODEX_HOME/auth.json` (plus symlink targets); it never resolves `CLAUDE_CONFIG_DIR`, `CLAUDE_SECURESTORAGE_CONFIG_DIR`, or symlink targets of the default Claude credential/config paths, and never rejects unnameable values for those two variables.
  - `ops/brainstorm.mjs:388-406`: `aristotleProfile` omits `env`, overwrites Claude `settings.permissions.deny` with static `CREDENTIAL_FILES.map(p => \`Read(${p})\`)` instead of `settings.sandbox.filesystem.denyRead.map(readDenyRule)`, and uses static `CREDENTIAL_FILES` for Codex `denied` instead of `credentialFiles({ env, home })`.
  - `ops/brainstorm.mjs:461,472,520`: `codexFilesystem`, `codexArgs`, and `codexConfigTexts` default `home` to `homedir()` instead of `env.HOME || homedir()`.
- **Root-cause hypothesis:** Relocated Claude credentials (`.credentials.json` under `CLAUDE_CONFIG_DIR` or `CLAUDE_SECURESTORAGE_CONFIG_DIR`, and `.claude.json` under `CLAUDE_CONFIG_DIR`) and their symlink targets leak to Claude and Codex seedlings (and Aristotle profiles) because `credentialFiles()` does not resolve `CLAUDE_CONFIG_DIR`, `CLAUDE_SECURESTORAGE_CONFIG_DIR`, or default Claude symlink targets, `CREDENTIAL_FILES` omits `~/.claude/.claude.json`, and `aristotleProfile()` bypasses `credentialFiles()` with static `CREDENTIAL_FILES`.
  - **Confirming evidence:** Adding `'~/.claude/.claude.json'` to `CREDENTIAL_FILES`, resolving `CLAUDE_CONFIG_DIR` (`.credentials.json` and `.claude.json`), `CLAUDE_SECURESTORAGE_CONFIG_DIR` (`.credentials.json`), and default Claude symlink targets inside `credentialFiles()` (rejecting relative or glob-bearing values/targets and filtering unmodified default paths so default locations return `CREDENTIAL_FILES`), wiring `aristotleProfile()` through `credentialFiles({ env, home })` and `readDenyRule`, and defaulting `home = env.HOME || homedir()` in `codexFilesystem`/`codexArgs`/`codexConfigTexts` makes all 5 reproduction tests pass (including both real OS sandboxes and the real Claude `Read` tool) while keeping non-relocation assertions (`credentialFiles(...) === CREDENTIAL_FILES`) and all affected tests green.
  - **Refuting evidence:** If any of the 5 reproduction tests still fails (especially either real OS sandbox or Claude's `Read` tool allowing any relocated/linked file) or if existing `CREDENTIAL_FILES` / `credentialFiles` / `aristotleProfile` / `codexPolicyProblem` tests break, the hypothesis is incomplete and needs further investigation.

## Confirmed cause, fix and siblings

- **Confirmed cause:** All four localized gaps held and were confirmed empirically against Claude Code 2.1.332 and `codex-cli 0.174.0` (scratch HOME, synthetic credentials and symlinks, no real login or model turn):
  1. `CREDENTIAL_FILES` (`ops/brainstorm.mjs:147-151`) now includes `'~/.claude/.claude.json'` alongside `'~/.claude.json'` and `'~/.claude/.credentials.json'` because Claude Code 2.1.332 writes `$HOME/.claude/.claude.json` (containing `mcpServers` entries and their `env` tokens) whenever `CLAUDE_CONFIG_DIR` is explicitly set to `$HOME/.claude`.
  2. `claudeCredentialFiles` and `credentialFiles` (`ops/brainstorm.mjs:164-213`) resolve relocated `.credentials.json` and `.claude.json` under `CLAUDE_CONFIG_DIR`, relocated `.credentials.json` under `CLAUDE_SECURESTORAGE_CONFIG_DIR` (which Claude Code prefers for `.credentials.json`), and symlink targets at both relocated and default locations. Unmodified default paths (`~/.claude.json`, `~/.claude/.claude.json`, `~/.claude/.credentials.json`) are filtered out so empty variables or default locations (`$HOME/.claude`) count as no relocation (`credentialFiles(...) === CREDENTIAL_FILES`). Any relative, tilde, or glob-bearing value (or symlink target resolving to glob characters) throws and refuses the launch before opening a tab or writing a note.
  3. `aristotleProfile` (`ops/brainstorm.mjs:419-444`) now accepts `env = process.env`, defaults `home = env.HOME || homedir()`, passes `{ env, home }` to `claudeSettings`, derives Claude's `permissions.deny` from `settings.sandbox.filesystem.denyRead.map(readDenyRule)`, and builds Codex's `denied` list from `credentialFiles({ env, home })`.
  4. `codexFilesystem`, `codexArgs`, and `codexConfigTexts` (`ops/brainstorm.mjs:492,503,551`) now default `home = env.HOME || homedir()` so callers passing `env` without explicit `home` stay consistent with `credentialFiles`.
- **Confirming evidence:** All 5 regression tests in `tests/ops-brainstorm.test.mjs` failed on parent `cf1e67e` (including both real OS sandboxes reading all three synthetic tokens) and pass after the fix (including real Claude Code 2.1.332 OS sandbox and `Read` tool refusals and real `codex-cli 0.174.0` sandbox refusals for direct, folder, and symlink-target paths, with unaware controls reading all three synthetic tokens). All 33 affected test files + `tests/scan.test.mjs` (901/901 tests) pass.
- **Siblings searched (not minted; outside this task's scope and Wave 9's fixed member set):**
  - `~/.claude/backups/.claude.json.backup.*` (and `$CLAUDE_CONFIG_DIR/backups/.claude.json.backup.*`): verified on Claude Code 2.1.332 that updating `.claude.json` writes a backup copy containing `mcpServers` `env` secrets under `backups/`; `CREDENTIAL_FILES` does not yet deny `backups/`.
  - `plugin/lib/pm-guard.mjs` (`pmSecretPaths` lines 54-63, `pmClaudeDeny` lines 232-242): dynamically resolves `GH_CONFIG_DIR` and `XDG_CONFIG_HOME/gh`, but denies only `~/.claude/.credentials.json` statically (omitting `~/.claude.json`, `~/.claude/.claude.json`, `CLAUDE_CONFIG_DIR`, and `CLAUDE_SECURESTORAGE_CONFIG_DIR`).
  - `ops/brainstorm.mjs` (`supabaseServer` lines 795-800): reads `join(home, '.claude.json')` by fixed path and does not follow `CLAUDE_CONFIG_DIR` (functional gap, not a leak).
  - `ops/aristotle_session.mjs:163` (`runProvider`) and `ops/aristotle.mjs:166` (`planSession`): call `aristotleProfile(...)` without forwarding their `env` parameter (CLI runs use `process.env`, and `providerEnvironment` strips `CLAUDE_CONFIG_DIR` from the child).
  - `ops/einstein_replay.mjs:15` (`SECRET_PATHS`): replay Seatbelt profile omits Claude/Codex credential files (replay has no network).
- **Agent decisions:**
  - Agent decision (2026-12-06, yolo): add `'~/.claude/.claude.json'` to `CREDENTIAL_FILES` and deny both `.credentials.json` and `.claude.json` under `CLAUDE_CONFIG_DIR` (plus `.credentials.json` under `CLAUDE_SECURESTORAGE_CONFIG_DIR`), filtering unmodified default paths so setting `CLAUDE_CONFIG_DIR=$HOME/.claude` equals `CREDENTIAL_FILES`. Why: empirically verified on Claude Code 2.1.332 that `CLAUDE_CONFIG_DIR` moves `.claude.json` (carrying MCP `env` secrets) even when set to `$HOME/.claude`, while AC1 and existing fixtures require default locations to count as no relocation. Alternatives: omit `.claude.json` under `CLAUDE_CONFIG_DIR` when it equals `$HOME/.claude` without adding `'~/.claude/.claude.json'` to `CREDENTIAL_FILES` (rejected: leaves `$HOME/.claude/.claude.json` readable on machines that export `CLAUDE_CONFIG_DIR=$HOME/.claude`); return an extra absolute path for `$HOME/.claude/.claude.json` when `CLAUDE_CONFIG_DIR=$HOME/.claude` (rejected: breaks the AC1 requirement that the default location counts as no relocation and `credentialFiles(...) === CREDENTIAL_FILES`).
  - Agent decision (2026-12-06, yolo): follow the task's operator decision (stage `done`, open PR, wait for `ci-ok` green, commit `route T-MW3FISJT0JGS ops --detail "..."`, and do not queue `gh pr merge --auto`) over the drain note's general self-merge grant. Why: the task and `EN-MX9ZG5F7A8DU` explicitly require personal review of this credential wall before merge. Alternatives: queue `gh pr merge --auto` under the drain grant (rejected: contradicts the dated operator decision); leave the task unrouted (rejected: the operator/PM review queue would not pick it up).
