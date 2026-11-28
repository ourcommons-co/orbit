---
id: BF-MV83B3E803VN
title: Control idle MINT watcher title transitions under scheduling delays
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Reproduce the idle MINT watcher's missing not-landed title with controlled scheduling, identify whether readiness or refresh ordering causes it, and retain a regression that fails before the fix and passes after it. Preserve exact busy, not-landed, open-PR and done transitions and reject absent helper calls or stale titles without widening polling limits.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='mint not landed' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The complete suite passes without disabling tests or weakening title-transition assertions.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found while merging new evidence from CH-MV80RI4EH31Q into BF-MV7TIKEZ7VEE.
That unit's unchanged full suite failed tests/ops-ui.test.mjs:1353, "mint not landed:
an idle mint agent reads not landed, then names its open PR, then done once the PR
merges", after 8.59 seconds. At line 1364 it saw one busy-title entry instead of the
expected second not-landed title; diagnostics said `helper calls: none`. Its unchanged
isolated rerun passed 1/1 in 13.1 seconds, and both hosted PR/main suites passed.
BF-MV7TIKEZ7VEE's final local full suite also passed this unchanged case.

Hypothesis: the fixture observes a title transition before the idle watcher is ready
or before its helper refresh completes. Hold that boundary deterministically to
confirm or refute it before changing tests or production. A passing isolated rerun
does not identify the cause. Trace helper entry and title publication; fix production
if the experiment shows a lost refresh rather than an intermediate observation.

Tests that prove it: add a named delayed-readiness or delayed-refresh case next to the
idle-MINT test, using its existing temporary HOME and fixture helpers. Record its
failure against the parent before the fix. Keep a failure-path assertion that absent
helper calls or an unchanged title cannot satisfy the expected transition, and retain
the open-PR and merged/done checks. Run the complete suite once at the end.

Agent decision (2026-10-14, yolo): record the newly received idle-MINT evidence as a separate bugfix. Why: it is a distinct watcher and the assigned scheduler regressions already have controlled reproductions and passing acceptance checks. Alternatives: silently close the evidence with the existing task (rejected: no controlled reproduction establishes a fix); expand the current implementation during landing (rejected: adds an unlocalized change outside its verified scope).


## Investigation — 2026-10-17

Base: current main `45eea7b`. Live ownership: only the dispatched session holds this
worktree; no batch claims and no open PRs at inspection. Configuration C3; installed
revision `45eea7b`; workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`.

Root-cause hypothesis (before the fix): the idle transition starts a synchronous
landing refresh (`ops/tab_status.mjs`, `show` → `notLanded` → `mintPr`). The fixture's
Node-based gh double can be delayed after watcher readiness but before publishing
its response, consuming the unchanged 100 × 30 ms title wait. The old helper-call
diagnostic only traces selected watcher-bin Node helpers, not this gh double, so
“helper calls: none” cannot establish that no landing refresh started.

Confirmation: hold helper startup/response after an observed busy title and idle
source read, observe no second title within the original wait, then release it and
observe exactly not-landed without another source write. Refutation: no refresh
entry despite a read idle source, or no publication after release; either requires
investigating production ordering instead of changing the fixture.

Validation attempts and timings: see
`docs/plans/validation-delivery/ci-evidence/BF-MV83B3E803VN.md`.


Confirmed on parent production: the controlled Node-startup hold failed with
`1 !== 2`, only the busy title, and `helper calls: none` (4.572 s command wall
time). The new trace showed `source busy → source idle → gh-node-start`.
The separately held response rejected both no-helper and stale-title observations,
then published not-landed on release without another status write; all subsequent
open-PR/waiting/merged transitions passed (8.476 s). This establishes the fixture's
refresh-startup scheduling dependency, not a lost production refresh. Historic logs
lack this trace, so they cannot identify the original machine's exact stall.

Agent decision (2026-10-17, yolo): prepare gh replies in the fixture parent and serve them through a shell double, retaining real Git, watcher polling, helper execution and title publication. Why: the controlled experiment localises the deadline failure to unnecessary Node startup and shows production completes the same refresh. Alternatives: change production refresh ordering (rejected: no lost refresh was observed); widen title timeouts or accept an intermediate title (rejected: weakens the contract instead of removing the fixture scheduling dependency).
