---
id: T-MVTFIWA2UGEM
title: Contain pty-run.py's PTY session process groups past the driver's end
type: BF
kind: bugfix
status: DONE
owner: operator
stream: needs_operator
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A process in another process group of tests/helpers/pty-run.py's PTY session (a background job an interactive `zsh -i` puts in a group of its own, ignoring hangup) is ended before its test's scratch folder is removed: after an ordinary exit, after OPS_PTY_TIMEOUT, and after the caller kills the driver. Named cases in tests/pty-run-teardown.test.mjs, each starting with 'pty-run teardown:', fail on the parent commit, where pty-run.py forks its session with an unregistered pty.fork."
    check:
      command: "grep -q 'pty-run teardown:' tests/pty-run-teardown.test.mjs && node --test --test-name-pattern='pty-run teardown' tests/pty-run-teardown.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The tests that drive pty-run.py still pass unchanged. This check passes before the change, legitimately: it guards the behaviour the fix must keep."
    check:
      command: node --test tests/ops-memory-view.test.mjs tests/agent-deck-recovery.test.mjs tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a19611-7927-71e3-804e-e0305f47776a, usage: { input: 303259, cache_read: 50517504, output: 101743 } }
---

**What is wrong.** tests/helpers/pty-run.py runs a command on a PTY session of its own with a bare `pty.fork()`
(line 21) and, at its deadline, kills only the leader's process group (`os.killpg(pid, SIGKILL)`). Nothing records the
session, so a process in another group of that session has no owner that outlives the driver: not after an ordinary
exit, not after OPS_PTY_TIMEOUT, and not when the caller's spawnSync timeout kills the driver. Its callers include
interactive shells (`zsh -f -i`, tests/ops-backlog.test.mjs `runTty`; `zsh -d -i`, tests/agent-deck-recovery.test.mjs),
whose job control starts each background job in a group of its own. Five test files spawn it directly:
tests/ops-memory-view.test.mjs, tests/agent-deck-recovery.test.mjs, tests/ops-backlog.test.mjs,
tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs. Not observed failing.

