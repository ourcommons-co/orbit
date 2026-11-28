---
id: BF-MWAO0XYJKHB7
title: "Never report an empty reason when a child process fails: the remaining stderr-only fallbacks"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - T-MVZTP5WF8AWN
  - BF-MWAO0XFUSLCP
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a child that fails with an empty stderr and its reason on stdout, with one that fails printing nothing, and with one that cannot be spawned, the test 'a failed child always gives a reason' in tests/child-reason.test.mjs passes for the shared helper (lib/child-reason.mjs) and for one caller in each group listed in the task body (ops/backlog_cli.mjs's `actualsReport`, ops/found.mjs, ops/unblock.mjs, each with a stand-in git): the message keeps its prefix, holds the stdout reason, else how the child ended, is never empty and is no TypeError. It fails on the code before the fix."
    check:
      command: "grep -q 'a failed child always gives a reason' tests/child-reason.test.mjs && node --test tests/child-reason.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "Every site listed in the task body uses the shared helper: none of the three shapes is left under ops/, lib/ or chain/ (the check finds 24 lines today). A site whose child's stdout is data, not a message (the list in the body), reports stderr or how the child ended and never that stdout; the case 'a data stdout never reaches the message' in tests/child-reason.test.mjs holds it for `embedTexts` (ops/design_map_embeddings.mjs) and `scoreCandidates` (ops/design_map_rerank.mjs)."
    check:
      command: |-
        grep -q 'a data stdout never reaches the message' tests/child-reason.test.mjs && ! grep -rqE '\?\? ?[a-z]+\.stderr\??\.(toString\(\)\.)?trim\(\)|stderr\?\.trim\(\) \?\?|\([a-z]+\.stderr \|\| [a-z]+\.std(out|err)( \|\| ..)?\)\.trim\(\)|\?\?r\.stderr\?\?r\.signal|clean\(r\.stderr\|\|r\.stdout\|\|r\.signal\)' ops lib chain && node --test tests/child-reason.test.mjs
      expected_exit: 0
      timeout_s: 300
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: fixture, ref: tests/backlog-refresh-reasons.test.mjs }
  outputs:
    - { kind: interface, ref: "lib/child-reason.mjs reason(r): never empty, stdout tail bounded", ac: [AC1] }
    - { kind: interface, ref: "every listed caller's failure message: same prefix, a reason that is never empty", ac: [AC1, AC3] }
  effects:
    writes: ["lib/child-reason.mjs", "ops/backlog_refresh.mjs", "ops/einstein_scan.mjs", "ops/acceptance_evidence.mjs", "ops/load.mjs", "ops/socrates_eval.mjs", "ops/backlog_cli.mjs", "ops/design_map_rerank.mjs", "ops/design_map_embeddings.mjs", "ops/design_map_setup.mjs", "ops/found.mjs", "ops/unblock.mjs", "ops/backlog_mint.mjs", "lib/adopt.mjs", "lib/router/dispatch.mjs", "lib/router/child-writer.mjs", "lib/morse/transfer.mjs", "chain/run.mjs", "tests/child-reason.test.mjs", "tests/fixtures/review-coverage.json", "tests/fixtures/review-coverage-extra/child-reason.json", "docs/REVIEW.md", "backlog/bf-mwao0xyjkhb7.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20a7c-f844-7f00-9021-6745b54433ca, usage: { input: 72573, cache_read: 1142400, output: 8498 }, context_pct: 18.7 }
---

T-MVZSK9Q8E0YG gave ops/backlog_refresh.mjs one `reason(r)` for a failed `spawnSync` result: the spawn error, else
stderr, else the end of stdout, else how the child ended. The same defect is still in other callers, found again on
90caa770 (2026-11-23; AC3's grep finds them by shape, so line numbers may move):

1. `?? stderr` with no stdout or exit fallback, so an empty stderr gives an empty reason: `mergedPulls`
   (ops/einstein_scan.mjs), the process snapshot in ops/acceptance_evidence.mjs ('cannot inspect check processes'),
   `processTable` (ops/load.mjs), `git` (ops/socrates_eval.mjs), `taskHistory` twice, `reportHistories` twice and
   `actualsReport` (ops/backlog_cli.mjs), the prepare step in lib/router/dispatch.mjs, `git` in
   lib/router/child-writer.mjs, the worktree `git` in chain/run.mjs's start path.
2. `??` chains whose last fallback is never reached, because an empty string is not nullish: `scoreCandidates`
   (ops/design_map_rerank.mjs), `embedTexts` (ops/design_map_embeddings.mjs), the confined probe in
   ops/design_map_setup.mjs ('cannot run confined'), `run` (lib/router/dispatch.mjs), `git` (ops/found.mjs).
3. `(r.stderr || r.stdout).trim()` or the same without a final fallback, which also throws a TypeError when the child
   could not be spawned: `git` (ops/unblock.mjs), `git` (ops/backlog_mint.mjs), `git` and the `show` call in
   ops/acceptance_evidence.mjs, the plugin update in lib/adopt.mjs, `run` (ops/design_map_setup.mjs), `snapshotOf`
   (lib/morse/transfer.mjs: it reads two children; give the reason of the one that failed).

## The rule

- Move `reason(r)` and its `lastLines` to lib/child-reason.mjs; ops/backlog_refresh.mjs re-exports it, since
  tests/backlog-refresh-reasons.test.mjs imports it from there (and still passes unchanged). Bound the stdout tail: the
  last 20 lines as now, and at most their last 2,000 characters.
- Use it at each site above. Keep each message's existing prefix, so tests and operators that match on it still do
  (tests/backlog-lint.test.mjs, tests/ops-load.test.mjs and tests/design-map-assemble.test.mjs match three of them), and
  keep a site's own shaping around it (`clean(...)`, the last line only, `.toString()` on a Buffer).
- Where a child's stdout is data rather than a message, pass the result without it (`reason({ ...r, stdout: '' })`), so
  no vector, task text, patch or JSON reply reaches an error: `scoreCandidates`, `embedTexts`, the confined probe,
  `taskHistory`'s `cat-file --batch`, `git` in lib/router/child-writer.mjs and `mergedPulls`. Say so in the pull request.
- Where a site must keep its own wording for another reason, say why in the pull request; it must still never be empty.
- The three shapes above are the whole scope. Other stderr-only sites are found work, not edits here: the
  `lastLine(stderr || stdout)` ones in chain/ready.mjs, chain/start.mjs, chain/base-verdict.mjs, chain/program-start.mjs;
  the bare `stderr.trim()` ones in chain/program-runtime.mjs, plugin/lib/worktree-owner.mjs and
  plugin/scripts/memory-init.mjs (the plugin cannot import lib/); and the `stderr || error` ones in ops/brainstorm.mjs,
  ops/worktree_footprint.mjs, lib/morse/probe.mjs and lib/adopt.mjs.

Tests: the named cases in a new tests/child-reason.test.mjs, run once against the parent commit to see them fail. The
helper is tested directly; the callers in a child process through a stand-in `git` first on PATH, which passes every
call through except the one the caller under test makes (that one prints its reason on stdout and exits 3, or prints
nothing and exits 3), and through a PATH with no git. tests/backlog-refresh-reasons.test.mjs shows the stub
shapes. lib/child-reason.mjs needs a row in docs/REVIEW.md's inventory and in tests/fixtures/review-coverage.json; the
other files the test runs go in tests/fixtures/review-coverage-extra/child-reason.json.

This runs last in its group: unblock.mjs is also written by BF-MWAO0XFUSLCP.

Agent decision (2026-11-23, yolo): four sites of the same three shapes join the list: lib/router/child-writer.mjs, ops/found.mjs, `run` in ops/design_map_setup.mjs and lib/morse/transfer.mjs. Why: the task says to find them again on the tree, and they are the same shapes. Alternatives: only the sites read at e27d24ae (rejected: the same empty reason would stay); every stderr-only message in the tree (rejected: about thirty more, and the plugin cannot import lib/).
Agent decision (2026-11-23, yolo): sites whose stdout is data do not report it, and the tail is bounded to 2,000 characters. Why: an embedding child that fails after its first rows would put vectors in the message. Alternatives: the plain helper everywhere (rejected: that leak); leave those sites alone (rejected: their empty reason is the defect).
Agent decision (2026-11-23, yolo): AC1's check gains a grep of the case's name, and AC3 proves the listed sites. Why: one caller per group would pass with the others unchanged. Alternatives: a case per site (rejected: sixteen fixtures for one helper); trust the pull request (rejected: nobody reads each site).

## Root-cause hypothesis and reproduction

On parent 44bb6ce9, `node --test tests/child-reason.test.mjs` fails before any runtime edits:
actualsReport and foundItems lose stdout diagnostics, silent failures leave empty reasons, and unblock's missing-git
path throws TypeError. The new shared-helper import also fails because that module does not exist yet.
Hypothesis: empty strings defeat nullish fallback chains, while uncaptured output is null and unsafe to trim.
Confirmed if the same child fixtures retain stdout, report exited 3 for silent children and report ENOENT without
TypeError after routing these sites through one total formatter; refuted if any fixture still has an empty reason.

Confirmed: parent fixtures fail at ops/backlog_cli.mjs:1156, ops/found.mjs:24 and ops/unblock.mjs:20.
The parent run has 13 failures and 3 passing cases; after the shared formatter, all 16 pass.
The helper now caps the last 20 stdout lines at 2,000 characters and trims blank spawn-error messages before falling
back. Data stdout is removed at all six listed sites. Existing prefixes, Buffer conversion and confined-probe
last-line/clean shaping remain; Router's explicit timeout wording and sandbox blocked-library wording remain
because they convey actionable detail. No process-success semantics change.

## Found work

Confirmed the already listed out-of-scope sibling shapes in chain/{ready,start,base-verdict,program-start,
program-runtime}.mjs, plugin/lib/worktree-owner.mjs, plugin/scripts/memory-init.mjs and the stderr/error fallbacks.
No scope expansion or new task: these are explicitly deferred by this task, outside this drain initiative's fix.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when child process error diagnostics used stderr only"; "Prefer real child failure fixtures over mocked formatters when testing spawn diagnostics"; "Prefer a shared total error formatter over duplicated fallback chains for failed child processes"; "Prefer bounded diagnostics and exit status over empty stderr when child processes fail"
- none found (project map): "what broke when child process error diagnostics used stderr only"
- SEAG-13B-STUBBING_APPROPRIATE_USE: applied: tests/child-reason.test.mjs stubs only the failing git call and forwards other calls to real Git.
- POSD-09-EXTRACT_SUBTASK_SPLIT: applied: lib/child-reason.mjs depends only on the child result, independently of callers.
- CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT: applied: callers retain their existing stderr reporting and failure status; stdout is only a fallback diagnostic.

Lesson: none. The violated invariant is captured by the regression tests.
