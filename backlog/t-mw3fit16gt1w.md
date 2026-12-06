---
id: T-MW3FIT16GT1W
title: "Close a seedling shell's other routes to a GitHub token: git's credential store, a token in a Codex config, and Linux's Secret Service"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: [T-MW3FISJT0JGS]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A fake token in ~/.git-credentials or $XDG_CONFIG_HOME/git/credentials cannot be read by a seedling's shell or Read tool, for Claude and for Codex."
    check:
      command: "[ \"$(grep -c 'git credential store is denied to a seedling' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && node --test --test-name-pattern='git credential store is denied to a seedling' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A token under shell_environment_policy.set in a Codex config does not reach a seedling's shell, or the launch refuses and names it, and a test pins that against the real CLI where it is installed."
    check:
      command: "grep -q 'a token set in a Codex config does not reach a seedling' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "On Linux, whether a sandboxed seedling shell can read a throwaway Secret Service item is tested and recorded in the pull request; if it can, the launch closes the route or the operator's option is named. The test skips where no Secret Service runs. docs/research/seedling-sandbox.md records the route and its state: closed, open with the operator's option, or not tested because no machine with a Secret Service ran it. Review item: the check proves the test exists and the route is recorded; the result itself is in the pull request."
    check:
      command: "grep -q 'seedling shell cannot read a Secret Service item' tests/brainstorm-codex-walls.test.mjs && grep -q 'Secret Service' docs/research/seedling-sandbox.md && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/brainstorm-codex-walls.test.mjs, ac: [AC2, AC3] }
    - { kind: doc, ref: docs/research/seedling-sandbox.md, ac: [AC3] }
  effects:
    writes: [ops/brainstorm.mjs, tests/ops-brainstorm.test.mjs, tests/brainstorm-codex-walls.test.mjs, docs/OPS-MENU.md, docs/research/seedling-sandbox.md, changelog.d/t-mw3fit16gt1w.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { harness: antigravity, session: 5e56b2b1-b845-4ffc-833b-091cfa940e95 }
route: { class: ops, detail: "access: the operator reviews this credential wall personally; pull request #281 is green (ci-ok run 47618664328, head 5b02ac6)" }
---

## Review note (2026-11-27, checked at 086665a8)

All three routes are still open: `CREDENTIAL_FILES` (ops/brainstorm.mjs lines 132-135) names neither git credential
file; `codexShellExcludes` (about 495-502) reads only `exclude`, never `set`, and the routed final check (about
662-675) has the same blind spot; `~/.codex/config.toml` is not denied to the shell.

AC3 could pass by skipping: on this Mac and on the CI runners no Secret Service runs, and the capability catalogue
has no way to send a task to a machine that has one. So AC3 now also requires docs/research/seedling-sandbox.md to
record the route and its state, which is checkable anywhere, and the result itself is a review item. If no Linux
machine with a Secret Service is available to the worker, it records "not tested" there with the operator's option
and says so in the pull request; it does not guess a result.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route T-MW3FIT16GT1W ops --detail "access: the operator reviews this credential wall personally; pull request
#<n> is green"`) instead of queueing the merge.

AC1's check counts two named tests (the shell and the Read tool) and runs them by name. All three checks fail
today. Files this task creates: changelog.d/t-mw3fit16gt1w.md. `consequence: high`, `complexity: consequential`.
T-MW3FISJT0JGS and BF-MWXCEF9Z925D edit the same list and the same tests: no prerequisite among them; whichever
lands later merges `origin/main` first.

Found while closing BF-MW3DJI45M3EV, which closed three routes to the gh token on macOS. These remain, each with what was tested.

- **git's credential store.** `CREDENTIAL_FILES` does not name `~/.git-credentials` or `$XDG_CONFIG_HOME/git/credentials`, where `git credential-store` keeps a token in plain text. Read from the list; not run.
- **A token in a Codex config.** Tested on codex-cli 0.166.0 with a fake value: `shell_environment_policy.set.GH_TOKEN` in config.toml reaches `codex sandbox` despite `exclude`, since `set` is applied after it. `~/.codex/config.toml` is also readable by the shell, so a token written there is exposed either way.
- **Linux.** gh's keyring on Linux goes through the Secret Service over D-Bus, not a file, so a file deny may not reach it. Not tested: BF-MW3DJI45M3EV proved the keychain wall on macOS only.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

Tests: only fake values and throwaway items, in a temporary HOME; tests/helpers/seedling-sandbox.mjs runs the real sandboxes with no login.

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done T-MW3FIT16GT1W) on the pull request branch before routing (ops/backlog_cli.mjs route T-MW3FIT16GT1W ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.

## Reproduction and root-cause hypothesis

- **Empirical probes on parent commit `6cf6dc0` (macOS arm64, Claude Code 2.1.332, codex-cli 0.174.0, scratch HOME, synthetic values only):**
  - `git credential-store --help` confirms default plain-text credential files are `~/.git-credentials` and `$XDG_CONFIG_HOME/git/credentials` (falling back to `$HOME/.config/git/credentials` when `XDG_CONFIG_HOME` is unset or empty).
  - Real `codex sandbox` (codex-cli 0.174.0) with `[shell_environment_policy.set]\nGH_TOKEN = "fake-set-gh-token"` in `$CODEX_HOME/config.toml` exposed `GH_TOKEN=fake-set-gh-token` inside the sandboxed shell even with `-c shell_environment_policy.exclude=["GH_TOKEN", ...]`, and `-c shell_environment_policy.set={}` deep-merged rather than clearing the key. A trusted git repo's `.codex/config.toml` (including in an ancestor repo root above `cwd`) likewise injected `GH_TOKEN` via `shell_environment_policy.set`, and lowercase `gh_token` under `set` was also exported. Denying `config.toml` in `permissions.brainstorm.filesystem` did not break `codex sandbox` or `codex debug prompt-input`, while blocking `cat config.toml` inside the sandbox (`exit 1`).
  - No Linux machine with a running Secret Service (`org.freedesktop.secrets`) is available in this macOS session or on headless CI runners (`uname -s` = `Darwin`, `DBUS_SESSION_BUS_ADDRESS` unset).
- **Reproduce-first commands on parent commit `6cf6dc0` (before any fix in `ops/brainstorm.mjs`):**
  1. `node --test --test-name-pattern='git credential store is denied to a seedling' tests/ops-brainstorm.test.mjs` — **3/3 failed**:
     - Unit test failed: `CREDENTIAL_FILES` lacked `~/.git-credentials` (and `~/.config/git/credentials`).
     - Real Codex sandbox (`codex-cli 0.174.0`) read all three synthetic tokens (`fake-git-home-token`, `fake-git-default-xdg-token`, `fake-git-moved-xdg-token`) and `git credential-store get` returned `password=fake-git-home-token` (`homeCreds=0`, `defaultXdgCreds=0`, `xdgLinkCreds=0`, `xdgRealCreds=0`, `xdgTarget=0`, `helper=0`).
     - Real Claude sandbox (`Claude Code 2.1.332`) read all three synthetic tokens and `git credential-store get` returned `password=fake-git-home-token`.
  2. `node --test --test-name-pattern='a token set in a Codex config does not reach a seedling|seedling shell cannot read a Secret Service item' tests/brainstorm-codex-walls.test.mjs` — **3/3 AC2 failed, 2/2 AC3 skipped (`Linux Secret Service only`)**:
     - Unit test failed: `codexShellCredentialSets` did not exist.
     - Routed worker test failed: `inTab` exited `0` and launched Codex despite `[shell_environment_policy.set]\nGH_TOKEN = "fake-worker-gh-token"` in the routed worker's `config.toml`.
     - Real Codex CLI test: control confirmed `GH_TOKEN=fake-codex-set-token` reached `codex sandbox` despite `exclude`, and `codexArgs` did not throw.
- **Localisation:**
  - `ops/brainstorm.mjs:148-151`: `CREDENTIAL_FILES` omits `~/.git-credentials`, `~/.config/git/credentials`, and `~/.codex/config.toml`.
  - `ops/brainstorm.mjs:206-218`: `credentialFiles()` resolves `GH_CONFIG_DIR`, `XDG_CONFIG_HOME/gh`, `codexLoginFiles()` (only `auth.json`), and `claudeCredentialFiles()`, omitting `$XDG_CONFIG_HOME/git/credentials`, `~/.git-credentials`/`~/.config/git/credentials` symlink targets, and `config.toml` under `CODEX_HOME` / `~/.codex`.
  - `ops/brainstorm.mjs:485-490`: `codexLoginFiles()` covers only `auth.json` under `CODEX_HOME`, omitting `config.toml` and glob-character validation on resolved symlink targets.
  - `ops/brainstorm.mjs:508-524`, `555-576`, `753-766`: `codexArgs()`, `codexConfigTexts()`, `codexShellExcludes()`, and `checkedCodexSeedlingArgs()` inspect only `shell_environment_policy.exclude` (and only `codexHome/config.toml` plus one `dir/.codex/config.toml`), never checking `shell_environment_policy.set` in user, routed worker, or repo/ancestor `.codex/config.toml` configs or `-c` overrides, and never adding routed worker `config.toml` to `permissions.brainstorm.filesystem`.
- **Root-cause hypothesis:**
  1. Git's plain-text credential files (`~/.git-credentials`, `~/.config/git/credentials`, `$XDG_CONFIG_HOME/git/credentials`, and symlink targets) and Codex's `config.toml` (`~/.codex/config.toml`, `$CODEX_HOME/config.toml`, routed worker `config.toml`, and symlink targets) were omitted from `CREDENTIAL_FILES`, `credentialFiles()`, and `codexLoginFiles()`, leaving them readable by both sandboxes and Claude's `Read` tool.
  2. Codex applies `shell_environment_policy.set` after `shell_environment_policy.exclude` and deep-merges `-c` overrides rather than clearing table keys; because neither `codexArgs()` nor `checkedCodexSeedlingArgs()` parses `shell_environment_policy.set` from Codex config layers (user, routed worker, repo/ancestor `.codex/config.toml`, and `-c` words), a credential variable configured there passes straight into the sandboxed shell.
  - **Confirmation / refutation test:** Adding the git credential store paths and `~/.codex/config.toml` / `$CODEX_HOME/config.toml` (plus symlink targets) to `CREDENTIAL_FILES` / `credentialFiles()` / `codexLoginFiles()`, and adding fail-closed TOML inspection of `shell_environment_policy.set` across all Codex config layers in `codexArgs()` and `checkedCodexSeedlingArgs()`, must turn all 3 AC1 tests (including real Claude and Codex sandboxes + Claude `Read` tool, with unaware controls still reading the fake tokens) and all 3 AC2 tests green, while keeping default non-relocated `credentialFiles()` equal to `CREDENTIAL_FILES`. If any real sandbox still reads a synthetic token or a control fails to read it, the hypothesis is refuted and needs further investigation.

## Confirmed cause and fix

- **Confirmed cause:** Both parts of the root-cause hypothesis were confirmed against the real sandboxes on macOS arm64 (`Claude Code 2.1.332`, `codex-cli 0.174.0`, scratch `HOME`, synthetic values only):
  1. `CREDENTIAL_FILES` (`ops/brainstorm.mjs:148-151`) lacked `~/.git-credentials`, `~/.config/git/credentials`, and `~/.codex/config.toml`; `credentialFiles()` lacked `$XDG_CONFIG_HOME/git/credentials` and symlink target resolution for git's credential store; and `codexLoginFiles()` covered only `auth.json`, leaving `~/.codex/config.toml`, `$CODEX_HOME/config.toml`, and routed worker `config.toml` readable by seedling shells and Claude's `Read` tool.
  2. `codexArgs()` and `checkedCodexSeedlingArgs()` parsed only `shell_environment_policy.exclude` (and only `CODEX_HOME/config.toml` plus a single `dir/.codex/config.toml`), never checking `shell_environment_policy.set` in user, routed worker, or repo/ancestor `.codex/config.toml` files or `-c` overrides. Because Codex applies `set` after `exclude` and deep-merges `-c` tables rather than clearing keys, any token under `shell_environment_policy.set` bypassed `exclude` and entered the sandboxed shell.
- **Why the fix addresses it:**
  - `ops/brainstorm.mjs`: added `~/.git-credentials`, `~/.config/git/credentials`, and `~/.codex/config.toml` to `CREDENTIAL_FILES`; added `gitCredentialFiles()` to `credentialFiles()` (resolving `$XDG_CONFIG_HOME/git/credentials` and symlink targets while keeping unmodified defaults equal to `CREDENTIAL_FILES` and refusing relative or glob-bearing values/targets); extended `codexLoginFiles()` to cover `config.toml` beside `auth.json` (so Claude's shell & `Read` tool, Codex's profile, routed worker final boundary `checkedCodexSeedlingArgs()`, Socrates `--deny-credentials`, and Aristotle profiles all deny it); replaced regex-only `codexShellExcludes()` with `@iarna/toml` parsing and added `codexShellCredentialSets()` + `assertNoCodexShellCredentialSets()` across user/worker `CODEX_HOME/config.toml`, repo/ancestor `.codex/config.toml` (up to `.git`), and launch `-c` overrides in both `codexArgs()` and `checkedCodexSeedlingArgs()`.
  - `tests/ops-brainstorm.test.mjs` & `tests/brainstorm-codex-walls.test.mjs`: added regression tests (all failing on parent `6cf6dc0` and passing after the fix, with unaware controls reading the synthetic tokens) for AC1 (3/3 pass, 0 skipped), AC2 (3/3 pass, 0 skipped; full `tests/brainstorm-codex-walls.test.mjs` 40 pass, 0 fail, 2 skipped), and AC3 (`seedling shell cannot read a Secret Service item` for Codex and Claude, skipping cleanly on non-Linux / no-Secret-Service hosts).
  - `docs/research/seedling-sandbox.md`, `docs/OPS-MENU.md`, `changelog.d/t-mw3fit16gt1w.md`: documented the closed git credential store and Codex config routes, recorded Linux Secret Service as **not tested** (no Linux machine with a Secret Service available) with the operator's option on Linux (`gh auth login --insecure-storage` into `hosts.yml` or host-exported `GH_TOKEN`), and added the adopter-visible changelog fragment.

## Sibling search (found work — recorded, not minted; outside Wave 9's fixed scope)

- `ops/socrates.mjs:77-92` (`codexReviewConfig`): under `--deny-credentials`, denies credential files (now including git credential store and Codex `config.toml` via `credentialFiles`/`codexLoginFiles`), but does not pass `shell_environment_policy.exclude` for `CREDENTIAL_VARS` or check `shell_environment_policy.set` (network is off, though a reviewer shell could still print an environment token into its critique).
- `ops/aristotle_session.mjs:56`: static secret-path filter omits `.git-credentials`, `.config/git/credentials`, and `.codex/config.toml` (Aristotle launches with `--ignore-user-config` and already inherits `credentialFiles()` in `aristotleProfile()`).
- `plugin/lib/pm-guard.mjs:25-32, 54-63, 232-242` (`SECRET_REL_PATHS`, `pmSecretPaths`, `pmClaudeDeny`): omits `~/.git-credentials`, `~/.config/git/credentials`, `$XDG_CONFIG_HOME/git/credentials`, and `~/.codex/config.toml` / `$CODEX_HOME/config.toml`.
- `ops/einstein_replay.mjs:15` (`SECRET_PATHS`): replay Seatbelt profile omits `.git-credentials`, `.config/git/credentials`, and `.codex/config.toml` (replay runs offline with no network).
- Custom `git credential-store --file=<path>` configured in `~/.gitconfig` / `$XDG_CONFIG_HOME/git/config`: not parsed or denied (documented as a residual limit in `docs/OPS-MENU.md` and `docs/research/seedling-sandbox.md`).

## Agent decisions

- Agent decision (2026-12-06, yolo): refuse Codex launches fail-closed (naming the variable and config file) when `shell_environment_policy.set` sets any `CREDENTIAL_VARS` entry (case-insensitively) or the config cannot be parsed, and also deny `~/.codex/config.toml` / `$CODEX_HOME/config.toml` / routed worker `config.toml` in `CREDENTIAL_FILES` and `codexLoginFiles`. Why: empirically verified on `codex-cli 0.174.0` that `-c shell_environment_policy.set={}` merges rather than clearing keys, `-c shell_environment_policy.set.<VAR>=""` leaves empty env vars in the shell (violating the existing `assertNoToken` invariant), and refusing fail-closed matches Orbit's established policy for unnameable paths and unreadable `exclude` lists while file denies stop direct reads of `config.toml` in both Claude and Codex. Alternatives: blindly pass `-c shell_environment_policy.set.<VAR>=""` for every credential var (rejected: exports empty `GH_TOKEN=` into every shell, breaks existing `assertNoToken` tests, and fails to handle lowercase keys or malformed configs); check only `exclude` and rely on file denies alone (rejected: leaves `shell_environment_policy.set.GH_TOKEN` reaching the sandboxed shell).
- Agent decision (2026-12-06, yolo): record Linux Secret Service (`org.freedesktop.secrets` over D-Bus) as "not tested" with the operator's option on Linux (`gh auth login --insecure-storage` into `hosts.yml` or host-exported `GH_TOKEN`) and ship real `secret-tool` tests that skip where no Secret Service runs. Why: no Linux machine with a running Secret Service is available to this macOS worker or headless CI runners, and the review note explicitly directs recording "not tested" with the operator's option rather than guessing a result. Alternatives: scrub `DBUS_SESSION_BUS_ADDRESS` blindly and claim the route is closed (rejected: `libsecret`/`go-keyring` also falls back to `$XDG_RUNTIME_DIR/bus` and guessing a verdict without testing on Linux is explicitly forbidden); omit the Linux test until a Linux runner exists (rejected: AC3 explicitly requires the test named `'seedling shell cannot read a Secret Service item'` that skips where no Secret Service runs).
- Agent decision (2026-12-06, yolo): follow the task's dated operator decision (2026-12-05) — stage `done`, open PR, wait for `ci-ok` green, then commit `route T-MW3FIT16GT1W ops --detail "..."` and do not queue `gh pr merge --auto` — over the drain note's general self-merge grant. Why: the task body and `EN-MX9ZG5F7A8DU` explicitly require personal operator/PM review of this credential wall before merge. Alternatives: queue `gh pr merge --auto` under the drain grant (rejected: contradicts the dated operator decision); leave the task unrouted (rejected: the operator/PM review queue would not pick it up).
