---
id: T-MW3GIKFB57IW
title: Keep the CLI-version timeout fixtures' call record when the stand-in starts late
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled regression reproduces missing CLI-version evidence under delayed process startup or nested-runner contention, fails before the fix, and passes after it for the BATCH and Codex capability fixture boundaries. Preserve proof that a timely selected --version result is published exactly and that a failed, blank or timed-out probe stays unknown; preserve timeout-child cleanup. Do not increase production probe deadlines, retry until green, or drop the version/call assertions."
    check: { command: "grep -qF 'CLI version probe timeout-child keeps its call record when the stand-in starts late' tests/run.test.mjs && node --test --test-name-pattern='CLI version probe' tests/run.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC2
    done: true
    covers: regression-test
    text: "The existing CLI-version and documented-capability cases pass with the repaired fixture boundary, including ordinary and nested invocation; the task records the observed root cause and the before/after regression results."
    check: { command: "node --test --test-name-pattern='CLI version probe|documented capability command' tests/run.test.mjs tests/durable-plan-provider-docs.test.mjs", expected_exit: 0, timeout_s: 120 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok supplies the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: tests/run.test.mjs }
    - { kind: path, ref: lib/harness-version.mjs }
    - { kind: path, ref: chain/launch-agent.sh }
  outputs:
    - { kind: path, ref: tests/run.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/run.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cc9-3855-7cd2-a60c-3f354a5eeeea, usage: { input: 48023, cache_read: 675968, output: 2192 }, context_pct: 12.4 }
---

## Review note (2026-11-27, checked at the head after #1580)

Mostly done by later work, with one cause left. #1566 (T-MWY2FDUHFAZW, merged 2026-11-27) raised the production
probe bound from 2 s to `VERSION_TIMEOUT_MS`, 15 s (chain/launch-agent.sh), raised Codex's discovery bound the
same way, and added slow-start regressions (tests/run.test.mjs, about line 475; tests/durable-plan-codex-capability.test.mjs).
That overtakes the sentence below that says not to raise production probe deadlines: they have been raised, on
the operator's task.

**What remains.** The timeout fixtures still cut the bound to 2 s through a preload (tests/run.test.mjs, about
lines 433-441). A stand-in that the host schedules late can be killed before it writes its call record or its
child's pid, and the test then fails on the missing file. The title, the points and AC1 now say that.

AC1's check named a test file nothing needs (`cliVersionLaunch` is local to tests/run.test.mjs), which Node skips
silently. It now greps for one named case in tests/run.test.mjs, in which the stand-in waits 3 s before writing
its record under the 2 s fixture bound; the fix measures the fixture's bound from the recorded start. It fails
today. AC2 passes early by design: it guards the existing probe and capability cases. The line references below
are stale (the cases are at about lines 463-479, the fixture at 400-460). Points: 2.

The version fixtures still assume that a stand-in CLI starts within a real production probe deadline. Under a
four-file-concurrency affected run on macOS, `tests/chain-isolation.test.mjs` failed because its nested run reported:

- `tests/run.test.mjs:449`: Claude `version` and `held`, and Codex `version` and `held`, published no `cli_version`
  although the fixture expected its literal version. Cases took about 4.5–6.0 seconds including their launcher work.
- `tests/run.test.mjs:437`: Codex `timeout-child` opened missing `version-calls` (ENOENT).
- Separately, `tests/durable-plan-provider-docs.test.mjs:27` read an undefined capability version instead of
  `codex-cli 0.166.0` (case duration 1.79 seconds).

Observed on 2026-11-05 during T-MW1QPL50NFJN. Implementation checkpoint: `259256ba`. The local command was
`node --test --test-concurrency=4` over the 74 paths returned by `orbit test affected`; it ran 2,737 checks,
with 2,732 passing, four failing and one skipped. Two failures were unrelated HOME startup cases already covered
by T-MW2AL9NSKO6T; do not include them here. The log was `/tmp/router-affected-tests.txt` during that session;
the named assertions above preserve the relevant evidence without depending on that temporary file.

The same 14 CLI-version cases passed when `run.test.mjs` ran directly later in that affected run, then passed
again with `node --test --test-name-pattern='CLI version probe' tests/run.test.mjs` (35.6 seconds total).
The capability docs file also passed alone (three tests, 0.74 seconds). These reruns locate timing sensitivity;
they do not prove a cause or a repair.

Related: BF-MVLHWQVF83I6 is DONE. It replaced a Node stand-in with a POSIX shell stand-in that records before
answering. This recurrence still loses version results and a call file after that fix; do not repeat the old
change or declare the problem repaired because the shell script is present. T-MVG44YQFNNVZ concerns clipboard
startup and is adjacent evidence, not a dependency. No current prerequisite blocks this task.

Root-cause hypothesis to test: scheduling or process-start latency can consume the probe's real deadline even
before the shell stand-in records its invocation. Instrument the child boundary and establish which stage
consumes the budget. If the process starts promptly and evidence disappears later, refute that hypothesis and
trace publication/teardown before choosing a fix. The Router telemetry append occurs after the BATCH version
probe; it does not explain why that probe's version was already absent.

## Tests that prove it

Add `tests/provider-version-fixtures.test.mjs` with a deterministic process-boundary regression for the confirmed
cause, using a scratch repository and temporary HOME, `withoutOrbitEnv`, and the existing launcher/capability
entry points. Exercise timely success, failed/blank/timeout reads and wrapper-child cleanup. Assert published
version or explicit unknown and retained argv evidence, not a private implementation field or a stub call count.
Keep a failure test for the actual malformed/missing evidence boundary. Record the regression's failure on the
parent before making the repair; natural load alone is not a deterministic regression.

AC2 legitimately passes before implementation when run alone, as recorded above. It protects the existing
contract; AC1 is the new regression that must fail before the fix. The new AC1 test file does not exist yet.

## Investigation (2026-11-30)

Hypothesis: the fixture preload at tests/run.test.mjs shortens spawnSync to 2000 ms before the shell records argv or its child PID. A deterministic 3 s delay before that record should produce ENOENT, confirming startup consumes the fixture budget; preserved records before the repair would refute it. Production bounds remain unchanged.

Agent decision (2026-11-30, yolo): keep the regression beside cliVersionLaunch in tests/run.test.mjs, following the updated review and output spec. Why: the helper is local and the review explicitly supersedes the separate-file check. Alternatives: extract a new provider-version-fixtures test file (rejected: adds scope and duplicates fixture setup); raise production deadlines (rejected: does not repair the fixture timer boundary).

Before repair: `node --test --test-name-pattern='CLI version probe timeout-child keeps' tests/run.test.mjs` against parent runtime/fixture (only regression added) failed both Claude and Codex with ENOENT opening version-calls (2 failed, 0 passed). The injected 3 s sleep precedes the argv write; the preload kills at 2 s. This confirms the hypothesis and localizes the loss to the fixture boundary, before publication or teardown.

Repair: let each timeout stand-in start its own 2 s kill timer only after argv and child PID publication. The preload maps that SIGKILL to ETIMEDOUT so the real launcher still takes its timeout reporting and process-group cleanup path. Keep the shared production spawnSync limit unchanged as the outer safety bound; allow 30 s for the enclosing launcher, which includes work beyond that probe.

Agent decision (2026-11-30, yolo): let the shell stand-in own the fixture deadline and translate its SIGKILL to ETIMEDOUT in the existing preload. Why: recording and child-PID publication precede the timer without a new polling process or production API. Alternatives: poll readiness from a worker thread (rejected: adds cross-thread lifecycle and shared-state machinery); retain a fixed spawnSync timeout with more slack (rejected: startup still consumes the fixture budget).

Sibling search: reviewed the Codex capability fixture, documented-capability command, shared version bound and other --version timeout fixtures. Capability uses the shared 15 s limit and already has a real 7 s slow-start regression plus explicit timeout fallback coverage; no sibling retains this 2 s preload. No new found work. The earlier separate-file proposal is superseded by the November 27 review: the new regression remains next to the local launcher fixture, with existing failed/blank, malformed log, retained argv and child-cleanup assertions intact.

## Validation

Parent: 825393d427b264eef5012590e13da2d66d2521ac. Before repair the new named regression failed for both providers on missing argv evidence. After repair AC1 passed all 16 CLI-version cases (96.98 s), including both delayed-start regressions, exact version publication, failed/blank/timeout unknown and wrapper-child cleanup. AC2 passed all 17 selected CLI-version and documented-capability cases (96.33 s). These checks ran concurrently with affected and nested runners, rather than relying on an isolated retry.

Closure is proposed conditional on final-head ci-ok and merge. AC3 stays locally unset; CI supplies suite evidence in the PR body. No production code or probe deadline changed. The regression encodes the durable invariant: a fixture's shortened timeout must follow its startup evidence.

Continuation validation (2026-12-01): retained the previous attempt's repair and rebased it cleanly onto origin/main 4e49d80a99d29753925c20507e8ae0c2a9dda77a. The worktree lock matches this continuation's session. AC1 passed 16 tests (69.51 s), AC2 passed 17 tests (71.74 s), affected tests passed 220 tests, and nested chain-isolation plus capability tests passed 11 tests. No retries or production changes. Local closure remains conditional on CI and merge; AC3 is unset.
