---
id: BF-MVOJV9N9C63J
title: Fix openViewFixture teardown racing a suppressed worktree picker publication
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A deterministic delayed-writer fixture reproduces the openViewFixture teardown race before the fix; teardown waits for or ends its owned children, removes the fixture without ENOTEMPTY, and leaves no owned process alive after a suppressed publication or timeout. Unrelated processes remain untouched.
    check:
      command: test -f tests/open-view-teardown.test.mjs && node --test tests/open-view-teardown.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head's ci-ok passes; record run ID, head SHA and result in the PR body and keep local suite-green unset until evidence exists.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a175ef-896f-78a2-8755-648e1c56a9f6, usage: { input: 137771, cache_read: 7920000, output: 29215 } }
---

Found while implementing EN-MVOFGMJD9TBA on macOS. A full targeted
`node --test tests/ops-ui.test.mjs` run reported `hookFailed: ENOTEMPTY` removing
the `orbit-open-view-*` fixture for `worktree picker refresh: suppressed publication
reports the missing row explicitly`. The case itself reached its expected missing-row
result; removal at `tests/helpers/open-view-fixture.mjs:17` raced a remaining writer.
An isolated rerun passed. The grouped-menu change did not modify that helper or picker.

Inspect `openViewFixture`, `worktreeRefreshPicker`, and the sibling PTY harness before
choosing a fix. Hypothesis: a producer or logger survives the PTY's expected timeout
long enough to recreate a path while the after-hook removes it. Confirm with owned
process identities and a controlled writer; refute it if no owned writer remains.
Do not merely retry the entire suite or kill unrelated processes.

Related prior work BF-MVHBIAXJUL0X fixed `zshFixture` process-group teardown;
BF-MVHDYJIS5B1X and BF-MVHJ9V8FTU6P cover adjacent fixture cleanup issues. This
is the separate `openViewFixture` helper; none is a prerequisite. Keep the fix
bounded to the owning harness and its callers. No template edits.

## Tests that prove it

- Create `tests/open-view-teardown.test.mjs` with a controlled child that writes
  during teardown, assert removal and no owned survivors through real fixture entry
  points, and demonstrate the regression fails on the parent revision.
- Include timeout/suppressed-publication paths and a sentinel unrelated process
  that teardown must leave alive. Do not certify this with an unmatched name filter.
- Run `bin/orbit test affected`, its listed files, and the named suites locally;
  final-head CI supplies suite-green evidence. Follow the bugfix kind's hypothesis,
  design-map consultation, sibling search and cause-recording steps.

## Investigation

Hypothesis (before the fix): fzf's reload command starts a separate process group
inside the PTY session. The sibling driver's killpg(PTY leader) ends the shell but
misses that reload group, so openViewFixture's unconditional rmSync races its
remaining producer/trace writes. Confirm with a registered PTY session ID and an
owned writer in another group still alive at teardown; refute if the session is
empty before removal.

Evidence: a read-only probe on parent ef1c5a4, running the exact suppressed-publication
case, recorded PTY session 34734. Immediately before rmSync, reload shell 39827
(ppid 1, pgid 39827) and its five children remained in that session, including
node git-delay.cjs PID 39959 and awk/sort/cut. The trace recorded generation 7
started but not completed. The driver only kills pgid 34734 in its finally block;
open-view-fixture.mjs:17 removes the tree without checking those remaining owners.
A first command-path-only probe saw no survivor, demonstrating why session
identities and a controlled writer are necessary.

