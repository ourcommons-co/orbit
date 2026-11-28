---
id: T-MW3WXBALBVMJ
title: Isolate run-checks timeout regressions from host process-census timeouts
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
spec:
  inputs:
    - { kind: path, ref: tests/backlog-lint.test.mjs }
    - { kind: path, ref: ops/acceptance_evidence.mjs }
  outputs:
    - { kind: path, ref: tests/backlog-lint.test.mjs, ac: [AC1] }
  effects:
    writes:
      - tests/backlog-lint.test.mjs
      - backlog/t-mw3wxbalbvmj.md
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The run-checks EPERM race regression tests use controlled process-boundary evidence to distinguish gone, replaced and still-owned processes without depending on the host ps command finishing within one second. A named 'EPERM race remains discriminating with delayed process census' case fails before the fix and passes after it; genuine census errors must still fail closed, and an integration case retains real process ownership and teardown checks."
    check:
      command: "grep -q 'EPERM race remains discriminating with delayed process census' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a206b7-6247-7b53-a54e-e7a850da17a7, usage: { input: 65040, cache_read: 1357824, output: 8688 }, context_pct: 17.1 }
---

Found while validating EN-MW3FCD1KVUZ4 on 2026-11-06 (local date), parent 7918a34c.
A 15-file affected-test run passed 437/438 tests. The outer case in
`tests/ops-test-affected.test.mjs:894`, 'R16: a backlog change selects the backlog lint test,
which fails a wrapped decision line and passes it joined', failed because its nested
`tests/backlog-lint.test.mjs:245` case, 'run-checks treats EPERM on a timed-out check as gone',
exited 1 instead of 0. The isolated outer case then passed (68 seconds):
`node --test --test-name-pattern='R16: a backlog change selects' tests/ops-test-affected.test.mjs`.

Observed failure: `Error: cannot inspect check processes: spawnSync /bin/ps ETIMEDOUT`,
at `checkProcesses` (`ops/acceptance_evidence.mjs:227`), through `terminateCheckTree`
and the timeout callback in `ops/backlog_cli.mjs`. `checkProcesses` uses a 1000 ms timeout.
The nested test injects a SIGSTOP/EPERM race but relies on real process inspection to
prove that the killed process is gone. It did not reach its intended EPERM assertion.
No runtime code in these files was changed by the discovering task.

Hypothesis to test: host subprocess latency can exhaust the census timeout before the
fixture establishes the identity/liveness evidence its EPERM assertion requires.
Confirm with controlled process-boundary delay/failure, not a repeated whole-suite run.
Do not increase the production timeout merely to make the test green or interpret
unavailable process evidence as proof that a PID is gone. Scope is the fixture's
independent discrimination of the signal race, preserving production fail-closed semantics.

Tests that prove it: add the named case beside the three EPERM/EIO cases in
`tests/backlog-lint.test.mjs`, using temporary HOME and a scratch repository. Stub only
the process boundary, not the module under test. Assert timeout reporting and continued
NEXT execution for verified gone/replaced identities, refusal for a still-owned live
identity, and explicit refusal for unavailable census evidence. Keep a real-process
integration case proving ownership and teardown. Run the original cases and the
outer selection case after the change.

Related: archived T-MVNF9MQ53O29 implemented the EPERM ownership distinction; it is
background, not a dependency. T-MVG44YQFNNVZ concerns a different clipboard timeout.


A second focused local check (`node --test tests/backlog-lint.test.mjs tests/review-inventory.test.mjs`)
passed 60/61, including every inventory assertion, but 'run-checks times out a command and its
children, then continues with the next check' (`tests/backlog-lint.test.mjs:351`) failed with the
same `/bin/ps ETIMEDOUT`, this time in the initial `terminateCheckTree` census at line 262.
Include this sibling timeout fixture in the investigation. The production refusal is correct when
identity evidence is unavailable; preserve it while separating fixture coordination from host latency.

## Verified spec scope (2026-11-16)

The proposed writes are limited to the signal-race and timeout fixtures in tests/backlog-lint.test.mjs. Their existing preload already intercepts the process boundary. ops/acceptance_evidence.mjs independently checks identity through checkProcesses and terminateCheckTree; its fail-closed behavior and production deadlines remain inputs, not writes.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Further evidence (2026-11-22)

