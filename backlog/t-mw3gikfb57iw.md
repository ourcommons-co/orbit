---
id: T-MW3GIKFB57IW
title: Keep the CLI-version timeout fixtures' call record when the stand-in starts late
type: BF
kind: bugfix
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A controlled regression reproduces missing CLI-version evidence under delayed process startup or nested-runner contention, fails before the fix, and passes after it for the BATCH and Codex capability fixture boundaries. Preserve proof that a timely selected --version result is published exactly and that a failed, blank or timed-out probe stays unknown; preserve timeout-child cleanup. Do not increase production probe deadlines, retry until green, or drop the version/call assertions."
    check: { command: "grep -qF 'CLI version probe timeout-child keeps its call record when the stand-in starts late' tests/run.test.mjs && node --test --test-name-pattern='CLI version probe' tests/run.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC2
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