Found by BF-MVRMUA5IV34F (bugfix step 7's sibling search), which gave tests/helpers/help-pty.py this ownership.
BF-MVOOB8PGIOLP did the same for the Ops menu fixture (tests/helpers/ops-menu-pty.mjs). Related: T-MVNF9M2SDENI
(R3, tests/helpers/owned-processes.mjs), which tracks the groups a test spawns but not groups that appear inside a
PTY session.

**Root-cause hypothesis.** pty-run.py never records its session, so no teardown can find the groups created inside
it. Confirm with a controlled background writer in its own group on the parent commit (the shape of 'help PTY
teardown: a preview writer in its own group is ended before scratch deletion ...' in tests/ops-help.test.mjs).

**Fix shape (the implementer confirms).** Fork through tests/helpers/open_view_processes.py's `fork()` (it records the
session in OPEN_VIEW_SESSIONS), and give each caller a teardown that runs `open_view_processes.py <registry>` and
asserts it succeeded before it removes scratch, as tests/ops-help.test.mjs `terminalFixture` does. With five callers,
a small shared helper (for example a `ptyRun(t, base, args, opts)` in tests/helpers/) may fit better than five copies.
tests/ops-ui.test.mjs patches `pty.fork` through sitecustomize for its unread-echo case; `fork()` calls `pty.fork`
at call time, so the patch should still apply. Confirm that.

## Tests that prove it

- In tests/pty-run-teardown.test.mjs, the reported structure as three named cases (ordinary exit, OPS_PTY_TIMEOUT,
  caller kill), each red on the parent commit. Each uses a controlled writer that publishes its identity to a control
  folder outside scratch, waits for release, then recreates scratch until it is killed, with an unrelated sentinel
  that must survive (tests/ops-help.test.mjs `helpTeardownCase`, tests/ops-menu-pty-teardown.test.mjs).
- A failure mode: a command that exits before it starts any job leaves nothing to reap and its teardown does not fail;
  a failed ownership query keeps scratch.

## Landing repair (2026-11-01)

The operator authorized the separate repair path in the landing programme, including resolution of the
historical validation blockers before another hosted run. Current main includes the cost-report fixture fix
and its archived owner BF-MVUJ2X0B6TX7; the original boundary metric check passes unchanged. The initial
focused integration check passed all five PTY teardown cases but reproduced BF-MVT5KLOACDTI: after the
controlled eight-second startup, the driver's initial ten-second budget expired with no publication and
`producer/raw/exit ordering incomplete`. The trace contains only the initial enumeration. No CI was started.

The sibling driver previously renewed its deadline only on visible publications, so startup consumed the
first publication's budget. The repair starts a separate ten-second first-publication phase exactly once,
after observing both the producer and raw terminal. Startup remains bounded, subsequent publications retain
their existing bounds, and continuous output cannot renew them. A missing first-publication control checks
that the new phase still expires and names its missing marker/readiness state. Existing generation, idle-gate,
process cleanup and numeric accounting assertions remain unchanged. The outer watchdog accounts for the
additional bounded phase. The related under-load backlog tasks remain open pending their own full criteria.

Integration preserves current noncanonical-input readiness and tracing in pty-run.py. MINT's extracted
backlog fixture already supplies the same session registry and cleanup, so that newer path remains unchanged.
Completed found-work rows remain in their existing archives; original source and local-only routing commits
are retained in ancestry. The focused repair check passes seven cases, including the original delayed-generation and ctrl-r cases,
missing readiness, suppressed publication and missing-acknowledgement controls. The cost-report regression
and all five PTY ownership cases pass. Closure is staged conditional on the complete affected/caller checks
and final-head ci-ok; the PR body records their results against the published head. AC2 and AC3 are not marked
as locally complete in advance. The old dependency hold is superseded for this authorized repair by the
landed accounting fix and the bounded first-publication repair; the broader under-load tasks are not closed.

The first final integration run passed 1,071 of 1,074 checks. Its three failures were a new negative
control that overconstrained later automatic refreshes, missing direct-import coverage rows, and inherited
PATH in the existing ownership-query failure fixture. The operator explicitly authorized correcting all
three. The control now isolates generation zero while still requiring no initial publication and bounded
failure; coverage lists each helper importer; fault injection exposes only its own stub directory on the
cleanup child's PATH, leaving the parent environment untouched. Its interpreter and failure command use absolute paths. The
safety guard is unchanged and no exemption is added. Final revalidation is pending in the PR evidence.

## Investigation (2026-10-30)

Parent: `4e0f131f3d4bccb15c5ade03f824eb2ef96038ab`. Before changing the driver or its callers,
`node --test --test-name-pattern='pty-run teardown' tests/pty-run-teardown.test.mjs` failed all three
reported cases with `owned writer survived teardown`: ordinary exit (pid/pgid 51479, sid 51455),
OPS_PTY_TIMEOUT (52051, sid 52036), caller kill (54421, sid 54348). The no-job case passed; query-failure
injection also failed because no registry existed to query. Test fallback cleanup ended each writer.

Root-cause hypothesis, before the fix: `tests/helpers/pty-run.py:21` starts an unregistered session;
its deadline only signals the leader group at line 59. A zsh job-control group survives each driver ending,
and `open_view_processes.py:end_sessions` treats the absent registry as no session started. Recording the
session before exec and proving all its groups absent in the caller before scratch removal should fix all
three cases. A surviving writer after registered-session cleanup would refute this hypothesis.

## Agent decisions

Agent decision (2026-10-30, yolo): share caller-owned registry/environment/cleanup in `tests/helpers/pty-run.mjs` and compose it with each existing removal hook. Why: all five callers need ownership that survives driver termination; one helper keeps the absence assertion before deletion, including the memory fixture's four scratch trees. Alternatives: duplicate cleanup in all five files (rejected: repeats the ownership invariant and makes drift likely); clean only inside the Python driver (rejected: caller SIGKILL bypasses it).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then design domains):
- project: "what broke when PTY fixture session ownership and scratch teardown changed"
- testing-and-verification: "Prefer controlled background writers and failure injection when testing PTY teardown ownership"
- code-design-and-refactoring: "Prefer a shared fixture cleanup helper over duplicated teardown when several callers own PTY sessions"
- reliability-and-operations: "Prefer proving every owned process group absent before deleting scratch when a PTY driver can time out"

The project CLI search used the launch's design-map session ID; domain queries and four fitting gets used MCP. Design retrieval reported degraded reranking (missing JEV credentials, cross-encoder order available).
- PH4E5C87E72DFF89E1B6B6-S1-ZSHFIXTURE_ENOTEMPTY_ORPHAN_WRITER: applied: session cleanup asserts absence before the caller's removal callback; the regression asserts the writer ended at that callback.
- PHEB17D9DE7AC2224932F3-S1-TEARDOWN_KEEPS_NORMAL_PATHS: applied: leave Python I/O/deadline logic unchanged, retain unread-echo coverage, and directly probe exit 7, signal 143, and exit 9 after terminal EOF plus a 1.3-second delay.
- POSD-09-ELIMINATE_DUPLICATION_CAREFULLY: applied: share registry/environment/cleanup once in `pty-run.mjs`, with a removal callback for existing group/scanner cleanup.
- SEAG-14-UNDERSTANDABLE_LARGE_TEST_FAILURES: applied: named teardown modes report writer pid/pgid/sid and cleanup status, signal, error and stderr.

## Cause and fix

The parent reproduction confirmed the missing-registry hypothesis. `pty-run.py` now calls the existing registered `fork()` before exec. The five callers retain the registry outside the driver, query all groups in each registered session, assert successful absence proof, then delete scratch. The shared helper preserves raw spawn results for timeout tests and exposes the registered environment for the asynchronous unread-echo test. A failed ownership query never reaches the removal callback. This is test infrastructure only, with no adopter-visible command/default change.

## Found work

BF-MVUGG0US7F1F — Register siblingPicker PTY sessions from the MINT fixture. `ops-backlog.test.mjs` uses its own zshFixture for siblingPicker, whose `fx.env` does not carry OPEN_VIEW_SESSIONS; the sibling driver already calls registered `fork()` but gets no registry. This is separate from pty-run's callers. Other inspected help/menu/program/open-view/BACKLOG drivers have registered session owners; the raw foreign fork in open-view-processes tests is deliberately unrelated and explicitly cleaned up.

BF-MVUJ2X0B6TX7 — Resolve program-report cost metric instability before boundary settlement. Captures the
unchanged program-state test failure in final CI. This task and the final route update remain in a local commit
because both permitted CI correction rounds are exhausted; include them in the next authorized publication.

Lesson: none. The violated ownership invariant is captured by regression tests.

## Verification

AC1's exact check passed all five cases. The affected-test complement plus static safety, environment isolation
and scan checks passed 287/287. A later backlog-lint/regression run passed 41/41 after found-work capture.
Normal-path probes passed exit 7, signal status 143 and exit 9 after terminal EOF and a 1.3-second wait.
The existing sitecustomize/unread-echo `pty-run` test passed all four iterations.

The first AC2 check passed 483/489. Its failures were in unchanged fixtures: PROGRAMS program rows (the
open-view cleanup's spawnSync timeout), shared menu reader owner-exit polling, both FOR YOU first-snapshot
cases (25-second key deadlines), controlled worktree generations (already owned by BF-MVT5KLOACDTI), and
missing-signal worktree readiness (the existing /bin/ps ownership query exceeded two seconds). The isolated
PROGRAMS rerun passed. The host reported load averages 92.21/86.49/74.83 after the run. A second AC2 run
followed; no unrelated fixture deadlines or assertions were changed.

The second exact AC2 check passed 484/489. Both PROGRAMS failures were the existing two-second /bin/ps
ownership-query deadline; both FOR YOU cases exhausted their existing 25-second key deadline. All four passed
in a narrowed run without changes. The remaining controlled worktree-generation case failed in both combined
runs and twice in isolation. A parent-version control (the parent ops-ui test source, with its unchanged
worktree-refresh/sibling helpers) passed once and then failed with the same empty events/publications and
`producer/raw/exit ordering incomplete` diagnostic. Thus the task's premise that AC2 is already green on its
parent does not hold on this host; BF-MVT5KLOACDTI already owns this case. AC2 remains unset rather than
claiming the combined check passed. No task closure is proposed while that local criterion is blocked.

Agent decision (2026-10-30, yolo): publish the contained PTY fix as a draft PR and route the AC2 premise blocker to the operator. Why: the assigned regression passes, but the mandatory caller check repeatedly fails in an unchanged case also reproduced on the parent and already owned by BF-MVT5KLOACDTI. Alternatives: mark AC2 green from the other passing cases (rejected: the required check did not pass); repair the unrelated worktree fixture here (rejected: expands the assigned scope and duplicates its existing owning task).

CI follow-up: removed the new regression's optional real elapsed-time upper-bound assertion to comply with
R4/no-clock-coordination. The helper's subprocess deadline still bounds cleanup; writer termination before
removal, no scratch recreation, sentinel survival and failed-query retention remain asserted. The regression
and no-clock-coordination files pass 11/11 after this change. Caller implementation is unchanged.

Final CI: run 41006716989, PR head f4053e24d0d3fe163bce756b418f6c4b94371bdf, ci-ok failure. macOS and
Ubuntu shards 1 and 3 passed. Ubuntu shard 2 failed the unchanged program report pre-settlement case at
tests/program-state.test.mjs:938: cost_per_accepted_unit was 2.5, expected 1.5. Captured as BF-MVUJ2X0B6TX7;
AC3 remains unset. No full suite ran locally. PR #966 stays draft and the task remains open and routed.

Agent decision (2026-10-30, yolo): stop further CI publication after the two permitted correction rounds, record final evidence in the PR body, and commit the new found-work task and routing update locally. Why: the retry limit is exhausted and the remaining failure is outside this task. Alternatives: publish another metadata-only commit (rejected: starts another full CI run); omit the discovery (rejected: loses actionable work).

## Status (2026-10-30)

The implementation is on branch `feat/t-mvtfiwa2ugem-contain-pty-run-py-s-pty-session-process`, draft PR #966 at
f4053e24 (plus local backlog commit 0908c35d). AC1 passes 5/5, each case red on the parent. AC2 fails on the parent
as well as the branch in the controlled worktree-generation case, which BF-MVT5KLOACDTI owns. Final CI run
41006716989 failed only the unchanged program-report assertion at tests/program-state.test.mjs:938
(cost_per_accepted_unit 2.5 versus 1.5), captured as BF-MVUJ2X0B6TX7. Both correction rounds are spent. Found work
from this task: BF-MVUGG0US7F1F, BF-MVUJ2X0B6TX7 (both land with this record).

Agent decision (2026-10-30, yolo): hold this task on BF-MVUJ2X0B6TX7 and BF-MVT5KLOACDTI instead of routing it, and resume PR #966's branch once both land. Why: neither failure is in this task's change, and the dependency keeps the finished fix from being redispatched or republished into the same red CI. Alternatives: route to the operator for disposition (rejected: no operator choice is needed once the blockers have owners); narrow AC2 to exclude the known parent failure (rejected: changes what the task proves).
