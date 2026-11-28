---
id: BF-MVOOB8PGIOLP
title: Contain all owned groups in the Ops menu onTty fixture teardown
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
    text: A controlled writer through onTty's real fzf preview or reload entry point reproduces an owned process surviving forced or caller timeout on the parent revision; after the fix every owned writer is observed absent before scratch deletion, the directory is not recreated, and an unrelated sentinel stays alive. Preserve ordinary key handling, diagnostics and deadlines; record a refutation if the real entry point cannot reproduce the premise.
    check:
      command: test -f tests/ops-menu-pty-teardown.test.mjs && node --test tests/ops-menu-pty-teardown.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head ci-ok passes; record run ID, head SHA and result in the PR body and leave the local suite-green mark unset until evidence exists.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 8, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 832, cost_usd: 6.54, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during BF-MVOMD5KZ6IF0's sibling search. This is a structural finding,
not an observed failure of the Ops menu suite. In `tests/ops-ui.test.mjs`, the
inline `PTY` driver starts `pty.fork()` near line 708 and its timeout fallback
calls only `killpg(pid)` near line 743. `onTty` near line 776 registers unconditional
scratch removal and runs the driver with a 40-second caller timeout. Its real-fzf
menu callers include preview and reload commands, whose groups can differ from
the PTY leader's group. The driver does not register those sessions with an owner
that survives its outer timeout.

Reproduce through `onTty`, with the actual fzf and controlled input/output, before
changing code. Do not replace it with a disconnected process-kill unit test. A
behavior-preserving fixture extraction is acceptable if needed to reach the same
entry point from a dedicated regression. Hypothesis: a separate-group preview or
reload writer can outlast the group-only fallback and recreate the scratch tree
after the after-hook deletes it. Record the actual parent failure or refutation.

Reuse `tests/helpers/open_view_processes.py` only if session ownership fits this
owner. Preserve drain-while-reaping, key acknowledgments, normal prompt/menu
behavior, and current deadline/undelivered-key/exit diagnostics. Keep changes in
the harness and owner; do not alter production cancellation or fix generic prompt
drivers speculatively. BF-MVOJV9N9C63J and BF-MVOMD5KZ6IF0 are prior examples, not
dependencies. Follow bugfix reproduction, hypothesis, routed design-map,
sibling-search and cause-recording steps.

## Tests that prove it

- Add `tests/ops-menu-pty-teardown.test.mjs` with recorded PID/session/group
  identities, a teardown-release handshake and a sentinel unrelated process.
  Run it on the parent revision and record the actual failing assertion first.
- Cover ordinary return, forced driver timeout and caller termination, asserting
  no owned live writer, no recreated scratch directory, preserved diagnostics and
  time bounds. A failed ownership query must refuse to certify successful cleanup.
- Run affected and named suites locally. Use final-head ci-ok for suite-green
  evidence; retain the unchanged npm test criterion without running the full suite
  locally in a unit session.

Root-cause hypothesis (2026-10-28): the Ops menu's PTY fixture (`onTty`, now `tests/helpers/ops-menu-pty.mjs`) owns its PTY session only through the PTY leader's process group. Its driver's deadline path calls `os.killpg(pid, SIGKILL)` on the leader's group, and `onTty`'s after-hook deletes scratch unconditionally. fzf runs each preview and reload command in its own process group inside that session, so a writer a preview starts survives an ordinary return, the driver deadline and the caller's timeout kill of the driver (which skips the driver's teardown altogether), and can recreate scratch after deletion. Confirming evidence: a writer started from a real fzf preview through `onTty`, in the preview's group (pgid differs from the session ID) and released at teardown, is still running after the after-hook in all three exits. Refuting evidence would be the writer gone after the after-hook, or a writer in the leader's group.

Confirmed before the fix on base `e54ad62`, after a behaviour-preserving extraction of `PTY`, `onTty` and `plain` into `tests/helpers/ops-menu-pty.mjs` (the driver text verified identical; `onTty` gains only a `callerTimeout` option defaulting to the existing 40 s): `node --test tests/ops-menu-pty-teardown.test.mjs` failed all four cases. Ordinary return, driver deadline (`PTY deadline exceeded`, unchanged) and caller kill each failed `an owned writer survived teardown` with the writer's pgid differing from its session ID; the failed-query case failed `Missing expected exception`, because the fixture never queries ownership. The extracted `onTty` passes the existing R2, PTY teardown and grouped-menu cases (15/15).

Agent decision (2026-10-28, yolo): reuse `tests/helpers/open_view_processes.py` as the owner. Its session ownership fits: fzf's preview and reload groups stay in the PTY's session. The driver registers its PTY session through `fork()` in an `OPEN_VIEW_SESSIONS` registry under scratch, and `onTty`'s after-hook ends and proves absent every recorded session before deleting scratch (a failed ownership query keeps scratch), as `openViewFixture` and the program fixture already do. Why: one owner that outlives the driver covers ordinary return, driver deadline and caller kill alike, and keeps the driver's deadline path, drain-while-reaping, key acknowledgments and diagnostics unchanged. Alternatives: widen the driver's deadline fallback to kill every group in the session (rejected: it does nothing when the caller's timeout kills the driver, and duplicates the shared owner); end sessions inside the driver on every exit (rejected: same gap on caller kill, and a second copy of the ownership proof).

Fix: `tests/helpers/ops-menu-pty.mjs` (extracted unchanged in the previous commit) imports `fork` from `open_view_processes.py` in the driver, passes `OPEN_VIEW_SESSIONS=<scratch>/pty-sessions` to it, and its after-hook runs `open_view_processes.py` on that registry, asserting success, before `rmSync`. Production cancellation and the generic prompt drivers are unchanged. All four regressions pass: the writer is ended and observed absent before scratch deletion, scratch is not recreated, the sentinel lives, `PTY deadline exceeded` is still reported, the caller timeout bounds the run, and an unreadable process table keeps scratch until a later proof.

Verification: AC1's check (`tests/ops-menu-pty-teardown.test.mjs` and `tests/ops-ui.test.mjs`) passed 235/235; the four teardown cases passed ten consecutive rounds (40/40); `node --test tests/backlog-lint.test.mjs tests/review-inventory.test.mjs tests/scan.test.mjs tests/open-view-processes.test.mjs tests/open-view-teardown.test.mjs` passed 51/51. Sibling search: the program, sibling-producer, backlog-view and open-view PTY drivers already register through `fork`. `tests/helpers/pty-run.py` drives zsh prompts without fzf previews. `tests/helpers/help-pty.py` drives a real fzf help picker on its own unregistered `pty.fork` session: the same structure, not observed failing, recorded as found work (the run's plan grants `mint: none`).
