---
id: T-MX992IFWT8SY
title: Sign the google-sub worker home in where the Socrates review wall can reach it
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MX8FD4XGYYB6]
blocked_reason: null
created: 2026-12-05
origin: { by: operator }
unblock: { kind: external, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`antigravitySeat` (ops/socrates.mjs) takes `carbon-sub-high` for a google-sub worker home signed in through agy's file-based secret store, whose `Library/Keychains` is not the operator's own keychain, and still passes over one that links the operator's keychain. Test in tests/socrates.test.mjs: 'a google-sub worker home signed in through agy's file store is taken as carbon-sub-high'."
    check:
      command: "grep -q \"a google-sub worker home signed in through agy's file store is taken as carbon-sub-high\" tests/socrates.test.mjs && node --test tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md, \"The Socrates reviewer seat\", says how the google-sub worker home is signed in so a review inside the wall can use it, whether an unwalled dispatch on the same home still finds that sign-in, and names a live review turn on `carbon-sub-high` (tests/fixtures/antigravity/socrates-review-sub-success.ndjson); docs/SOCRATES.md says the same in one sentence."
    check:
      command: "sed -n '/^#### The Socrates reviewer seat/,/^##/p' docs/PROVIDERS.md | grep -q 'socrates-review-sub-success' && test -s tests/fixtures/antigravity/socrates-review-sub-success.ndjson && grep -q 'file-based secret store' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/socrates.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: lib/router/provider-home.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
  outputs:
    - kind: interface
      ref: ops/socrates.mjs antigravitySeat on a file-store google-sub home
      ac: [AC1]
    - kind: doc
      ref: docs/PROVIDERS.md
      ac: [AC2]
  effects:
    writes:
      - ops/socrates.mjs
      - lib/antigravity-adapter.mjs
      - lib/router/activation.mjs
      - ops/brainstorm.mjs
      - plugin/lib/pm-guard.mjs
      - tests/socrates.test.mjs
      - tests/pm-guard.test.mjs
      - tests/socrates-mcp-carbon.test.mjs
      - tests/helpers/practical-router.mjs
      - tests/fixtures/antigravity/socrates-review-sub-*
      - docs/PROVIDERS.md
      - docs/SOCRATES.md
      - docs/ROUTER-ADOPTING.md
      - changelog.d/t-mx992ifwt8sy.md
      - backlog/t-mx992ifwt8sy.md
    changes: []
  capabilities:
    required:
      - node-tests
      - macos-only
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 10.501755, session: bfa6c943-ea6b-47cc-9daa-4feb8dbad23e, usage: { input: 330, cache_creation: 281481, cache_read: 30954035, output: 102889 }, context_pct: 29.6 }
---

Found while doing T-MX8FD4XGYYB6. `node ops/socrates.mjs --reviewer antigravity` runs agy inside a macOS `sandbox-exec`
wall that denies reads of `~/Library/Keychains` and running `/usr/bin/security` (`reviewWallProfile`,
lib/antigravity-adapter.mjs), so a reviewer's command cannot read any keychain item that trusts `security`, gh's token
among them. agy reads its Google sign-in through `/usr/bin/security`. On the machine where T-MX8FD4XGYYB6 was
qualified, the `google-sub` worker home's `Library/Keychains` is a link to the operator's own keychain, so inside the
wall agy was not signed in ("Please sign in to view available models"), and Socrates passes over `carbon-sub-high`
(`reviewKeychainProblem`) and pays for `carbon-high` (about USD 1 to 2 a review, docs/PROVIDERS.md, "Live spend").

agy has a fallback: denied `/usr/bin/security`, its log says "OS credential manager unavailable (fork/exec
/usr/bin/security: operation not permitted); falling back to file-based secret storage" (agy 1.5.24, observed
2026-12-05 under a scratch HOME). Signing the subscription worker home in once that way, with the home's keychain no
longer the operator's, should let the free seat run inside the wall. Not checked: where agy keeps that file store,
whether it holds a subscription sign-in across runs, and whether an unwalled dispatch on the same home (which can run
`security`) still finds it. Those are this task's questions.

The sign-in itself is the operator's (a browser login under the worker home), which is why `unblock` is `external`:
the agent prepares the command and the checks, the operator signs in, and the agent then records one live review turn
on `carbon-sub-high` (inside the 30-turn cap T-MX8FD4XGYYB6 set for that profile) and an unwalled dispatch check.

Related: T-MX8FD4XGYYB6 (the reviewer), T-MX8FHNVODRN8 (the panel, which would take the free seat), NF-MWWRKC0OCHUR
(dedicated worker homes).

## What was found (2026-12-07)

- agy's file store under a worker home: the Google sign-in in `.gemini/antigravity-cli/antigravity-oauth-token`
  (0600, JSON `token` with `access_token`, `refresh_token`, `expiry`; `auth_method`, `id_token_email`), plugin secrets
  in `Library/Application Support/antigravity/plugin-secrets.json`. `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` makes agy keep
  the sign-in there (its log: "Using file-based token storage because AGY_CLI_FORCE_FILE_TOKEN_STORAGE is set").