#1433 (T-MW30UAD8KCRF) met it again: its 107-file affected sweep hit `spawnSync /bin/ps ETIMEDOUT` in the nested
backlog-lint process-containment test, and the same named fixture then passed on its own (1 test, 0 failures). Neither
file was changed there. That makes three sightings of the same error in this file, which fits the hypothesis above.

A census that fails while a *signal* is being handled is another matter, in ops/backlog_cli.mjs and not in these
fixtures: it makes an interrupted run exit 1. BF-MWSO8STOD5B6 has it, and waits for this task, since both edit
tests/backlog-lint.test.mjs. This task's scope is unchanged.

## Investigation (2026-11-23)

Parent: `2c43e8b2b7d484c40ebe78973c37217e73a718aa`. Before the fix,
`node --test --test-name-pattern='EPERM race remains discriminating with delayed process census' tests/backlog-lint.test.mjs`
failed (1 test, 0 passes): a preload injected the process-boundary result of an exhausted
host census (`spawnSync /bin/ps ETIMEDOUT`). The initial census at
`ops/acceptance_evidence.mjs:227,262` threw before `signalled.pid` existed.

Root-cause hypothesis: the signal-race fixture couples its independent identity evidence
to the host's one-second ps budget; therefore host latency prevents the intended EPERM
assertion. Controlled census rows at the existing child-process boundary should make
gone/replaced/live cases discriminate even when the underlying host census would time
out. An explicitly unavailable controlled census must still refuse. If those cases cannot
discriminate independently, this hypothesis is refuted. The sibling simple timeout fixture
has the same uncoordinated real-census dependency. Production identity checks and deadlines
remain unchanged; the ready detached-tree integration retains real ownership and teardown.

The controlled boundary reproducer confirmed the hypothesis. The fix supplies valid
whole-census and independent per-PID identity rows, records signals, and models disappearance,
birth-identity replacement, continued ownership, and unavailable inspection after EPERM.
The named delayed-census regression installs an underlying host boundary that always returns
ETIMEDOUT, so accidental delegation to host ps fails deterministically. The sibling simple
timeout fixture models a child and asserts stop/kill ordering. Its real-process counterpart
already exists immediately below: a supervised ready detached tree, ownership-token checks,
unrelated sentinel survival, and independently verified reaping, including initial-census refusal.

Sibling search: `tests/acceptance-evidence.test.mjs` already covers absent, zombie, replaced,
live, owned-orphan and uninspectable identities with controlled inputs, plus a supervised real
orphan integration. Signal-handler census failures are the separately tracked
BF-MWSO8STOD5B6; no additional work was minted. Lesson: none (the invariant is captured in tests).

Agent decision (2026-11-23, yolo): control census and signal results only in the race and simple timeout fixtures, retaining the supervised real detached-tree integration. Why: independent identity evidence exercises the intended decisions without host latency, while integration still proves ownership and teardown. Alternatives: enlarge the production ps timeout (rejected: hides fixture coupling and changes runtime policy); treat unavailable census evidence as gone (rejected: violates fail-closed ownership).

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when run-checks timeout fixtures used real process census"; "Prefer controlled process-boundary evidence over host subprocess timing in signal race regression tests"; "Prefer stubbing the process boundary over mocking the module under test"; "Prefer explicit refusal over treating unavailable process identity evidence as gone"
- PH0D8E4EEB1879EE0C8DB2-S1-RESIDENT_DEATH_FIXTURE_TIMEOUT_RACE: not applicable: this fixture has a single timeout path, not competing request timeout and exit delivery.
- SDAE-18-BUSINESS_RULE_TEST_SET: applied: signalRace checks gone/replaced continuation and live/unavailable refusal, including absence of NEXT side effects.
- AAPW-06A-PREFER_BLOCK_SCOPED_DECLARATIONS: applied: controlledCensus uses const and let for fixture state and boundary wrappers.
- none found (reliability-and-operations): "Prefer explicit refusal over treating unavailable process identity evidence as gone"