Parent regression: `node --test tests/open-view-teardown.test.mjs`, on ef1c5a4
with only the regression and a behavior-preserving extraction of the picker fixture,
exited 1: all three writer cases (ordinary return, outer timeout, suppressed
publication) failed `owned writer must be gone when teardown returns` (3 failed,
5 passed including nested cases; no skips). Each wrote after the teardown-release
handshake. The tests retain a failure-safe cleanup of only their recorded writer.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted via MCP, project first, after reproduction/hypothesis and before the fix.
Queries:
- Project: What broke when PTY fixture teardown killed only the terminal process group before removing its directory
- testing-and-verification: Prefer controlled owned writers and teardown handshakes over timing retries when reproducing fixture cleanup races
- code-design-and-refactoring: Keep child process ownership and cleanup in the owning test fixture rather than duplicating teardown in callers
- reliability-and-operations: End and observe every owned process before deleting its resources rather than retrying deletion during concurrent writes
- PH4E5C87E72DFF89E1B6B6-S1-ZSHFIXTURE_ENOTEMPTY_ORPHAN_WRITER: applied: end all registered PTY session groups and observe absence before openViewFixture removes its tree.
- AAPT-07-TEST_STRUCTURE_GWT_AAA_SEVT: applied: regression sets up owned/unrelated children, exercises real entry points, verifies after-hooks, and has independent failure-safe cleanup.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: extract the unchanged worktree picker fixture so the regression exercises the same caller as ops-ui.
- none found (reliability-and-operations): returned rows concern backup/delete, shared downstream quotas, or deletion logging, not child ownership.

Agent decision (2026-10-26, yolo): register each openViewFixture PTY session before exec and end all of its remaining process groups before deleting the fixture. Why: fzf reload groups survive killing the terminal group, and fixture ownership must outlive a driver timeout. Alternatives: retry rmSync longer (rejected: leaves owned writers alive); kill only the PTY leader's group in the driver (rejected: the observed reload writer is in a different group and an outer timeout can kill the driver).

## Sibling search and found work

All openViewFixture callers were inspected. The sibling-producer driver and the
BACKLOG driver now register their PTY sessions with the same owner; ordinary fx.run
registers too. The program refresh/scroll drivers belong to other fixtures: they
try graceful Escape before their group-only forced fallback but do not observe
all groups after that fallback or an outer timeout. Minted BF-MVOMD5KZ6IF0 —
Contain reload process groups in program PTY fixture teardown — for a controlled
reproduction there. Their suites were not claimed broken by this investigation.
The generic pty-run helper is not an openViewFixture caller and already has
separate drain/reap regressions; it is unchanged.

## Fix and review

The owning fixture now registers PTY session IDs before exec, independently of the
driver's lifetime. Cleanup enumerates real same-user session members (not the test's
stubbed ps), ends every remaining group and observes absence under a five-second
deadline before rmSync. ESRCH/EPERM during kill never certify absence. Query failures
or surviving members fail teardown without deleting the fixture. The registry is
shared by fx.run, siblingPicker and the BACKLOG PTY driver; no production code or
template changed. The picker fixture extraction preserves both original functions.

Independent review caught an additional observation race: a parent may fork after
ps's snapshot and exit before getsid. The new controlled handoff test failed with
`the empty snapshot hid a live owned child`, then passed after inconclusive scans
were retried within the deadline. The ps query's own exited PID is explicitly
excluded; already-zombie rows cannot fork and macOS returns ESRCH for them while
another parent holds their reap. Review also removed an unnecessary fzf prerequisite
from the plain return/timeout tests. With fzf absent, those cases execute (6 passes,
1 skipped before the handoff case was added), instead of certifying an empty run.

Lesson: none. The ownership/absence invariant is recorded in executable regressions.

## Validation

- Final AC1 command: `test -f tests/open-view-teardown.test.mjs && node --test tests/open-view-teardown.test.mjs tests/ops-ui.test.mjs` exited 0: 205 passed, no failures or skips.
- `bin/orbit test affected` selected backlog-lint, open-view-teardown, ops-ui and review-inventory; all listed files passed. Additional ops-backlog/ops-tooling caller coverage passed in the 161-test run; scan checks passed 2/2.
- Final no-fzf regression run: 7 passed, only the real-fzf suppressed-publication case skipped. Staged review-inventory: 13 passed.
- Local AC1 marked; closure proposed conditional on final-head ci-ok and merge. AC2 remains locally unset; its unchanged npm test criterion is discharged through CI evidence in the PR body.
