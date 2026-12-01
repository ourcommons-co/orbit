---
id: BF-MX4E9H1DSRUS
title: Make the initial-fetch drain regression finish its held workers
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Initial-fetch contention followed by held workers and delayed report-back completes each scripted worker once and preserves the projected plan, without timing out while waiting for b or the enclosing drain. A deterministic regression fails before the fix; permanent fetch failures and workers that never land still produce explicit bounded failures.
    check:
      command: "rg -q 'initial fetch contention preserves held-worker progress under delayed report back' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs tests/drain-report-back.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: path, ref: tests/fixtures/drain/orbit-stub.mjs }
    - { kind: path, ref: tests/fixtures/drain/agent-stub.mjs }
  outputs:
    - { kind: path, ref: tests/plan-select.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/plan-select.test.mjs, tests/helpers/drain-fixture.mjs, tests/fixtures/drain/orbit-stub.mjs, tests/fixtures/drain/agent-stub.mjs, tests/drain-report-back.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23197-ead0-7e92-b788-218d69d0e1a2, usage: { input: 86422, cache_read: 2556288, output: 14075 }, context_pct: 22.3 }
---

Make the initial-fetch contention regression reliably complete its held workers. Found during BF-MWY97XUVF8WX local verification at 0497c6e787ff3a7ecdf23b5c9ae5735e2778fce8, after T-MX3G13G7N8IM (262c794) added the fixture retry. This is subsequent progress/report-back failure, not the already-fixed immediate initial-fetch refusal.

Evidence: `initial fetch contention preserves the drain landing verdict`, tests/plan-select.test.mjs:367, failed in the 37-file affected run after 91.7 s: line 380 saw null exit status after the enclosing fixture timeout. Logs show a and b landed but no c report. The unchanged file failed again under `node --test --test-concurrency=1 tests/plan-select.test.mjs tests/router-child-request.test.mjs`, after 68.9 s, with `timed out waiting for b to have landed` at plan-select.test.mjs:377 and drain-fixture.mjs:175. Its adjacent report-order, permanent-refusal and other selector tests passed. Root cause is not yet established; inspect fixture worker progress and capture diagnostics before choosing a fix.

Related completed work: T-MX3G13G7N8IM retries initial ref contention before consuming a scripted step; T-MWCSNT3KKD0H controls which held worker reports last. Preserve both contracts. No open duplicate was found. Keep production scheduling behavior out of this fixture-only task unless evidence requires a separately scoped runtime defect.

Reproduce first using the existing TASKS, release-a/release-c markers, initial-fetch injection and reported() helper. Add the named regression `initial fetch contention preserves held-worker progress under delayed report back`, controlling events rather than coordinating with sleeps. Confirm each worker runs and lands once and the projected baseline remains c. Retain permanent-fetch and never-landed failure coverage. Do not conceal the issue by raising the shared timeout or weakening landing assertions. AC1 intentionally fails until the new deterministic regression exists.

## Investigation

Root-cause hypothesis (before fix): failInitialFetch installs a Node/spawnSync trampoline for every Git command, although only dispatch's initial main-checkout fetch needs interception (tests/helpers/drain-fixture.mjs:103-124). The drain repeatedly reads Git while held workers await report-back, multiplying process startup work and exhausting its existing bounded waits under contention. Confirm with an invocation trace showing unrelated Git commands passing through the injector during event-controlled delayed report-back; refute if only initial fetches reach it. The unchanged original regression passed alone in 26.3 s and in the two-file run in 26.0 s, versus adjacent held-worker cases at 6.8 and 9.1 s, so elapsed time alone is not a deterministic reproduction.

Regression scaffolding before the fix: trace injector invocations and add reportHold to the agent stub, with awaiting-report acknowledgement. The new named regression uses TASKS, initial-fetch injection, release-a/release-c, reported(), and tick acknowledgements; it requires all workers to land once and the injector to leave unrelated Git work alone. No shared timeout is raised.

Before-fix reproduction: `node --test --test-name-pattern='initial fetch contention preserves held-worker progress under delayed report back' tests/plan-select.test.mjs` exited 1. The delayed-report scenario completed its worker assertions but the invocation trace exposed 265 unrelated Git commands through the Node injector (expected none). This deterministically confirms the amplification mechanism rather than relying on host load to recreate the historical 30/90-second timeouts. The earlier unchanged two-file baseline passed 52 tests in 60.7 s; the historical timeout itself has not recurred in this session.

Agent decision (2026-12-01, yolo): keep the initial-fetch injection behind a shell predicate that execs real Git directly for unrelated calls, and retain an invocation-scope regression with an acknowledged report-back hold. Why: it removes the observed process amplification without changing production scheduling or timeout budgets. Alternatives: raise shared wait ceilings (rejected: conceals fixture overhead and violates scope); change production drain scheduling (rejected: no runtime defect established).

Confirmed cause and fix: the injected Git wrapper was scoped by a JavaScript if inside a process launched for every Git invocation. An outer shell predicate now execs real Git directly for unrelated commands, so only the four expected initial-fetch attempts start the injector. Transient contention still retries before consuming a scripted worker step; permanent failures keep their original refusal. The acknowledged b reportHold allows two more drain ticks before reporting; a/b/c each run and land once and the final projected baseline is c. Targeted regression and both negative cases pass (3/3); the delayed scenario took 8.4 s after the fix, versus the original scenario's 26 s before it, without using a timing assertion.

Sibling search: failInitialFetch's other caller is the pre-launch refusal/report preservation test in tests/drain-report-back.test.mjs, covered by this shared-helper fix. tests/helpers/worktree-refresh-fixture.mjs also wraps all Git commands in Node (wrapper at lines 120-121); it is a possible sibling, with no demonstrated failing case. It is outside this initiative, so it is recorded as found work without minting, per the drain note. No additional initiative-required defect established. Durable lesson is retained as the invocation-scope assertion and the report-back handshake, rather than a new procedure or production change.

## Validation and proposed closure

AC1 exact check passed: 52 tests, 0 failures. Final `orbit test affected` selected the same 20 files after the local criterion mark and proposed closure; `node --test <selected files>` passed 421 tests, 0 failures (209 s). ShellCheck at warning severity passed the generated shell wrapper, and `git diff --check` passed. AC1 is marked done. AC2 remains locally unset: no local full-suite run, per AGENTS.md; acceptance of this proposed DONE status is conditional on the final PR head's required ci-ok and merge, with evidence recorded in the PR body.
