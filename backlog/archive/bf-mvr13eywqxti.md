---
id: BF-MVR13EYWQXTI
title: Report a runs-dir read failure in the agents view's chain scan instead of listing no runs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When `<main>/.orbit/chain` exists but cannot be read (a fixture directory with mode 000, or a file where the directory should be), `liveChains(main)` in ops/agent_holds.mjs reports the failure (it throws, or returns it alongside the runs, as T-MVQBS29NWSAF's batch_claims.mjs fix does) instead of returning `[]` as if no run were live; a missing directory still means no runs. A named test in tests/ops-tooling-agent-holds.test.mjs, 'liveChains: an unreadable runs dir is reported, not read as no runs', fails on the parent commit."
    check:
      command: "grep -q 'liveChains: an unreadable runs dir is reported, not read as no runs' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "An unreadable run log inside a readable runs dir is reported the same way, not skipped silently; the agents view that calls liveChains shows the failure and keeps listing the agents it could read (holds are unaffected). A named test, 'liveChains: an unreadable run log is reported, not skipped', fails on the parent commit."
    check:
      command: "grep -q 'liveChains: an unreadable run log is reported, not skipped' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a185cc-7feb-7d63-8190-06ca8714efa4, usage: { input: 92881, cache_read: 1702400, output: 10953 } }
---

**What is wrong.** ops/agent_holds.mjs `liveChains` lists `<main>/.orbit/chain` through `listDir` (line 222:
`try { return readdirSync(d); } catch { return []; }`), which reads every failure as no runs, and it skips a run log
it cannot read (`catch { continue; }`). T-MVQBS29NWSAF removed the same pattern from ops/batch_claims.mjs. Here the
effect is smaller: the agents view loses the nesting of unit agents under their supervisor (holds are unaffected).

Found by run 2026-10-27-1-chain-fixes-0-1, unit 7 (T-MVQBS29NWSAF, bugfix step 7's sibling search). Minted at the
chain-fixes stage-end boundary of program 2026-10-27-1 (mint slot 6).

**Root-cause hypothesis.** `listDir` and the log read swallow every error, ENOENT and EACCES alike. Confirm with AC1's
fixture on the parent commit: `liveChains` returns `[]`.

**Fix shape (the implementer confirms).** Treat ENOENT as no runs; report any other error to the caller, following the
shape T-MVQBS29NWSAF gave batch_claims.mjs (see its archived task and PR #815). `listDir`'s other caller (line 429,
the projects scan) is a sibling: fix it in the same change only if it has the same effect, else list it as found work.

## Tests that prove it

- The reported input as its own named case in tests/ops-tooling-agent-holds.test.mjs: a fixture main checkout whose
  .orbit/chain is unreadable; `liveChains` reports it (red on the parent commit).
- A failure mode on the other side: a missing .orbit/chain still returns no runs, and an unreadable log of one run
  is reported while the other runs are still listed.

## Reproduction and root cause

On parent d5508f3b4b969b5560059d43b8029d7ae9421933, before changing runtime code,
`node --test --test-name-pattern='liveChains: an unreadable' tests/ops-tooling-agent-holds.test.mjs`
exited 1: both named cases failed with no error keys (`[]`), expecting the runs-root path and `a-broken`
respectively. A regular file at `.orbit/chain` triggers ENOTDIR; a directory at a run's `log.jsonl`
triggers EISDIR on the supported platforms, including when tests run as root.

Hypothesis confirmed before the fix: `ops/agent_holds.mjs:222` catches every readdir failure and returns
`[]`, and `:394` catches every log-read failure and continues. Non-ENOENT diagnostics would refute this
hypothesis; neither fixture produced one. The sole `liveChains` caller at `:536` receives only runs,
so it cannot distinguish failed nesting discovery from absence. Holds are collected independently.

The fix returns `{runs, errors}` following `readBatchRuns`, filters out non-directory entries such as
`launch.lock`, and preserves ENOENT as absence. `collect` carries `chainErrors` separately from holds;
`format` emits `CHAIN_ERROR` records and `clean_view` renders a warning with the full diagnostic in its
tip. Other runs still supply nesting and every readable agent/hold remains available. Both regression
cases now pass, including the CLI-to-view path and a missing-root/missing-log case.

## Agent decisions

Agent decision (2026-10-29, yolo): return runs alongside an errors map and render CHAIN_ERROR warnings in the existing worktree view. Why: this follows batch_claims and preserves healthy runs and holds while making nesting failures visible. Alternatives: throw on the first failure (rejected: loses partial run results and prevents the agents view from rendering); print only to stderr (rejected: the cached view does not carry stderr into its rows or details).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries (project first, then one per routed domain; all CLI calls used the assigned session id and --hybrid --rerank):
- project: "What broke when agent_holds liveChains or batch_claims swallowed directory and log read errors?"
- testing-and-verification: "Prefer deterministic filesystem failure fixtures and parent-commit regressions when a scan hides read errors"
- code-design-and-refactoring: "Prefer explicit runs and errors results over swallowed exceptions when a caller must preserve partial scan results"
- reliability-and-operations: "Prefer reporting non-ENOENT read failures while retaining healthy scan results over treating every read failure as absence"

- PH3F7C84936CC823838915-S1-PROBE_REGRESSIONS_IN_AGENT_HOLDS_TESTS: applied: probe regressions and CLI-to-render assertions live in tests/ops-tooling-agent-holds.test.mjs, the AC1/AC2 check file.
- REF-01-SELF_CHECKING_TESTS_BEFORE_REFACTORING: applied: both named regressions failed before the runtime edit; the focused file supplies automated feedback after it.
- POSD-10-MASKING_VS_AGGREGATION_PLACEMENT: applied: liveChains handles filesystem failures once and returns their aggregate; collect, format and the view pass diagnostics without new catch layers.
- CLAG-01-ALWAYS_CHECK_SCANNER_ERRORS: applied: non-ENOENT root and log failures reach the caller and visible view warnings.

## Found work

- BF-MVT0K4WO5EWA — Refuse hold-sensitive actions when agent transcript scans cannot be read (3 points, no prerequisites).
  `listDir(projects)` and `listDir(subagents)`, plus adjacent Claude/Codex transcript and daemon-header reads,
  can remove hold evidence. A scratch fixture returned holds `[own, target]` with readable projects and only
  `[own]` after replacing projects with a file. This is broader than nesting display and needs its own guard
  refusal tests, so these callers are unchanged here. Backlog/archive/git-log duplicate searches found none;
  backlog lint and the minted task's pre-implementation check validation pass.

Lesson: none — the violated invariant is covered by the regression tests.
