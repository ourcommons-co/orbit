---
id: BF-MVRMU9YGISC2
title: Write menu.gen atomically so the pull-row flash test never reads it empty
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A reader of `<cache>/menu.gen` never sees it empty while `_ops_menu_state` (ops/ops_menu.zsh) rewrites it: the rewrite goes to a temporary file in the same directory and is renamed into place, as the function already does for raw.off, raw.on and menu.inputs. A named test in tests/ops-ui.test.mjs, 'menu state: menu.gen is replaced whole, never truncated in place', fails on the parent commit (it writes `print ... > \"$c/menu.gen\"` in place, right after menu.flash)."
    check:
      command: "grep -q 'menu state: menu.gen is replaced whole, never truncated in place' tests/ops-ui.test.mjs && node --test --test-name-pattern='menu.gen is replaced whole|pull row flashes' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The pull-row flash test ('pull row flashes: the menu state follows behind, up to date and local commits, and a re-check while open finds new commits') still passes, and reads menu.gen either under the menu lock or only after the rename, so the Ubuntu shard 2 failure of run 40595200833 (menu.gen read empty) has no window left. This check's run passes before the change on an idle machine; AC1 carries the regression."
    check:
      command: "node --test --test-name-pattern='pull row flashes' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1863c-fb81-7c82-9856-ca00c63078a6, usage: { input: 59697, cache_read: 776064, output: 5752 } }
---

**What is wrong.** tests/ops-ui.test.mjs's 'pull row flashes: ... a re-check while open finds new commits' reads
menu.gen without the menu lock right after menu.flash appears. Meanwhile `_ops_menu_state` (ops/ops_menu.zsh, the
lines after `: > "$c/menu.flash"`) rewrites menu.gen in place with `print -r -- ... > "$c/menu.gen"`, which truncates
first. Ubuntu shard 2 read it empty in run 40595200833 (the test then at tests/ops-ui.test.mjs:1469).

Found by run 2026-10-27-1-ops-fixes-0-1, unit 1 (T-MVKBJ48KMOHE), as a CI flake on its pull request. Minted at the
ops-fixes stage-end boundary of program 2026-10-27-1 (mint slot 18).

**Root-cause hypothesis.** The in-place rewrite leaves a window in which menu.gen exists and is empty, and the test
polls for menu.flash and then reads menu.gen inside that window. Confirm by forcing the window: a test seam, or a
static check that no write to menu.gen truncates in place.

**Fix shape (the implementer confirms).** Write menu.gen to a temporary file and `mv -f` it into place, as the same
function does for raw.off, raw.on and menu.inputs. If the test should also take the lock, use the menu lock the
function holds.

## Tests that prove it

- The reported input as its own named case: menu.gen is never observed empty across a rewrite (a static check of
  the write form or a seam-driven concurrent read), red on the parent commit.
- A failure mode: a missing menu.gen still reads as generation 0 (`${gen:-0}`), unchanged.

## Investigation

Parent: `c40e9542` (production code unchanged for the reproduction).
`node --test --test-name-pattern='menu.gen is replaced whole|missing menu.gen' tests/ops-ui.test.mjs`
exited 1: the named regression failed with "unlocked readers must never see a truncated generation";
the missing-file case passed, publishing generation 1 from the default 0.

Root-cause hypothesis before the fix: the redirect at `ops/ops_menu.zsh:349` opens the published
`menu.gen` with truncation after `menu.flash` is created at line 347. Readers outside `.menu.lock`
can therefore observe an empty file. The static regression confirms the truncating redirect;
an existing same-directory temporary write and rename would have refuted the hypothesis.
The pull-row test's immediate unlocked read at `tests/ops-ui.test.mjs:1380` also allows it to
read the previous generation before publication completes.

## Resolution

Write the increment to `$t.gen`, using the existing cache-directory mktemp prefix, then
rename it over `menu.gen` only after the write succeeds. Unlocked readers see the complete
old or new value. Keep `${gen:-0}` unchanged. The pull-row integration test takes `.menu.lock`
after seeing `menu.flash`, so its generation/row assertion observes the completed publication.
The static regression remains independent of reader locking and fails on the old writer.

The AC1 and AC2 commands both pass after the fix; `zsh -n ops/ops_menu.zsh` passes.
The missing-file test passed before the fix and is retained with it. AC3 remains pending
the final PR head's `ci-ok`; closure is proposed conditional on that CI evidence and merge.

## Agent decisions

Agent decision (2026-10-29, yolo): reuse the existing same-directory temporary-file prefix for atomic generation publication, and lock the integration test's completed-snapshot read. Why: the static regression proves the writer invariant without depending on scheduling, while the existing file lock makes the generation/flash assertion coherent. Alternatives: lock only the test (rejected: production readers could still see an empty file); add delays or retries to the test (rejected: leaves the truncation race intact and cannot prove publication has completed).

## Found work

- BF-MVT4YWKHN675 — Publish Ops pane generation counters atomically. Five sibling writers
  truncate `gen.__batch__`, `gen.__mq__`, `gen.__tokens__`, `gen.__einstein__` and `gen.__load__`.
  No other production writer of `menu.gen` was found.
- BF-MVT5V7OH4WI8 — Wait for REFRESH descendant readiness before interrupting checks.
  CI run 40827947151 passed the menu cases but failed an unrelated macOS cancellation
  fixture at `tests/refresh-check-timeout.test.mjs:158` (`child started`). The fixture
  waits for a PID before the activity file and signal handler are ready. Its focused
  local rerun passed; a deterministic readiness regression belongs to the new task.

Lesson: none. The violated publication invariant is captured by the regression test.
