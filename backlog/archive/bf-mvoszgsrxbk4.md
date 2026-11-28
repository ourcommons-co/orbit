---
id: BF-MVOSZGSRXBK4
title: Make remaining Ops executable guards safe for stdin imports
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
    text: Each listed sibling module imports from explicit Node stdin and a nonexistent argv entry path without throwing, invoking its CLI, or writing project state; real file and symlink CLI entry points retain their behavior in isolated fixtures. Named subprocess regressions fail before the fix and pass afterward.
    covers: regression-test
    check:
      command: test -f tests/ops-stdin-siblings.test.mjs && node --test tests/ops-stdin-siblings.test.mjs tests/ops-stdin-import.test.mjs
      expected_exit: 0
  - id: AC2
    text: The final PR head's required ci-ok check passes; record its run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a176c7-5cfd-7250-9da4-706ba1d2dbf6, usage: { input: 104694, cache_read: 2701824, output: 13286 } }
---

Found while fixing T-MVOQ597P4KA1. Its required FOR YOU import path needs safe
guards in stranded_tasks and backlog_view. A sibling search found the same
unconditional `realpathSync(process.argv[1])` guard in these other Ops modules:

- `ops/open_file.mjs:70`
- `ops/brainstorm_brief.mjs:167`
- `ops/tab_status.mjs:483`
- `ops/socrates.mjs:229`
- `ops/brainstorm.mjs:527`
- `ops/ui_design.mjs:124`
- `ops/design_map_study.mjs:577`
- `ops/review_once.mjs:8`
- `ops/agent_holds.mjs:501`
- `ops/socrates_mcp.mjs:130`
- `ops/unblock_queue.mjs:208`
- `ops/clean_view.mjs:655`

The predicate runs on import and assumes every truthy argv entry is an existing
file. Node's explicit stdin marker `-` violates that assumption. These are
source-level siblings; confirm each with subprocess evidence before changing it.
`ops/chain_watch.mjs` already catches path-resolution failures and preserves
symlink CLI invocation; the parent task applies that pattern to its two guards.
No existing duplicate was found in the backlog/archive search or relevant history.

Keep changes to executable-entry detection; do not alter scanner, UI, launch,
filesystem, or CLI behavior. Choose a shared helper only if it reduces complexity
across these callers and preserves their existing symlink behavior. This task is
independent of the parent fix; run its regression too once available on main.

Tests that prove it: add `tests/ops-stdin-siblings.test.mjs` with named table cases
spawning `node --input-type=module -` against a fresh temporary cwd and HOME with
no `-` file. Check successful import, no scanner/CLI output, and unchanged fixture
contents. Include missing argv entry paths, ordinary importers, real CLI and
symlink invocation using safe fixtures, plus a malformed argument or missing input
that still reports the established CLI failure. Record the failing pre-fix command
and stack trace; run affected existing Ops tests after the fix. Follow the bugfix
template's hypothesis, design-map, sibling-search and cause-recording steps.

Agent decision (2026-10-26, yolo): mint the remaining unsafe guards as one bounded follow-up. Why: they share the demonstrated faulty predicate but are outside the requested FOR YOU import path. Alternatives: repair all guards in T-MVOQ597P4KA1 (rejected: expands its scope); leave source-level siblings untracked (rejected: loses concrete actionable findings).


## Reproduction and root-cause hypothesis

Before any production changes, on parent `2edf258db33564f07d22c6c4a58edd5e2a2d2b09`,
`node --test tests/ops-stdin-siblings.test.mjs` exits 1: all 24 explicit-stdin and
missing-entry cases fail; the 24 implicit-stdin/file-importer cases and 24 real-file/
symlink CLI cases pass. Each subprocess has a fresh cwd and HOME, no `-` file,
and snapshots of fixture contents. Representative stack (temporary/repository paths abbreviated):

```text
Error: ENOENT: no such file or directory, lstat '<fixture>/-'
    at realpathSync (node:fs:2771:29)
    at file://<repo>/ops/open_file.mjs:70:59
    at ModuleJob.run (node:internal/modules/esm/module_job:439:25)
```