- The sign-in needs interactive `agy` under a terminal: `agy -p` refuses without one ("not logged in and no
  controlling terminal") and its print-mode prompt waits 60 seconds. The operator signed `~/.orbit/router/workers/google-sub`
  in at 14:19 with the force switch, `/usr/bin/security` and `/usr/bin/open` denied, after its `Library/Keychains` link
  to the operator's keychain was removed (restore: `ln -s ~/Library/Keychains ~/.orbit/router/workers/google-sub/Library/Keychains`).
- It holds across runs, walled and unwalled: `agy -p /usage` answered inside a wall denying `/usr/bin/security`,
  unwalled without the switch and unwalled with it, each loading the file's token.
- One live review turn on `carbon-sub-high` (agy 1.5.24, 4.9 minutes, 27 reads and 5 commands, no denials):
  tests/fixtures/antigravity/socrates-review-sub-success.ndjson. Its critique found the plaintext token undenied to
  Orbit's other sandboxes; this task now denies it (`CREDENTIAL_FILES`, the PM guard) and lets only the review's own
  seat read it.
- Machine state left for the operator: `~/.local/bin/agy` is 1.5.25. An unheld agy launched at 14:03 under the
  operator's HOME updated it. An earlier probe of this task's had also updated it at 13:56, and that one was put back.
  Orbit's preflight refuses 1.5.25. The kept 1.5.24 binary is `~/.local/bin/agy.1796612603187603000.old`.

## Decisions

Agent decision (2026-12-07, yolo): `carbon-sub-high` needs a refresh token in agy's file store, as well as a keychain that is not the operator's. Why: the wall denies `/usr/bin/security` for every home, so a home without the file-store sign-in fails at run time ("authentication required") instead of falling to `carbon-high`. Alternatives: keep only the operator-keychain check (rejected: the review fails rather than stepping down); probe agy for each seat check (rejected: `orbit pm health` and every seat check would launch agy).

Agent decision (2026-12-07, yolo): `workerEnv` sets `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` for a subscription home signed in through the file store. Why: every Orbit launch then reads and refreshes the same file; without the switch, where an unwalled refresh writes is unchecked. Alternatives: rely on agy's silent fallback (rejected: the refresh write is unchecked); set it for every subscription home (rejected: a home signed in through a keychain of its own would lose its sign-in).

Agent decision (2026-12-07, yolo): deny `~/**/antigravity-oauth-token` in `CREDENTIAL_FILES` and the PM guard, and let the wall allow only the review seat's own file. Why: moving the sign-in out of the keychain would otherwise hand a plaintext refresh token to every read-only sandbox. Alternatives: leave it undenied (rejected: regresses the isolation the keychain deny gave); deny it with no exception (rejected: checked live, agy is then not signed in inside the wall).

Agent decision (2026-12-07, yolo): `_gemini_resume` (ops/agents.zsh) is unchanged. Why: an unwalled agy without the switch read the file sign-in (observed), and the zsh layer would be a second place spelling the file's path. Alternatives: add the switch there (rejected: only the refresh-write location is open, recorded in docs/PROVIDERS.md); refuse resume on such homes (rejected: resume works).

Agent decision (2026-12-07, yolo): the live turn ran through `reviewTurn` with a clone of the kept agy 1.5.24 first on PATH. Why: the CLI keeps no raw stream for the fixture, and the installed agy had been updated to 1.5.25, which preflight refuses. Alternatives: the CLI end to end (rejected: no raw stream); a tee-ing agy wrapper (rejected: agy's launcher shim would name the wrapper's target and trip `reviewLauncherProblem`); reinstall 1.5.24 over the operator's binary (rejected: that undoes an update an operator-owned session made).

Agent decision (2026-12-07, yolo): spec.effects.writes grows to the files this change needed: tests/helpers/practical-router.mjs, ops/brainstorm.mjs, plugin/lib/pm-guard.mjs, tests/pm-guard.test.mjs, tests/socrates-mcp-carbon.test.mjs (an assertion that read any `antigravity` in a launch command, now the reviewer flag), lib/router/activation.mjs, docs/ROUTER-ADOPTING.md and changelog.d. lib/router/provider-home.mjs is unchanged. Why: the fixture sign-in, the credential denials and the activation's sign-in hint live there. Alternatives: plant the sign-in in each test fixture (rejected: three fixtures repeat one helper's job); leave the token undenied to stay inside the list (rejected: see the denial decision).

Agent decision (2026-12-07, yolo): no 3-seat `orbit socrates panel` run on this task at execution. Why: the panel protocol gates a spec while it is drafted, before minting or a drain, and this task was minted already. The one independent Carbon critique taken here (the live turn) was cross-examined against the code and acted on: the credential denials, the before-and-after token check and the sign-in hints came from it, and its claim that resume would fail was checked and found false. Alternatives: run the full panel now (rejected: two more frontier turns for a gate that applies before minting); take no review (rejected: this change moves a credential out of the keychain).
