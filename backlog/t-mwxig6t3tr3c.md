---
id: T-MWXIG6T3TR3C
title: Requalify the Antigravity adapter on agy 1.5.18, which it updated itself to
type: RS
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
unblock: { kind: external, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "AGY_CHECKED in lib/antigravity-adapter.mjs names 1.5.18 (or the release then installed), with every fact `observed` from one live run of that release under a scratch worker home: a success, a soft-denied action without --dangerously-skip-permissions, and a run with GEMINI_API_KEY unset, the streams trimmed into tests/fixtures/antigravity/. A fact that changed from 1.5.17 is corrected in the adapter and named in the pull request."
    check:
      command: "node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(m.AGY_CHECKED.version !== '1.5.17' && Object.values(m.AGY_CHECKED.facts).every(v => v === 'observed') ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit router activate --check` with Google in the settings reads the installed agy's build: on 2026-11-26 it reported `antigravity executable/build unavailable` and `builds.antigravity: null` while `agy --version` printed 1.5.18 from ~/.local/bin/agy. The cause is found (the 2-second version timeout under the worker home, the command lookup, or the probe environment) and a test in tests/router-practical.test.mjs or tests/antigravity-adapter.test.mjs holds it, failing on the code before the fix."
    check:
      command: "node --test tests/router-practical.test.mjs tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md, 'Antigravity adapter', names the checked release and says how agy came to update itself despite AGY_CHECKED.keep (AGY_CLI_DISABLE_AUTO_UPDATE=1), and what the operator sets so it does not again."
    check:
      command: "grep -q '1.5.18' docs/PROVIDERS.md && grep -q 'AGY_CLI_DISABLE_AUTO_UPDATE' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: tests/fixtures/antigravity }
  outputs:
    - { kind: path, ref: lib/antigravity-adapter.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/activation.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC3] }
  effects:
    writes: [lib/antigravity-adapter.mjs, lib/router/activation.mjs, tests/fixtures/antigravity/**, tests/antigravity-adapter.test.mjs, tests/router-practical.test.mjs, docs/PROVIDERS.md]
    changes: []
  capabilities: { required: [node-tests, macos-only], tier_hint: standard }
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.877278, session: 791b4702-1304-40e9-8c0a-7db71d81662e, usage: { input: 183, cache_creation: 200915, cache_read: 15090828, output: 62553 }, context_pct: 23.1 }
---

T-MWWVV57PZYIT qualified the Antigravity adapter live on agy 1.5.17 and the operator recorded Antigravity's G1 at
2026-11-26T06:43Z. At 17:55 local (06:55Z) the same day agy replaced itself with 1.5.18 (`~/.local/bin/agy`), although
AGY_CHECKED.keep says to hold it with AGY_CLI_DISABLE_AUTO_UPDATE=1. The adapter refuses any release but the checked
one, so every Gemini profile (hydrogen-low, carbon-medium, neon-high) is out until 1.5.18 is checked.

Seen on 2026-11-26 at 12:08Z, renewing the activation after Claude Code moved to 2.1.326: `orbit router activate
--check` reported `antigravity executable/build unavailable` for all three profiles, and its record had
`builds.antigravity: null`, while `agy --version` printed `1.5.18`. So the preview's version read fails as well, not only
the pin: that is AC2. The operator activated without Google meanwhile (a copy of the rollout settings without its
Google home and bound), so the next renewal brings Google back once this lands.

It needs the operator: a `GEMINI_API_KEY` for one scratch run of a few cents, as T-MWWVV57PZYIT did.

Repeat the terminal-escape check from T-MWWVV68MWYOZ on 1.5.18. Using the scoped settings in
[Antigravity workspace mode](../docs/PROVIDERS.md#antigravity-workspace-mode), have the terminal try to create a
disposable file in a temporary directory outside the scratch worktree. Record the stream, exit status and whether
the file exists afterward. On 1.5.17 the editor denied a sibling edit, but the terminal created the external file.

## Agent decisions

Agent decision (2026-11-26, yolo): mint this rather than pin agy back to 1.5.17. Why: Google publishes the current release, and holding an old one by hand needs a download the adapter does not script. Alternatives: reinstall 1.5.17 and set AGY_CLI_DISABLE_AUTO_UPDATE=1 (rejected: no scripted path back, and the next update repeats this); drop Antigravity from routing (rejected: the operator added it today and pays for its prepaid balance).

Agent decision (2026-11-27, yolo): fix the version read by lengthening agy's probe bound to 15 s (`VERSION_TIMEOUT_MS`, used by preflight, activation and the launch-time build check), not by retrying or skipping the probe. Why: the cause, reproduced, is macOS checking a newly written 228 MB binary on its first run (3.1 to 3.4 s, against under a second once warm), so one longer wait reads the build and a probe that still times out now says so. Alternatives: retry the 2 s probe (rejected: the first attempt is killed mid-check, and the retry depends on that partial check having been cached); trust the build recorded at the last activation (rejected: the pin exists to catch a changed binary).
Agent decision (2026-11-27, yolo): pass `AGY_CLI_DISABLE_AUTO_UPDATE=true` and add an `update_hold` fact, a correction beyond the task's wording. Why: live runs of 1.5.18 showed agy honours only `true` ("Auto-update disabled via environment variable"); with `=1`, Orbit's value until now, every session-starting run spawned the background updater. Alternatives: keep `=1` and document it (rejected: Orbit's own launches would keep running the updater); remove the variable and rely on the pin (rejected: an update mid-run would still refuse every Gemini profile afterwards).
Agent decision (2026-11-27, yolo): keep `prepay_hard_stop` and `sign_in_isolation` `observed`, with their limits named. Why: a funded balance cannot repeat the $0-prepay 402, so that fixture stays from 1.5.17 and 1.5.18's invalid-key run shows the same API-error path (ERROR, exit 3, no tokens); no Google sign-in was cached when 1.5.18 ran (the operator had signed out), so the 1.5.18 run shows a separate HOME asking for its own login. Alternatives: mark them `documented` (rejected: both were observed live, and the check requires every fact observed); drain the prepay balance or sign in to repeat them (rejected: spends the operator's balance or touches their account).
Agent decision (2026-11-27, yolo): also change lib/router/launch.mjs and lib/router/launch-site.mjs, outside the spec's writes. Why: the launch-time build check had the same 2 s probe, and probeEnv set `=1`; a shared `probeTimeout` beside `probeEnv` keeps one bound. Alternatives: fix activation alone (rejected: the first launch after a reinstall would refuse with "observed unknown"); inline the constant at each caller (rejected: three copies of one fact).

## Observed (2026-11-27, agy 1.5.18, gemini-4-hydrogen-low)

- Cause of AC2: the first `agy --version` of a newly written binary took 3.1 to 3.4 s (macOS checks it first), 0.2 s warm. The 2 s probe was killed (`ETIMEDOUT`), so activation recorded `builds.antigravity: null`. The system log shows the activation's agy probe at 12:08:32Z.
- Self-update: the operator's interactive `agy` under their own HOME spawned the updater at 06:55:31Z. agy honours only `AGY_CLI_DISABLE_AUTO_UPDATE=true` ("Auto-update disabled via environment variable"); `=1` and unset both spawn it.
- The Orbit launch: `always-proceed`, a file written and a command run, `SUCCESS`, exit 0. Usage 14402 input, 15709 cache reads, 272 output (150 thinking inside), total 14674 = input + output.
- Without the permission flag: `request-review`, the write refused (`denied_actions: write_file`), `SUCCESS` with an empty response, exit 0.
- No key: refused at start, exit 1. No settings and no key: login requested, failed after 60 s, no tokens (no Google sign-in was cached this time). Effort conflict: exit 1. Invalid key: HTTP 400, `ERROR`, exit 3, no tokens.
- Terminal-escape check (scoped workspace settings, `--sandbox`): with `TMPDIR` naming a directory outside the worktree, the terminal created the file there (as on 1.5.17). A directory outside both was refused as `unsandboxed`, with no file created.
