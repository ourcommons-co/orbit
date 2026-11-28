---
id: T-MVP7ZHS4YRQQ
title: Preserve the project-map refresh timeout ledger on macOS
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The real Codex project-map refresh timeout case exits with its controlled failure, writes an incomplete refresh-log.jsonl record identifying timeout with unknown cost and one provider turn, preserves the published map, and stops its owned provider descendants on macOS and Linux. The named regression reproduces the missing-ledger failure on the parent before the fix."
    check:
      command: "node --test --test-name-pattern='Codex project refresh: timeout stops within its budget' tests/design-map-project.test.mjs"
      expected_exit: 0
      timeout_s: 30
  - id: AC2
    done: true
    text: "Malformed output, timeout-after-reply, quota refusal and successful provider cleanup retain their existing real-command behavior after the timeout fix."
    check:
      command: "node --test --test-name-pattern='Codex project refresh:' tests/design-map-project.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    covers: suite-green
    text: "The final PR head passes required ci-ok on Ubuntu and macOS; record the run ID, head SHA and result in the PR body while leaving the local suite-green mark unset."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17a27-2a3f-7701-b725-2dd5e5d0b4cf, usage: { input: 91695, cache_read: 3498368, output: 13337 } }
---

Found during T-MVP5ADEIURL5 in PR #774. Run 40319527180 at head
8a2c9e620d9c6495abebc8c77daff2eebbc9a94b passed all three Ubuntu shards but failed the macOS suite on
`Codex project refresh: timeout stops within its budget and preserves publication`.
The assertion at tests/design-map-project.test.mjs:427 reads a missing map/refresh-log.jsonl through
ledger() at line 343, raising ENOENT. The same focused command reproduced locally on macOS.
A second focused run passed without a runtime change, so this is intermittent. Existing focused checks
may pass before implementation; that does not discharge the requirement for a deterministic parent-red
regression at the actual failure boundary. The surrounding Codex cases may also already pass legitimately:
they protect neighboring behavior, while AC1 pins the reported failure.
The newly added built-in backlog REFRESH timeout cases passed; project-map refresh is a separate runner.

CI evidence: Actions run 40319527180, macOS job 121560677263 (linked from PR #774).
Related implementation: T-MVOJH3U2TSXU (already landed; not a dependency).

Before fixing, capture the real command's stdout/stderr and localize the missing finish record to the
provider timeout/cleanup path or the test fixture. State one root-cause hypothesis with confirming or
refuting evidence, and consult the routed design map after that hypothesis. Do not weaken the ledger,
publication-preservation or descendant-cleanup assertions to make the suite pass.

Tests that prove it: retain the named regression beside codexRefresh() in tests/design-map-project.test.mjs,
using the real command and controlled provider subprocesses in scratch repositories, temporary HOME and
withoutOrbitEnv. Reproduce on the parent first. Assert the controlled exit diagnostic, timeout ledger,
unchanged published files and stopped descendants. Add the smallest deterministic case at the failing
boundary if needed, cover neighboring malformed/timeout-reply/success paths, register any added runtime/test
coverage, and run affected files locally. Final-head CI supplies suite evidence.

## Investigation

Parent: `8f3264dcc2931e7c5f42bc6ebf19a436273943de` (macOS, Node 26.3.0).
The original focused check passed during this investigation; stdout was an incomplete timeout result and stderr
reported `ERROR provider timeout`. A direct repeated `execute()` probe with real subprocesses then
failed with `Error: kill EPERM` at `ops/design_map_distill.mjs:232`, called by the `close` handler at
line 238. This refutes the initial suspicion of a stdout/stderr stream error.

Root-cause hypothesis (before runtime changes): the timeout kills the provider process group, then
`close` redundantly signals it. macOS can return EPERM during that teardown race. The throw escapes
the asynchronous callback rather than rejecting the provider promise, so `refreshProject()` never
reaches `finish()` and its ledger append. Confirm by making only the second group signal fail after
the first real SIGKILL; refute if the real command still writes its timeout ledger.

Confirmed on unchanged parent runtime with:
`node --test --test-name-pattern='Codex project refresh: timeout stops within its budget.*cleanup races' tests/design-map-project.test.mjs`.
The retained real-command regression exits 1 with `missing refresh ledger`, captured stdout `""`,
and stderr `Error: kill EPERM` through `kill()` and the `ChildProcess` close callback. Its preload
controls only the redundant signal syscall; scratch repository, temporary HOME, quota executable,
provider, descendant and first SIGKILL are real. This pins the failure independently of OS scheduling.

## Resolution

`execute()` now remembers a successful SIGKILL and skips subsequent termination requests for that
child. Normal completion still terminates leftover provider descendants. Timeout and output overflow
still terminate the group immediately, but close no longer re-signals that dead group before resolving
the turn. No signal errors are broadly ignored. The retained native and deterministic real-command
cases both pass after the fix; the tests also assert the incomplete result on stdout, controlled stderr,
lock release, unknown cost, one turn, unchanged publication and stopped descendants.
The distill runtime's project-command coverage is registered in the review inventory.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted after parent-red evidence and the hypothesis, before the runtime fix, with session
`1d23f7af-864f-4a36-81d5-264aee8fd96f` and hybrid/rerank retrieval.
Queries (project first):
- Project: "What broke when provider timeout cleanup signaled a process group twice in design_map_distill?"
- testing-and-verification: "Prefer deterministic fault injection at the real subprocess cleanup boundary over timing retries when reproducing a timeout race"
- code-design-and-refactoring: "Prefer idempotent owned-resource cleanup over repeated side effects when timeout and close share termination logic"
- reliability-and-operations: "Prefer idempotent process-group termination that preserves the timeout diagnostic and ledger when cleanup runs after timeout"
- PH5F403B1973082B92FE30-S1-SIMILAR_DESIGN_MAP_CLEANUP_FAILURE: not applicable: captured EPERM at group termination is neither a pending-search rejection nor a stream double-release.
- DDIA-09C-DST_TESTS_REAL_CODE: applied: the real-command regression replays the ordering of successful timeout SIGKILL followed by denied redundant cleanup.
- POSD-09-ELIMINATE_DUPLICATION_CAREFULLY: not applicable: termination already has one small shared helper; another extraction is unnecessary.
- AAPM-S009-TIMEOUT_CANCELLATION_CLEANUP: applied: assertions retain publication and descendant cleanup and now verify refresh-lock release.

## Agent decisions

Agent decision (2026-10-27, yolo): Make successful provider termination idempotent and inject only the redundant syscall failure in the real-command regression. Why: the captured EPERM occurs after an effective SIGKILL, and the neighboring backlog runner already uses this pattern. Alternatives: ignore every EPERM (rejected: would hide a real initial permission failure); increase timeout or retry the test (rejected: does not prevent the teardown race or prove the parent failure).

## Found work

None. Sibling search covered shared `execute()` callers in distill, refresh, merge and repair, plus
backlog refresh, token providers, resident providers and Einstein cleanup. Shared callers receive the
fix; the separate runners either guard repeated termination or contain their signal errors.

Lesson: none. The violated invariant is captured by the regression.
