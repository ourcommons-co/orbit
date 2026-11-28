---
id: BF-MVOMD5KZ6IF0
title: Contain reload process groups in program PTY fixture teardown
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
    text: A controlled reload or preview writer in a separate group survives the current program PTY forced-timeout fallback, then is ended and observed absent before fixture deletion after the fix; an unrelated sentinel stays alive, and ordinary Escape behavior remains unchanged.
    check:
      command: test -f tests/program-pty-teardown.test.mjs && node --test tests/program-pty-teardown.test.mjs tests/ops-program-refresh.test.mjs tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head ci-ok passes, with run ID, head SHA and result in the PR body; leave the local suite-green mark unset until evidence exists.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17620-ab3f-7671-bc07-89384cae359f, usage: { input: 125899, cache_read: 3107712, output: 18210 } }
---

Found during BF-MVOJV9N9C63J's sibling search. `program-refresh-pty.py` and
`program-scroll-pty.py` correctly try Escape first so fzf can cancel its separate
reload/preview groups. Their forced fallback still kills only `killpg(pid)` and
observes only the PTY leader's reap. A driver killed by its caller's outer timeout
also bypasses its finally block. Unlike the openViewFixture callers, their owners
do not register all PTY session groups for a final absence check before deletion.

This is a structural sibling, not an observed failure of either program suite.
First verify through their real entry points with a controlled writer that ignores
or outlasts graceful cancellation. Inspect `tests/ops-program-refresh.test.mjs:75`,
`tests/ops-program-watch.test.mjs:74` and their fixture cleanup. If no owned writer
can survive, record the refutation rather than adding speculative retries. Reuse
session ownership only where it fits; do not broaden into production cancellation.

## Tests that prove it

- Add `tests/program-pty-teardown.test.mjs`: real program PTY entry points, recorded
  PID/session/group identities, a teardown-release handshake and unrelated sentinel.
  Run on the parent revision first and record its actual failing assertion.
- Cover graceful Escape, forced timeout after Escape cannot complete, and caller
  timeout; preserve each driver's original failure diagnostics and time bounds.
- Assert no owned live writer and no recreated scratch directory after teardown.
  A failed ownership query must refuse to certify successful cleanup.
- Follow the bugfix hypothesis, routed design-map, sibling search and cause-recording
  procedure; run affected and named suites locally, with final-head CI suite evidence.

## Investigation

Root-cause hypothesis (before the fix): fzf's preview/reload groups share the PTY
session but not its leader's process group. The forced fallback in
`tests/helpers/program-refresh-pty.py:146` and
`tests/helpers/program-scroll-pty.py:194` kills only the latter and reaps only the
leader; `tests/helpers/program-fixture.mjs:16` then removes the directory without
observing the other groups. Registration must outlive the driver because a caller
timeout bypasses its finally block. Confirm with a same-session writer in another
group alive when the owner deletes its tree; refute if all owned writers are absent.

Parent reproduction: `node --test tests/program-pty-teardown.test.mjs` on
`663f34326c2fa98d5760daa6fce605438bda4ab2`, with only the new regression, exited 1:
4 passed, 2 failed, no skips. Both forced-timeout cases failed
`owned writer must be gone when teardown returns` (`true !== false`). Refresh
writer PID/PGID 63743 belonged to session 63331; scroll writer PID/PGID 88508
belonged to session 87850. Real fzf created both groups. Both acknowledged the
teardown release and wrote before removal; unrelated sentinels remained alive.
Ordinary Escape passed. Caller timeout also passed for this direct preview writer:
closing the terminal let fzf cancel it. This does not prove driver-finally cleanup
runs on caller timeout; the regression retains that path and the owner must handle
it independently. Each driver's original diagnostic and bounds were checked.

