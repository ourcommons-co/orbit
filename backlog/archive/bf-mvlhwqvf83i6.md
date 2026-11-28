---
id: BF-MVLHWQVF83I6
title: CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-program-runtime-0-1, unit: 8 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled delayed-startup regression reproduces the CLI-version fixture's missing version-calls failure before the fix and passes afterwards. The fixture still proves one selected --version invocation, successful publication and omission for failed, blank or timed-out reads for both providers, including timeout-child cleanup. A slow fake CLI startup does not cause an unrelated ENOENT assertion. Keep the production two-second deadline."
    check:
      command: "node --test --test-name-pattern='CLI version probe' tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 8, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 816, cost_usd: 5.84, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The CLI-version fixture can fail before its intended assertion when the fake Node CLI has not written
`version-calls` before the launcher's bounded version read finishes. The launcher correctly continues with
an unknown version, but the test unconditionally opens the missing file at tests/run.test.mjs:425.

Observed in unit 8 of run 2026-10-23-1-program-runtime-0-1, while running the affected files and scanner with
`env -u ORBIT_MAIN node --test <affected files> tests/scan.test.mjs`: 1354/1355 checks passed. The failing
wrapper was tests/chain-isolation.test.mjs:24, whose child reported only
`launcher: claude CLI version probe blank is recorded once or omitted on a dry launch`, with ENOENT opening
the fixture's `chain-cli-version-.../version-calls` at tests/run.test.mjs:425. Its duration was 3428 ms.
The same named case passed in isolation in 1738 ms:
`env -u ORBIT_MAIN node --test --test-name-pattern='claude CLI version probe blank' tests/run.test.mjs`.
An earlier affected run passed the isolation wrapper and this case. No fixture assertion was relaxed.

Root-cause hypothesis: startup contention lets the two-second probe timeout (chain/launch-agent.sh:178)
expire before the fake CLI's first append (tests/run.test.mjs:396). The Node fake records argv only after its
interpreter starts; missing output is valid runtime behaviour, but the fixture assumes its instrumentation
has run. Confirm or refute with controlled startup delay and call/exit evidence, rather than more loaded
whole-suite retries. If refuted, investigate before choosing a fix. Preserve the real deadline and argv,
publication, omission and descendant-cleanup assertions; do not make the product wait longer for the test.

Scope: tests/run.test.mjs's provider/mode fixture, plus a test-only helper if needed. Investigate both providers
and the nearby failed/blank/timeout modes for the same assumption. Record sibling findings separately; they
do not widen this task. The production launch behaviour remains covered by its existing real-entry tests.

Tests that prove it: add a deterministic named `CLI version probe` regression next to the existing cases,
watch it fail before the fixture fix, then run that family and tests/chain-isolation.test.mjs. Use temporary
projects/HOME and controlled process startup, retain failure/timeout paths, and run the full suite once at
the end through the unit's CI gate. Record confirmed cause and evidence before closure.

## Cause (confirmed, 2026-10-27)

The hypothesis holds. With the fixture factored into `cliVersionLaunch` and a `startup` knob that holds the old
Node fake 3 s before its first statement (where its interpreter start also lands), both providers' new regression
`launcher: <provider> CLI version probe outlasted by a slow CLI start records its one call and omits the version`
failed at commit 02aa32d4 with `ENOENT ... chain-cli-version-*/version-calls` at the fixture's `calls()` read,
after the launch had exited 0 and logged `agent-launched` without `cli_version`: the probe timed out and
SIGKILLed the fake before it recorded anything, and the launcher carried on as it should. The other 12 cases passed.

Fix: the fake is now POSIX sh, not node. Its first command appends the call (each argument ending in `\037`, so
boundaries survive), the `startup` hold comes after that, and it answers by `cat` of a prepared output file, so no
interpreter start stands between the probe's spawn and the record or the answer. `timeout-child` starts
`sleep 60 &` (inheriting the probe's stdout pipe, as a wrapper's CLI would) and the hang is a bounded
`exec sleep 60` with TERM ignored. A missing child pid now fails as a named assertion rather than ENOENT. The
production deadline (chain/launch-agent.sh:178) is unchanged. Mutations of the probe (argv `--version --json`,
a second `--version` call, no process-group kill) each fail the family.

Agent decision (2026-10-27, yolo): replace the Node fake with a POSIX sh fake that records first. Why: the record and the answer no longer wait on an interpreter start, which also keeps `version`/`held` publication and `timeout-child`'s child pid off Node's start time. Alternatives: an sh shim that records then execs the Node fake (rejected: `version`/`held` publication and `timeout-child`'s pid would still need Node to start within 2 s); skipping the calls assertion when the file is missing (rejected: it would stop proving the one `--version` call on exactly the slow path).
