---
id: BF-MVPRL0IMCCQM
title: Verify design-map subprocess ownership before completion cleanup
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
    text: Named regressions through real execute with processGroup enabled and resident child exit reproduce unverified post-exit group signals on the parent. The fix signals no unrelated or recycled group; an independently owned sentinel survives and fixture teardown reaps owned children on red and green runs.
    check:
      command: node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Distillation success, nonzero completion, launch failure, timeout and overflow evidence and resident restart, pending-request rejection, close and MCP EOF cleanup remain correct. Inspection and permission errors do not prove absence; controlled failure tests preserve that distinction.
    check:
      command: node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Found during BF-MVP6W1UH9KS7's sibling search at a7b87be. In
ops/design_map_distill.mjs:239, execute's close callback calls kill when grouped,
which broadcasts SIGKILL to -child.pid after the direct child has exited. In
ops/design_map_resident.mjs:42, the exit callback calls fail, then stop at line
10 broadcasts to -current.pid. Neither completion path verifies a still-owned
group. These callers have been inspected but not reproduced; no unrelated
process was signalled. BF-MV8969RUQ0T0 addressed fixture observation timing,
not production ownership after exit.

Scope: these two design-map runner completion paths and their owned fixtures.
First reproduce each through real execute/createResidentEmbedder with the OS
signal boundary controlled. State the root-cause ownership hypothesis and
consult the routed design map before fixing. Establish which live processes
each runner actually owns after direct-child exit; do not assume the acceptance
runner's no-completion-cleanup policy fits their pipe and resident contracts.
Preserve timeout, overflow, restart and close behavior. Other runners and the
general fixture ownership migration T-MVNF9M2SDENI are outside this task.

Tests that prove it: named parent-red completion/exit regressions with readiness
and release handshakes, intercepted destructive signals (never real PID-reuse
victims), independently owned sentinel and finally reaper; nonzero and launch
failure evidence; inspection/permission failure injection. Search callers for
siblings and record cause, red/green commands and design-map application in the
task and PR. Follow templates/kinds/bugfix.md without editing it.

Agent decision (2026-10-27, yolo): track both design-map completion broadcasts in one separate bugfix. Why: both use a reaped child's numeric PID as group authority in the same subsystem. Alternatives: fix them during acceptance work (rejected: outside assigned scope); leave them untracked (rejected: concrete sibling paths remain).

## Reproduction and ownership hypothesis

First pass (2026-10-27, parent 901fe82): named regressions through real execute
and createResidentEmbedder recorded `[-<leader>, 'SIGKILL']` after each leader's
reap, with every destructive signal intercepted and an independent Python
supervisor owning the sentinel and the final reap. That pass's hypothesis, that a
reaped leader's PID never names an owned group, was refuted on 2026-10-28 by
tests/design-map-project.test.mjs `Codex project refresh: successful provider
exit also terminates its remaining subprocesses`: completion must kill a provider
subprocess left in the group, and dropping the completion signal broke it.

Hypothesis (revised): after Node reaps a detached leader, `-pid` still names the
group the runner created while that group has members, because the kernel does
not hand out a live PGID as a new PID. It stops naming that group once the group
has emptied (its ID may then be recycled) or another process holds the PID
(proof of reuse). Both runners signalled `-pid` after the reap without checking
either: ops/design_map_distill.mjs execute's close callback (and kill(), shared
with timeout and overflow), and ops/design_map_resident.mjs exit -> fail -> stop.
Confirmed if regressions show a signal to a reused PID's group, to an emptied
restart group, and on a denied probe, while a populated group is still signalled.
Refuted if the refresh contract needs a signal the probes cannot justify.

Red: with the parent's two runner files (c88d8d6) and this branch's tests,
`node --test --test-name-pattern='BF-MVPRL0IMCCQM' tests/design-map.test.mjs`
fails 5 of 9: reused provider PID signalled at completion; resident restart's
emptied group signalled (`[-first, -restart]` instead of `[-first]`); nonzero exit
with no members signalled; denied group probe signalled in execute (no rejection)
and in the resident runner. Green: 9 of 9 with the fix, and the refresh contract
test passes. The supervisor wrote its reap receipt on red and green runs and the
sentinel survived.

## Cause

Both runners used a reaped leader's numeric PID as group authority without
verifying the group was still theirs. The fix adds `ownsGroup(child)` in
ops/design_map_resident.mjs: an unreaped leader owns its group; after the reap,
signal 0 to the PID (live or EPERM means reused, so not ours) and then to the
group (ESRCH means nothing owned; any other error, such as EPERM, proves neither
and is thrown). execute's kill() signals a grouped run only through that check,
at most once (so a denied timeout signal is not retried at close), and a thrown
probe at completion rejects execute instead of resolving as if the group ended.
The resident stop keeps its live-leader path, and for a reaped leader signals a
proved group, treats a denied probe as unproved (no signal), and releases its
pipe ends so a holder outside the group cannot keep the caller pending. Timeout
and overflow on an unreaped leader, restart, pending rejection, close and MCP EOF
are unchanged.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Project query: "what broke when design map subprocess process group was killed after child exit".
Domain queries: one expected-directive query each; no result's applies_when fit.
- PH0D8E4EEB1879EE0C8DB2-S1-LATE_EXIT_AFTER_TIMEOUT_NO_RESTART: applied: stop keeps child=null first and the live-leader timeout path is unchanged, so restart after death still runs (resident regression's restart case and existing resident death/timeout tests).
- PHA6EE6086E4FA6CE10CB8-S1-COMMAND_PROVIDER_TIMEOUT_KILLS_GROUP: applied: timeout and overflow still kill the provider group, and completion still kills a proved group (refresh orphan test).
- none found (design domains).

## Siblings

- execute's timeout and overflow kill() after the leader's reap (a pipe holder keeps close pending): same unverified `-pid`; covered here because kill() is the single signal point and now checks ownsGroup.
- ops/design_map_refresh.mjs signals only through execute.
- Other runners (acceptance, backlog) are out of scope, under T-MVNF9M2SDENI.

Agent decision (2026-10-28, yolo): verify group ownership with signal-0 probes instead of dropping the completion signal. Why: the refresh contract requires completion to end a provider's leftover subprocesses, and probes keep that while refusing reused or emptied groups. Alternatives: no signal after reap (rejected: breaks the refresh orphan contract and leaks crashed resident children); ps membership census (rejected: slower, and it adds nothing the PID and group probes do not already prove).