A second parent run, `node --test --test-name-pattern='caller timeout'
tests/program-pty-teardown.test.mjs`, controlled a preview child that starts another
group in the same session so it outlasts fzf's cancellation. Both cases failed the
same live-writer assertion: refresh PID/PGID 33096, session 32173; scroll PID/PGID
38851, session 38182. Both callers returned ETIMEDOUT within the original bound.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted via MCP, project first, after reproduction/hypothesis and before the fix.
Queries:
- Project: What broke when program PTY fixture teardown killed only the terminal group before deleting scratch directories
- testing-and-verification: Prefer controlled writer handshakes and recorded process identities over timing retries when verifying PTY fixture teardown
- code-design-and-refactoring: Reuse session ownership in the owning fixture rather than duplicate cleanup logic in every PTY driver
- reliability-and-operations: End and observe all owned process groups before deleting their resources and refuse cleanup when ownership queries fail
- PH4E5C87E72DFF89E1B6B6-S1-ZSHFIXTURE_ENOTEMPTY_ORPHAN_WRITER: applied: programFixture ends registered sessions and observes absence before removing its root.
- AAPT-07-TEST_STRUCTURE_GWT_AAA_SEVT: applied: regression sets up owned writers and an unrelated sentinel, exercises real drivers and owner cleanup, verifies absence, and independently contains parent-run failures.
- PP-05A-DESIGN_FOR_REUSE_NOT_REUSE_GOAL: applied: parameterize the existing session registration helper without copying process enumeration or teardown logic.
- PP-04-CLEANUP_WITH_EXCEPTIONS_CORRECTLY: applied: register cleanup after fixture allocation, retaining fixture-owner teardown after driver failure or termination.

Agent decision (2026-10-26, yolo): register program PTY sessions before exec and reuse the existing session observer from programFixture before deletion. Why: the owner outlives driver timeouts and can observe every owned group without changing graceful Escape or its diagnostics. Alternatives: duplicate cleanup in both driver finally blocks (rejected: caller termination bypasses them); retry directory deletion (rejected: leaves live writers able to recreate it).

## Fix and sibling search

The drivers register `PROGRAM_PTY_SESSIONS` in the PTY child before exec. Their
Escape, drain/reap, diagnostic and deadline code is unchanged. The owner calls
the existing bounded session observer before removing its root, including after
a caller timeout. A failed ownership query throws and preserves the root. Fixtures
that start no PTY do not invoke the observer. The shared registration helper keeps
its existing default for openViewFixture callers.

The query-failure regression also failed on the parent with `Missing expected
exception`; after the fix it refuses cleanup, retains the live writer and scratch
directory, and succeeds only after the query is restored. The initial fixed
regression run passed all 7 cases without skips.

Inspected both program driver callers, sibling-producer/backlog/open-view
registration, the generic prompt driver and inline Ops menu PTY. The open-view
callers already share session ownership. The generic prompt helper has drain/reap
tests and does not itself launch fzf reloads. The inline `onTty` helper does drive
real fzf previews/reloads and deletes its tree after group-only timeout fallback,
without final session ownership. Minted BF-MVOOB8PGIOLP — Contain all owned groups
in the Ops menu onTty fixture teardown — for reproduction through that owner;
its suite is not claimed broken by this structural finding.

Lesson: none. The ownership and absence invariant is covered by the regressions.

## Validation

- AC1's exact command passed: 88 tests, no failures or skips, including normal
  scrolling/Escape, suppressed refresh diagnostics, stalled preview bounds, and
  all seven new teardown cases.
- `bin/orbit test affected` selected backlog-lint, open-view-teardown,
  operator-docs, ops-program-refresh, ops-program-watch, ops-test-affected,
  program-pty-teardown, review-inventory and test-affected. All selected files
  passed; the remaining affected files plus scan passed 180 tests with no skips.
- Independent read-only review found no critical or important issues. The scroll
  regression's Escape case is the failure-finally path; the named watch suite
  supplies the ordinary successful scrolling/Escape evidence. Syntax and diff
  checks passed.
- AC1 is marked locally. Closure is proposed conditional on final-head ci-ok and
  merge; AC2 remains locally unset and its unchanged npm test criterion will be
  discharged by final-head CI evidence in the PR body. No full local suite run.
