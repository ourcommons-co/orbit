---
id: BF-MWK1WHVLQ2HI
title: "Morse: record the client version when a Claude or headless session enrolls"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A session the Claude hook enrolls carries the installed client's version on its ref, read once from `claude --version` (2 s limit, cached by binary path and mtime) when ORBIT_CLAUDE_VERSION is unset; a failed read enrolls with a null version and never blocks the session. The test 'the hook enrolls with the installed client version' in tests/morse-claude.test.mjs fails before the fix."
    check:
      command: "grep -q 'the hook enrolls with the installed client version' tests/morse-claude.test.mjs && node --test tests/morse-claude.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`morseLaunch` records the harness version for a headless Claude or Codex launch and passes it to the capability check, so a qualified row for that version reads as supported. The test 'a headless launch enrolls with its harness version' in tests/morse-launch.test.mjs covers both harnesses and the null case."
    check:
      command: "grep -q 'a headless launch enrolls with its harness version' tests/morse-launch.test.mjs && node --test tests/morse-launch.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/claude.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: path, ref: lib/morse/capabilities.mjs }
    - { kind: path, ref: lib/router/launch-site.mjs }
  outputs:
    - { kind: path, ref: "lib/morse/client-version.mjs", ac: [AC1, AC2] }
  effects:
    writes: ["lib/morse/client-version.mjs", "lib/morse/claude.mjs", "lib/morse/launch.mjs", "tests/morse-claude.test.mjs", "tests/morse-launch.test.mjs"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a1e7eb-3ddd-7de3-bf94-1bd91adb89a4, usage: { input: 90261, cache_read: 1108864, output: 9479 }, context_pct: 36.3 }
---

No production path records a client version. The hook reads only ORBIT_CLAUDE_VERSION (lib/morse/claude.mjs:136), which nothing sets, and `morseLaunch` passes none (lib/morse/launch.mjs:45-46). `capability()` returns unprobed for a null version (lib/morse/capabilities.mjs:49), so Claude AskUserQuestion answering, Claude pause and every transfer stay off whatever `orbit morse qualify` records.

Fix: one helper, lib/morse/client-version.mjs, that returns the same version string the Router compares (lib/router/launch-site.mjs:71), used by both enrollers. T-MWA9ASKQY63Q (Router build drift) should reuse it.

## Reproduction and root cause

Before the fix, on parent runtime code, `node --test --test-name-pattern='the hook enrolls with the installed client version|a headless launch enrolls with its harness version' tests/morse-claude.test.mjs tests/morse-launch.test.mjs` exited 1: the hook and both installed harness cases enrolled with null instead of the fixture's full version string. The failed-read cases already passed.

Hypothesis: enrollment never discovers the installed build. `lib/morse/claude.mjs:136` defaults only to the unset ORBIT_CLAUDE_VERSION; `lib/morse/launch.mjs:45-46` supplies no version to enroll or supported. `lib/morse/capabilities.mjs:49` then cannot match version-qualified probes. A shared bounded discovery returning Router's trimmed stdout (`lib/router/launch-site.mjs:65-66`) should make both regression tests pass and enable a matching qualification. A discovered version with capabilities still absent would refute the hypothesis that enrollment propagation is sufficient.

Confirmed: both regression tests pass with the shared discovery helper. Matching Claude interactive answer and headless pause qualifications now appear on enrolled refs. The cache survives separate hook processes, invalidates on mtime or resolved-path changes, and caches null on failed/empty/timed-out reads. Missing executables and corrupt or unwritable caches still allow enrollment.

## Agent decisions

Agent decision (2026-11-17, yolo): persist the version cache under the caller's Morse home and probe only at enrollment, retaining Router's complete trimmed output. Why: hook invocations are separate processes, and qualification keys must match exactly. Alternatives: process-local cache (rejected: each hook process would probe again); parse only the semantic version (rejected: Router compares the full build string).

## Sibling search

`ops/morse.mjs:216-217` explicitly accepts `--version` for manual enrollment; the inbox bridge at `lib/morse/broker.mjs:278` deliberately records unknown for an already-running worker, whose original build cannot be inferred from today's installed binary. Neither is another automatic enrollment bug. Router build discovery in launch-site, activation and children remains separate; existing T-MWA9ASKQY63Q now names the shared helper for its follow-up. No new task minted.

Lesson: none.
