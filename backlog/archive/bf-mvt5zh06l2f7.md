---
id: BF-MVT5ZH06L2F7
title: Keep _wt_facts's wait on the tabs job from printing 'is not a child of this shell' into the preview
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`_wt_clean --preview` (ops/agents.zsh) writes nothing to stderr when `_wt_facts`'s Ghostty-tabs job (`_ghostty_tabs > \"$tabs\" & tpid=$!`) has already ended before its `wait $tpid`. Today zsh prints `_wt_facts:wait:26: pid <n> is not a child of this shell`. A named test, 'worktrees view: the preview writes no stderr when the tabs job ends first', runs the preview with a `_ghostty_tabs` that returns at once and asserts an empty stderr; it fails on the parent commit."
    check:
      command: "grep -rq 'worktrees view: the preview writes no stderr when the tabs job ends first' tests/ && node --test --test-name-pattern='the preview writes no stderr when the tabs job ends first' tests/*.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1873e-1f6c-77f1-8bdc-945391fa1555, usage: { input: 55490, cache_read: 710528, output: 5156 } }
---

**What is wrong.** `_wt_facts` (ops/agents.zsh) starts the Ghostty tab listing in the background first, since it
is the slowest step, and waits for it with `[[ -n $tpid ]] && wait $tpid`. Outside Ghostty `_ghostty_tabs` returns
at once, and by the time of the `wait` zsh has reaped the job. `wait` then prints `pid <n> is not a child of this
shell` to the preview's stderr. BF-MVRNPP1RHPUT's runs of tests/ops-brainstorm.test.mjs's live-seedling case saw it
in about half the previews (`_wt_facts:wait:26: pid 48906 is not a child of this shell`). `_wt_clean` already
silences the same case for its own jobs (`wait $prpid 2>/dev/null`, `wait $factpid 2>/dev/null`). The view's
records are unaffected: the tab file is read after the wait either way. Inside Ghostty `osascript` is usually
still running at the wait, so the line shows up rarely there.

Found by BF-MVRNPP1RHPUT, while it read the preview's stderr.

**How.** Silence that wait the way `_wt_clean` does, or wait in a way that tolerates a reaped job. Keep the tab
listing first, so it still overlaps the git reads.

## Tests that prove it

- The smallest input: the preview with a `_ghostty_tabs` that returns at once; stderr must be empty (AC1).
- A failure mode: none applies beyond AC1; the records the view draws do not change.

## Investigation

- Parent: `4ac1096090cd4ffe28a73e94a1bf7f7f7d825d35`; production code unchanged during reproduction.
- Reproduction: `node --test --test-name-pattern='the preview writes no stderr when the tabs job ends first' tests/ops-worktrees.test.mjs`
  exited 1: expected empty stderr, got `_wt_facts:wait:26: pid 66586 is not a child of this shell`.
  The fixture runs `_wt_clean --preview` with an immediately returning `_ghostty_tabs` and real `_wt_procs`.
  The initial version with the fixture's empty process stub passed, so it did not exercise the reported race.
- Root-cause hypothesis (before the fix): zsh can discard the completed tabs job while `_wt_facts` collects
  git/process facts. Its unredirected `wait` at `ops/agents.zsh:1401` then emits the diagnostic into preview
  stderr. Redirecting only that wait, as `_wt_clean` already does at lines 1258–1259, should silence the
  regression while preserving records and starting tabs before git. A diagnostic from another command, or
  changed preview records after this redirect, would refute this hypothesis.
- Deterministic regression: the process-probe stub reaps `tpid` before `_wt_facts` reaches its own wait,
  tolerating an already-reaped job itself. The same command still exited 1 on the unchanged parent:
  `_wt_facts:wait:26: pid 18674 is not a child of this shell`. No sleep or host-process scan is needed.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (MCP, project first):
- project: "What broke when ops/agents.zsh worktree preview background jobs and waits changed?"
- testing-and-verification: "Prefer deterministic synchronization over sleeps when regression testing a background job that finishes before wait."
- code-design-and-refactoring: "Prefer a minimal local fix following nearby error handling over refactoring when a background wait emits a harmless diagnostic."
- reliability-and-operations: "Prefer suppressing an expected completed-job wait diagnostic at its source over hiding all stderr from a status preview."
- none found (project map): results concern disappearing worktrees, stopping orphaned jobs or re-sourcing menu stubs.
- JCIP-12A-TEST_CHECKING_MUST_NOT_LIMIT_CONCURRENCY: not applicable: this regression forces an already-completed job state; it does not stress concurrent shared-state updates.
- CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT: not applicable: the completed optional job is not a failed preview; real probe failure reporting stays unchanged.
- none found (code-design-and-refactoring): results concern class refactoring, not a one-line shell bugfix.

## Agent decisions

Agent decision (2026-10-29, yolo): redirect only the tabs wait's stderr, following the two waits in `_wt_clean`, and force reaping in the test's process-probe stub. Why: smallest fix and deterministic reproduction, retaining tabs/git overlap. Alternatives: run tabs synchronously (rejected: loses overlap); redirect the whole preview's stderr (rejected: hides real failures).

## Verification and closure

- Confirmed cause: the deterministic test failed only at `_wt_facts:wait:26`; adding `2>/dev/null` to that
  wait made the same test pass with empty stderr and a rendered trunk. Tabs still start before git and their
  file is still read after the wait; no records or job ordering changed.
- AC1: the exact criterion command passed (exit 0). `zsh -n ops/agents.zsh` also passed.
- Sibling search: `_wt_clean` and the nearby menu's optional waits already redirect stderr. `_wt_probe`'s
  unredirected waits collect required probe exit statuses and fail closed; they are not equivalent optional
  facts waits. No new found work.
- AC2: pending the final PR head's required `ci-ok` run; the local suite-green mark stays unset. Closure is
  proposed conditional on that CI evidence and merge. The full suite is not run locally under AGENTS.md.
- Lesson: none; the violated invariant is captured by the regression test.
