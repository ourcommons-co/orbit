---
id: T-MVTFHYOKJ3L5
title: Timed-out check fixtures must not assert activity from a descendant the budget killed before it started
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named case, 'a timed-out check tolerates delayed descendant startup', holds the child 500 ms between publishing its pid and its activity in REFRESH's budget case (tests/refresh-check-timeout.test.mjs) and in an audit timeout case (tests/acceptance-timeout.test.mjs). It fails on the parent fixture (the 1 s budget kills the child first: `child started`) and passes after the fix, which keeps stopped()'s activity, stopped-writing, liveness and did-not-finish assertions."
    check:
      command: "grep -q 'a timed-out check tolerates delayed descendant startup' tests/refresh-check-timeout.test.mjs && grep -q 'a timed-out check tolerates delayed descendant startup' tests/acceptance-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs tests/acceptance-timeout.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A named case, 'a timed-out check reports a descendant not ready before the budget', proves a descendant that never publishes its activity yields a distinct setup diagnostic naming the missing marker, rather than the generic `child started`, with the owned processes reaped."
    check:
      command: "grep -rq 'a timed-out check reports a descendant not ready before the budget' tests && node --test tests/refresh-check-timeout.test.mjs tests/acceptance-timeout.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a189fc-e735-71c3-a090-ef380c4631fb, usage: { input: 71602, cache_read: 1501696, output: 13352 } }
---

Found while doing BF-MVT54VPBTEHR. That task made the REFRESH interrupt cases wait for each descendant's ready
marker before they signal. The timeout cases still race the same gap from the other side: REFRESH's (or the audit's)
own budget clock starts when it spawns the check, and `stopped()` then requires every descendant's `.activity` file.
A descendant whose startup outlasts the budget (a second Node startup under load) is SIGKILLed with its pid published
and no activity, and the test fails `child started` / `the owned child started`. That failure is about fixture
timing, not the kill it means to prove.

Evidence (2026-10-29, macOS, Node 26, load average 72-101): `REFRESH exceeding its budget kills owned descendants and
cannot pass an expected signal-style exit` failed once in a local run of tests/refresh-check-timeout.test.mjs with
tests/review-inventory.test.mjs (message not captured), then passed in 2 full reruns and 8 parallel copies. A
throwaway copy with `p.worker(4000, { descendants: true, exit: 137, pause: 1500 })` and `timeout_s: 1` failed every
time with `AssertionError: child started`. The `pause` option is the fixture's own (BF-MVT54VPBTEHR). The same case
also asserts `elapsed < 3000` on a real `Date.now()` difference that includes REFRESH's work after the kill, which R4
(docs/research/test-reliability.md) says no test should do; check whether that was the captured-less failure.

Sites:
- tests/refresh-check-timeout.test.mjs, `REFRESH exceeding its budget kills owned descendants ...` (timeout_s 1,
  worker and grandchild).
- tests/acceptance-timeout.test.mjs: the default 0.5 s budget case (`p.stopped('default')`), the explicit 1 s case
  (`p.stopped('slow')`) and the lint case (`p.stopped('lint-slow')`); one-level workers, same `stopped()` contract.

Options the implementer weighs (do not weaken `stopped()` or change production timeout behaviour): a budget large
enough to cover startup with the worker's delay raised to match; descendants that start without a Node startup
(shell builtins writing the markers); or a fixture that holds the check's descendants' work until all are ready, so
the budget measures the kill rather than startup. Record the choice as an agent decision.

Related: BF-MVT54VPBTEHR (the interrupt-path fix, landed with this task's mint), T-MVSVUVCCYK0F (teardown waits in
the same files), BF-MVRU3BTRVF7N (raw `ps` probes in the same files). No ordering dependency; coordinate edits.

## Tests that prove it

- The named delayed-startup case in each file, recorded failing on the parent fixture and passing after the fix.
- The named not-ready case: a descendant that never publishes activity (`pause: Infinity` in refresh-check-timeout's
  fixture) yields the distinct diagnostic and leaves no live owned process.

## Reproduction and root-cause hypothesis (2026-10-30)

Parent: `35e6595c`. Before changing timeout budgets or readiness checks, added the named regression to both files
and ran `node --test --test-name-pattern 'a timed-out check tolerates delayed descendant startup' tests/refresh-check-timeout.test.mjs tests/acceptance-timeout.test.mjs`.
A 500 ms pid-to-activity pause alone passed on this host (2/2), so it does not reproduce the reported loaded-host
startup. Adding a 750 ms simulated runtime startup before pid publication, retaining the exact 500 ms gap after it,
failed both cases (exit 1): `child started` at refresh-check-timeout.test.mjs:199 and `the owned child started` at
acceptance-timeout.test.mjs:116. These were the parent fixtures plus regression inputs, without the fix.