Hypothesis, stated before the fix: executable-entry detection treats any truthy
`process.argv[1]` as a resolvable file. Stdin's `-` and nonexistent entry paths
therefore throw during module evaluation, before the CLI body. Some modules fail
first in another listed dependency (`brainstorm_brief` or `tab_status`). Returning
false only when entry-path resolution fails should make every import silent and
leave fixture contents unchanged while preserving canonical-path comparison for
real and symlink CLI entries. Import failures elsewhere, changed CLI results, or
fixture mutations after that narrow fix would refute this hypothesis.


A second isolated subprocess probe preloaded dependencies with the argv entry
unset, then re-imported each target using `?guard-probe` with `process.argv[1] = '-'`.
All twelve exited 1 at their own guard (original source lines): open_file:70,
brainstorm_brief:167, tab_status:483, socrates:229, brainstorm:527, ui_design:124,
design_map_study:577, review_once:8, agent_holds:501, socrates_mcp:130,
unblock_queue:208, clean_view:655. This separates each faulty predicate from
failures in transitive dependencies.


## Agent decisions

Agent decision (2026-10-26, yolo): share the guarded canonical-path predicate in `lib/is-main.mjs` across the twelve confirmed callers. Why: one small predicate replaces twelve identical fallible guards, preserves symlink entry behavior, and keeps CLI bodies untouched. Alternatives: duplicate the parent's try/catch in all twelve modules (rejected: repeats the same policy twelve times); use lexical path resolution (rejected: changes symlink CLI behavior).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: Project: "What broke when Ops executable entry guards resolved process.argv on module import?"; testing-and-verification: "Prefer isolated subprocess regression tests that fail before a fix and verify CLI outputs and filesystem effects"; code-design-and-refactoring: "Prefer one small shared predicate for identical executable entry guards when preserving existing symlink behavior"; reliability-and-operations: "Handle path resolution failures at executable entry detection without suppressing established CLI errors". All CLI searches used session `3a04d644-0a47-48a4-90d2-3aab47bdb4af`.
- POSD-19-WRITE_FAILING_TEST_BEFORE_BUGFIX: applied: 24 named subprocess cases failed before the fix in `tests/ops-stdin-siblings.test.mjs`.
- AAC-S005-TESTS_BEFORE_REFACTORING: applied: 48 ordinary-import and real/symlink CLI controls passed before extracting the predicate.
- none found (project map): returned rows concern new Ops/Einstein files, chain import order, or multi-root module caches; none applies to this shared lib predicate.
- none found (code-design-and-refactoring): returned rows concern class/interface extensions or restructuring nested conditionals, not this shared predicate.
- none found (reliability-and-operations): returned rows concern signals, external service failures, or host scanning, not module entry detection.


## Confirmed cause and validation

The pre-fix subprocess failures and direct-guard probes confirm the hypothesis:
`realpathSync(process.argv[1])` threw on non-file entries during import. The shared
`isMain` predicate catches only entry-detection failures and retains canonical-path
comparison for real/symlink invocation; no scanner, UI, launch or CLI body changed.
After the fix, the exact AC1 command passed all 86 tests (72 sibling cases plus
14 parent cases). A read-only review independently repeated those 86 passing tests
and found no issues. The new helper and caller regressions are registered in the
review inventory and affected-test map.

## Sibling search and found work

Searched all Ops entry guards, then repository JavaScript for realpath/argv guards.
The only remaining Ops matches are the already-safe `chain_watch`, `stranded_tasks`
and `backlog_view` guards. The broader search found
`docs/research/operations-routing.run.mjs:195`: isolated explicit-stdin and
missing-entry imports both exit 1 there. Minted T-MVOUP2I44MI1, "Make the
operations-routing research module safe for stdin imports", with a bounded
bugfix brief, 1 point, no dependencies, passing backlog lint, and an unmet
regression criterion. Its repair is outside this task.

Agent decision (2026-10-26, yolo): mint the confirmed research-script sibling as T-MVOUP2I44MI1 and leave its implementation to that task. Why: this task explicitly bounds the repair to twelve Ops callers. Alternatives: extend this fix to the research harness (rejected: expands the assigned scope); omit the finding (rejected: loses reproducible found work).

Closure is proposed conditional on the final PR head's required ci-ok and merge;
AC2 stays locally unset and CI evidence belongs in the PR body.

Lesson: none. The violated import invariant is captured by the regression and guard.
