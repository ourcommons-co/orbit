---
id: BF-MWSO8SCJPW30
title: The Aristotle audio test checks its own cache folder, not the whole system temporary directory
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/aristotle.test.mjs checks that the audio session it ran removed its own cache folder, not that the system temporary directory holds no recent `orbit-aristotle-audio-` folder. The case 'a concurrent audio session cache does not fail the cleanup check' creates an `orbit-aristotle-audio-` folder of its own under `tmpdir()` while the AC3 session runs, the cleanup assertion still passes, and it removes the folder afterwards; it fails on the code before the fix. A cache that the session leaves behind still fails the assertion."
    check:
      command: "grep -q 'a concurrent audio session cache does not fail the cleanup check' tests/aristotle.test.mjs && ! grep -q 'readdirSync(tmpdir())' tests/aristotle.test.mjs && node --test tests/aristotle.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "tests/aristotle.test.mjs" }
    - { kind: path, ref: "ops/aristotle.mjs" }
    - { kind: path, ref: "tests/morse-rehearsal.test.mjs" }
  outputs:
    - { kind: fixture, ref: "tests/aristotle.test.mjs: the session's own audio cache folder checked", ac: [AC1] }
  effects:
    writes: ["tests/aristotle.test.mjs", "backlog/bf-mwso8scjpw30.md"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2074d-db66-7fc3-be52-c31d9153568e, usage: { input: 45789, cache_read: 591872, output: 3476 }, context_pct: 12.2 }
---

A test asserts on the whole system temporary directory, so any other audio session running within the last minute fails
it. Recorded by BF-MWOCD5PE7MDU (#1415), which fixed the same pattern in tests/morse-rehearsal.test.mjs by checking each
run's own folder.

## What is wrong

Verified on origin/main 520756af. tests/aristotle.test.mjs:228 (in 'AC3 completed prose passes through the listening
formatter and the session audio; /stop clears the queued utterance') lists `tmpdir()` and asserts that no
`orbit-aristotle-audio-` folder has an mtime in the last 60 seconds. ops/aristotle.mjs:226 makes the cache with
`mkdtempSync(join(tmpdir(), 'orbit-aristotle-audio-'))`. A second suite run, or the operator's own Aristotle session,
puts such a folder there.

## Root-cause hypothesis

The assertion stands in for "my session removed its folder" with a listing that other processes write to. Confirming
evidence: a folder made by hand during the run fails the case on the parent commit.

## How

Follow templates/kinds/bugfix.md. Give the child a temporary directory of its own (TMPDIR in the spawned environment,
inside the fixture's root) and list that, or find the folder the run made by another observable. Change no production
code. Keep the assertion that the cache is gone.

## Tests that prove it

The named case, next to AC3's, sharing its worker and player stand-ins; and one run with the removal in ops/aristotle.mjs
disabled by hand, recorded in the pull request, to see the assertion still fails when a cache is left.

## Investigation

Root-cause hypothesis (before the fix): the cleanup check observes shared system temporary storage rather than the session's cache. A foreign cache created while the held player runs should fail the old assertion; an isolated child TMPDIR should pass with that foreign cache still present. A remaining session cache must still fail.

Reproduced against the parent cleanup assertion with only the regression case added: `node --test --test-name-pattern='a concurrent audio session cache does not fail the cleanup check' tests/aristotle.test.mjs` failed (exit 1), `the audio cache is removed`, actual 1 versus expected 0 at tests/aristotle.test.mjs:233. The foreign folder is created after the held player starts and removed by test teardown. Production creates the cache at ops/aristotle.mjs:226 and removes it at :269; the old assertion at tests/aristotle.test.mjs:228 scans all of tmpdir(), including unrelated sessions.

## Resolution and verification

The shared AC3/regression fixture now gives its child a fresh `TMPDIR` under the fixture root, verifies the cache exists while playback is held, and checks that directory for cache removal after exit. The concurrent case leaves its foreign system-temp cache present through the cleanup assertion and removes it in teardown. Production code is unchanged.

Failure-mode check: temporarily removed only `rmSync(audio.cache, { recursive: true, force: true });` at ops/aristotle.mjs:269, then ran `node --test --test-name-pattern='AC3 completed prose|a concurrent audio session cache does not fail the cleanup check' tests/aristotle.test.mjs`. Both cases failed (exit 1) at `the audio cache is removed`, listing the leaked cache instead of `[]`. Restored production code immediately afterwards. With removal restored, both cases pass (2/2).

Sibling search: `rg -n 'readdirSync\(tmpdir\(\)\)|mtimeMs.*60000|orbit-aristotle-audio-' tests ops` found no other shared-temp cleanup assertions. Morse's regression already checks its own folder. Found work: none. Lesson: none (the violated invariant is captured by this regression).

Design consultation: project query `what broke when audio cache cleanup tests inspected the system temporary directory` had no fitting result. Queries for testing-and-verification, code-design-and-refactoring and reliability-and-operations used the expected directives recorded in the PR. Applied CLAG-04-BUILD_EXPECTED_VALUES_DYNAMICALLY to the fixture-directory listing, PP-07B-ALL_TESTS_PASS_ALWAYS to removal of recency dependence, and SEAG-08-OPTIMIZE_FOR_READER to the named shared cases and explicit cache-presence assertions. No fitting reliability-and-operations result.

Agent decision (2026-11-23, yolo): isolate only the shared audio cases with a fixture-local TMPDIR and run the same worker/player stand-ins for both named cases. Why: it limits the fix to test ownership and retains leak detection. Alternatives: change production cache placement (rejected: production cleanup is correct and outside scope); infer cleanup from a global timestamp scan (rejected: other sessions still contaminate the assertion).

AC2 remains locally unset; proposed closure is conditional on final-head ci-ok evidence in the pull request.