Hypothesis: the real one-second deadline includes runtime startup plus the pid-to-activity gap, so production
correctly kills the descendant before the fixture's required activity exists. The budget starts immediately after
spawn in ops/backlog_refresh.mjs:174, ops/acceptance_evidence.mjs:319 and ops/backlog_cli.mjs:442; the generated workers
publish pid before activity. A larger fixture budget and correspondingly longer worker lifetime should preserve
all stopped() assertions while allowing the same delayed-startup input to reach activity. Continued failure with
activity already present would refute this explanation and require investigation of containment instead.

The historical failure without a captured message cannot be attributed to the elapsed-time ceiling. That ceiling
also includes REFRESH post-kill work and is independently invalid under R4; remove it in favor of timeout evidence
and the existing stopped/did-not-finish assertions.

## Agent decisions

Agent decision (2026-10-30, yolo): Give timeout fixtures a five-second startup budget and sixty-second worker lifetime, with a separate missing-readiness diagnostic before stopped(). Why: the measured 1.25 s delayed startup needs headroom while a real production timer must still kill live Node descendants; stopped() remains unchanged. Alternatives: shell-only workers (rejected: loses the reported Node startup regression and adds shell-specific process identity handling); gating or replacing production timers until readiness (rejected: changes the deadline being exercised and adds invasive harness interception).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then each domain; all used the supplied session id and --hybrid --rerank):
- project: "what broke when timeout fixtures required descendant activity before runtime startup completed"
- testing-and-verification: "Prefer explicit fixture readiness diagnostics and generous timeout budgets when testing descendant termination under slow runtime startup"
- code-design-and-refactoring: "Prefer small fixture-only changes over production timeout changes when a process test confuses startup failure with termination failure"
- reliability-and-operations: "Prefer bounded startup diagnostics and owned-process cleanup when a descendant never becomes ready before a deadline"
- PH64AFA8C337A713235E50-S1-DRY_TIMEOUT_FIXTURE_OPTIMIZATION_FAILURE: applied: timeout workers deliberately outlast the budget and retain all cleanup assertions.
- PH0D8E4EEB1879EE0C8DB2-S1-RESIDENT_DEATH_FIXTURE_TIMEOUT_RACE: not applicable: these cases exercise a single real timeout path, not competing death/restart outcomes; its stated exclusion is tests with a single failure path and no competing timer.
- AAPM-S009-TIMEOUT_CANCELLATION_CLEANUP: applied: startup headroom above the reproduced delay, explicit readiness failure, and owned-process teardown plus no-live-process assertions for the never-ready case.
- none found (code-design-and-refactoring): results concern class inheritance and dependency injection, not these test-local worker scripts.

## Confirmed cause and validation

The hypothesis held: the unchanged delayed-start input passes with the five-second fixture budget and sixty-second
worker lifetime. `node --test --test-name-pattern 'a timed-out check' tests/refresh-check-timeout.test.mjs tests/acceptance-timeout.test.mjs`
passed all four new cases. Both Infinity cases report the missing `.ready` filename, prove activity was never
published, and observe each owned process ended before teardown; neither accepts natural completion. Existing
endPids teardown remains registered for assertion failures. Both stopped() implementations are byte-for-byte
unchanged from the parent, retaining activity, stopped-writing, liveness and did-not-finish checks.

AC1's full command passed 94 tests. R4/static-safety validation passed 21 tests. No production file changed.
A host that cannot start a descendant within five seconds now fails with the explicit fixture-readiness diagnostic,
not a misleading containment assertion. The real production timer remains responsible for killing the processes.
The historical message-less failure is still unclassified; no evidence supports attributing it to either assertion.

## Found work

BF-MVU6H0Y1UPEM — Replace acceptance fixture elapsed-time ceilings with observable outcomes (2 points, no dependencies).
Sibling search found recorded-duration ceilings in acceptance-timeout.test.mjs and acceptance-evidence.test.mjs;
the task covers their conversion and the static guard's missed recorded-duration shape. Backlog lint and its
preimplementation checks pass, with no already-passing criterion warnings. Related teardown and ps-probe work is
already present on this branch's parent and was preserved.

Lesson: none. The violated fixture invariant is captured by the new regressions and diagnostic.
