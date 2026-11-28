---
id: BF-MVT4YWKHN675
title: Publish Ops pane generation counters atomically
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
    text: "The PROGRAMS, MERGE QUEUE, TOKENS, EINSTEIN and LOAD pane generation writers in ops/ops_menu.zsh publish complete counters by same-directory temporary write and rename. A named test, 'pane generations: counters are replaced whole, never truncated in place', covers all five writers and fails on the parent commit."
    check:
      command: "grep -q 'pane generations: counters are replaced whole, never truncated in place' tests/ops-ui.test.mjs && node --test --test-name-pattern='pane generations: counters are replaced whole' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A missing pane generation still defaults to 0 and first publishes 1; changed panes increment once and unchanged panes do not increment. Named pane-generation tests cover these cases for each of the five publishers without depending on scheduling luck."
    check:
      command: "node --test --test-name-pattern='pane generations:' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1873c-4d14-7a93-a627-c873dbf8b7ce, usage: { input: 76854, cache_read: 1386240, output: 6996 } }
---

## Summary

Found while fixing BF-MVRMU9YGISC2. Five nearby writers publish pane counters by truncating
the visible file, the same unsafe pattern as the repaired menu.gen writer:

- `_ops_chain_put`: `gen.__batch__`, ops/ops_menu.zsh:381.
- `_ops_mq_put`: `gen.__mq__`, ops/ops_menu.zsh:421.
- `_ops_tokens_put`: `gen.__tokens__`, ops/ops_menu.zsh:454.
- `_ops_einstein_put`: `gen.__einstein__`, ops/ops_menu.zsh:484.
- `_ops_load_put`: `gen.__load__`, ops/ops_menu.zsh:518.

The pane reader copies `gen.$key` to `seen.$key` at ops/ops_view.sh:363 and the tick
compares them at lines 424-425 without a writer lock. A reader can see an empty counter
between truncation and writing, producing a transient invalid generation. This was found
by source inspection; no separate pane failure has been reproduced yet.

## How

Add the named regression first (a static write-form check or a deterministic concurrent-read
seam), run it against the parent, and record the failure. Confirm or refute the truncation
hypothesis before changing production. Consult the routed design map, then use same-directory
temporary writes and renames, following menu.gen and the adjacent pane publication patterns.
Keep pane contents, generation increment rules, watcher timing and menu behavior unchanged.
Search for remaining sibling generation writers and record any found work separately.

## Tests that prove it

- Each of the five named writers refuses in-place generation truncation; regression is red
  on the parent and green after the fix.
- Missing generation files use 0 before the first increment; unchanged panes do not publish
  a new counter, while a changed pane increments once.
- Existing pane refresh tests and the full CI suite remain green. Run `zsh -n ops/ops_menu.zsh`.

## Investigation

Parent: `4ac1096090cd4ffe28a73e94a1bf7f7f7d825d35`; production unchanged for reproduction.
`node --test --test-name-pattern='pane generations: counters are replaced whole' tests/ops-ui.test.mjs`
exited 1: all five publisher subtests failed with "unlocked readers must never see a truncated generation".

Root-cause hypothesis before the fix: the redirects at `ops/ops_menu.zsh:381,421,454,484,518`
truncate the visible generation before writing its increment. The unlocked readers at
`ops/ops_view.sh:363,424-425` can observe that empty interval. A same-directory temporary
write followed by rename would refute this hypothesis; the static regression instead
confirms all five in-place redirects. This proves the unsafe write form, not a reproduced
user-visible pane failure. Preserve the existing zero default and change-only increments.

## Resolution

Each writer now writes its increment to a pane-specific `.gen.tmp` in the cache directory
and renames it over the visible counter only after a successful write. Unlocked readers
therefore see the complete old or new counter. The five production edits preserve pane
contents, comparison and increment rules, watcher timing and menu behavior. Successful
renames consume the temporary files; existing cache teardown removes leftovers on exit.

AC1's exact command now passes, including all five publisher subtests. AC2's exact command
passes all 11 tests, including deterministic real-publisher calls for missing generation
(0 to 1), unchanged content (1 stays 1), changed content (1 to 2), and unchanged again
(2 stays 2). The five behavior cases also passed on the parent. `zsh -n ops/ops_menu.zsh`
passes. Full-suite evidence belongs to the final PR head's `ci-ok`; AC3 stays locally unset
and this task's proposed closure is conditional on CI and merge.

## Agent decisions

Agent decision (2026-10-29, yolo): use pane-specific temporary counter files beside the existing pane temporaries, with a successful-write guard before rename. Why: five local edits follow the existing publication pattern and preserve behavior. Alternatives: introduce a shared publisher abstraction (rejected: broadens a five-line fix); lock the readers (rejected: adds coordination to the preview and tick instead of making publication atomic).

## Found work

- BF-MVTEXCPRUDP7 — Publish BACKLOG live-scan generation counters atomically. The
  live command at ops/backlog_view.mjs:767 truncates `gen` with writeFileSync while
  ops_view.sh's regen reads it unlocked. Minted separately with one point and no dependencies.
- No additional pane/menu generation writer was found in the Ops shell sources;
  `menu.gen` already uses temporary write and rename.

Lesson: none. The violated publication invariant is covered by the regression test.
