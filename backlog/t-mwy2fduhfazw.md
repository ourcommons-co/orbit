---
id: T-MWY2FDUHFAZW
title: Remaining harness version probes outlast their bound on a binary's first run after an upgrade
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit router check-upgrades` (lib/router/check-upgrades.mjs `version`, 2000 ms) reads the build of a codex or claude it has just installed whose first `--version` takes 7 s, instead of reading null, and a probe that never answers says it timed out. A named test in tests/router-cli-upgrades.test.mjs uses a fixture executable that answers after the delay and fails on the code before the fix."
    check:
      command: "node --test tests/router-cli-upgrades.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The Morse client version (lib/morse/client-version.mjs, 2000 ms) reads a harness whose first `--version` takes 7 s, and a probe killed at its bound is not cached as a null version for that binary and mtime: the next call probes again. The Codex durable-plan capability probe (lib/durable-plan-codex-capability.mjs, 1500 ms) reads a 7 s codex instead of reporting `Codex unavailable`. Each has a named case with a slow fixture executable."
    check:
      command: "node --test tests/morse-claude.test.mjs tests/durable-plan-codex-capability.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "chain/launch-agent.sh's CHAIN_CLI_VERSION_JSON probe (2000 ms) and ops/aristotle_session.mjs (10000 ms) use the shared bound (`VERSION_TIMEOUT_MS`, lib/harness-version.mjs), or the task records why one keeps its own; the launch-agent probe has a slow-fixture case in tests/launch-agent.test.mjs."
    check:
      command: "node --test tests/launch-agent.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/harness-version.mjs }
  outputs:
    - { kind: path, ref: lib/router/check-upgrades.mjs, ac: [AC1] }
    - { kind: path, ref: lib/morse/client-version.mjs, ac: [AC2] }
  effects:
    writes: [lib/router/check-upgrades.mjs, lib/morse/client-version.mjs, lib/durable-plan-codex-capability.mjs, chain/launch-agent.sh, ops/aristotle_session.mjs, tests/router-cli-upgrades.test.mjs, tests/morse-claude.test.mjs, tests/durable-plan-codex-capability.test.mjs, tests/launch-agent.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a21a6d-fadf-7a50-b223-7d23f447ce42, usage: { input: 82696, cache_read: 1156096, output: 9700 }, context_pct: 38.9 }
---

Siblings of T-MWXLVOODI5VD, left out of its scope. macOS checks a newly written executable on its first launch, and the
check grows with the binary: the harness CLIs are 200 to 350 MB single Mach-O files, and the first `--version` after an
upgrade took agy 1.5.18 3.4 s, claude 2.1.326 4.3 s and codex 0.171.0 6.2 s (measured 2026-11-27). T-MWXLVOODI5VD gave
the router's probes (activation, the launch-time build check, the child probe, requalification and headless
dispatch's cli_version) one shared 15 s bound, `VERSION_TIMEOUT_MS` in lib/harness-version.mjs, with
`versionTimedOut` and `versionTimeoutDetail` to report a probe killed at it.

These probes still use their own short bound:

- lib/router/check-upgrades.mjs `version()`, 2000 ms. It probes the binary check-upgrades has just installed, which is
  exactly the first run, so it is the likeliest of all to read null.
- lib/morse/client-version.mjs, 2000 ms, and it caches a failed read on disk by resolved binary and mtime. A first
  run that times out after an upgrade is cached as null, so the client version stays unknown until the next upgrade.
  Its callers are hooks and enrollment, which are best effort, so weigh the bound against hook latency: one option is
  to keep a short bound there but never cache a timeout.
- lib/durable-plan-codex-capability.mjs `discover()`, 1500 ms: a timeout reads as `Codex unavailable` and falls back.
- chain/launch-agent.sh's CHAIN_CLI_VERSION_JSON probe, 2000 ms: a version record only, so a miss there is cosmetic.
- ops/aristotle_session.mjs, 10000 ms: over the 6.2 s measured, under the shared bound.

Tests that prove it: for each, the smallest input as its own named case, a fixture executable that answers after the
delay (Atomics.wait in a node script, with a `clock-allow:` line, as the R1 cases T-MWXLVOODI5VD added in
tests/router-practical.test.mjs), and a failure mode: a probe that never answers (an injected spawnSync result with
`error.code === 'ETIMEDOUT'`, so the test does not wait out 15 s) is reported as a timeout, not an unknown build.

## Investigation

Parent-code reproduction: `node --test --test-name-pattern='R1:.*7 s' tests/router-cli-upgrades.test.mjs tests/morse-claude.test.mjs tests/durable-plan-codex-capability.test.mjs tests/launch-agent.test.mjs` failed all four named cases before any runtime change. Check-upgrades retained 1.0.1 instead of reading 1.0.2; Morse returned null; durable-plan returned no version; launch-agent emitted no version JSON. Each ended near its old 1.5 or 2 second limit.

Root-cause hypothesis (before fix): independent version bounds kill valid first-launch executables before macOS verification finishes. `lib/router/check-upgrades.mjs:27`, `lib/morse/client-version.mjs:10,39-42`, `lib/durable-plan-codex-capability.mjs:46-47` and `chain/launch-agent.sh:194` confirm short bounds and collapsed errors; Morse persists that transient failure by binary and mtime. A shared 15 second bound should make all four fixtures pass; injected ETIMEDOUT should produce a specific diagnostic and no Morse timeout cache. Failure under the shared bound would refute this diagnosis.

Agent decision (2026-11-27, yolo): use the shared 15 second bound for all five probes and retry Morse timeouts without caching them. Why: AC2 requires a 7 second first-launch read, while warm reads and successful cached hook reads remain fast. Alternatives: retain Morse's 2 second bound (rejected: cannot satisfy the required first read); cache timeout nulls with a TTL (rejected: still hides a recovered binary and adds expiry policy).

Confirmed cause: all four seven-second regressions pass after replacing the short bounds, and Aristotle's eleven-second probe passes under the same shared bound. Injected ETIMEDOUT results report the timeout at all five sites. Morse retries the same binary and mtime after timeouts and invalidates legacy null caches; successful reads and ordinary failed reads remain cached. AC1, AC2 and AC3 local commands pass; AC4 is left unset pending final-head CI, and closure is proposed conditional on that CI and merge.

Found work: BF-MWY97XUVF8WX — Hook envelopes can terminate shared harness version probes before enrollment or fallback. Nearby version probes already use the shared bound; the distinct remaining issue is the enclosing hook budget.

Lesson: none (the violated invariant is covered by the regression tests).


Broader verification found old launcher expectations in tests/run.test.mjs: they still omitted a three-second response and bounded the entire launch at the new inner 15-second bound. Updated the slow-response contract to retain its version; the existing never-answering process/group cleanup cases use a fixture-only spawnSync preload with a two-second bound. The production bound is unchanged. Added the new shared-helper test imports to the review coverage manifest.

Additional found work: BF-MWY9OKYAUTU5 — Dry supervisor timeout test still assumes its stub started before the deadline. Concurrent local checking hit the same missing-stub assertion described by archived T-MVUHPREOXJPW; the isolated test passed. This fixture issue is separate from version discovery.
