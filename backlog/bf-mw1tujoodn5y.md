---
id: BF-MW1TUJOODN5Y
title: Prevent empty Seedling landing attempts when only the base has changed
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-11-04-is-jev-working-is-the-design-map-being-used-effe.md
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In the fixture repository of tests/seedling-land.test.mjs, with an untouched mint-brainstorm branch and an origin/base that has since gained, changed and lost task files (pushed and fetched), host landing records `unchanged`, prints 'no backlog changes to land', and never stages, commits, pushes or calls gh: HEAD, index and worktree are as before and the gh log is empty. With yolo off it does not prompt for consent. The case 'base-only task changes land nothing' there holds it, with yolo on and off, and fails on the code before the fix, where it lands 3 tasks."
    check:
      command: "grep -q 'base-only task changes land nothing' tests/seedling-land.test.mjs && node --test tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    text: "With the same base drift plus genuine task work, only changes the branch or its worktree made enter the task count, the commit message and the PR body, and the base's own changes are neither reverted nor staged. The case 'only the branch own task work is counted after the base moves' in tests/seedling-land.test.mjs holds it for a new, an edited and a deleted task, uncommitted and committed-only. A retry makes no second commit or PR. A branch whose task content origin/base already holds (the same files landed there by another commit) records `unchanged`, with no PR. The outside-backlog, malformed-base, closed/merged-PR and consent cases in that file still pass. It fails on the code before the fix."
    check:
      command: "grep -q 'only the branch own task work is counted after the base moves' tests/seedling-land.test.mjs && node --test tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "Progress says what happened: '✓ commit' only when the run made a commit, '✓ already committed' when the work was committed before it, and 'no backlog changes to land' for neither. A failed comparison (no merge base with origin/base, an unreadable ref) records `failed` with its step, never `unchanged`. The case 'landing progress claims a commit only when it made one' in tests/seedling-land.test.mjs holds these. The ordinary close path is run in a fixture: the generated command, with a stub agent that exits 23 and a base that moved on, exits 23, leaves the status record `unchanged` and calls no gh; the case 'seedling host landing: a moved base lands nothing and keeps the agent status' in tests/ops-brainstorm.test.mjs holds it, and the hangup and retry cases of tests/seedling-land.test.mjs still pass. docs/OPS-MENU.md's landing paragraph names the two commit lines, and changelog.d/bf-mw1tujoodn5y.md has one bullet (no configuration, nothing to opt out of)."
    check:
      command: "grep -q 'landing progress claims a commit only when it made one' tests/seedling-land.test.mjs && grep -q 'seedling host landing: a moved base lands nothing and keeps the agent status' tests/ops-brainstorm.test.mjs && grep -q 'already committed' docs/OPS-MENU.md && test -f changelog.d/bf-mw1tujoodn5y.md && node --test tests/seedling-land.test.mjs && node --test --test-name-pattern='seedling host landing' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes required ci-ok whole-suite checks. Record run ID, head SHA and result in the PR body. Keep suite-green unset until that evidence exists; unit agents run affected/local criterion checks, not npm test locally.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: path, ref: tests/seedling-land.test.mjs }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "seedling_land.mjs prepare(): only changes made on the branch or in its worktree are landing work", ac: [AC1, AC2] }
    - { kind: interface, ref: "seedling_land.mjs perform(): commit progress, and a failed comparison recorded as failed", ac: [AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md, seedling landing; changelog.d/bf-mw1tujoodn5y.md", ac: [AC3] }
  effects:
    writes: ["ops/seedling_land.mjs", "tests/seedling-land.test.mjs", "tests/ops-brainstorm.test.mjs", "docs/OPS-MENU.md", "changelog.d/bf-mw1tujoodn5y.md", "backlog/bf-mw1tujoodn5y.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20a4b-367d-79e3-b0d4-3dac1020df64, usage: { input: 80240, cache_read: 2104192, output: 13382 }, context_pct: 21 }
---

## Summary

After a ready brainstorm ended, the host counted three unrelated changes on a newer main as tasks to land, printed commit success despite creating no commit, pushed an unchanged branch and failed PR creation because it had no commits ahead of main. Correct the deterministic landing. Why that brainstorm authored no task is investigated separately, in RS-MWSZPLI60RGP.

## Decisions

Operator decision (2026-11-04): Note this for EINSTEIN to investigate as a bug for fixing please

Operator decision (2026-11-04): Also, please ensure when I close this brainstorm session that the relevant tasks are minted.  Btw: codex resume 01a1a55c-0c91-7462-8261-e0e598f8c9af might assist?

Agent decision (2026-11-04, yolo): Keep deterministic landing repair and bounded missed-mint diagnosis in one 3-point bugfix, independent of research recovery. Why: one observed close exposed both, but their causes must be distinguished and broader intake prevention belongs to the existing owner. Alternatives: treat the three counted tasks as lost work (rejected: they were base-only differences); wait for adaptive-intake redesign (rejected: the host regression is independently bounded).

Agent decision (2026-11-23, yolo): AC4, the missed-mint investigation, moved to RS-MWSZPLI60RGP with what only it needs. Why: it reads one private transcript and proves nothing a test can, so it must not hold the landing repair. Alternatives: keep both here as decided on 2026-11-04 (rejected: a headless agent could finish the repair and be stopped by the transcript); drop the investigation (rejected: the operator asked for it).

Agent decision (2026-11-23, yolo): the cases go in tests/seedling-land.test.mjs and tests/ops-brainstorm.test.mjs under new names, not in a new test file. Why: their fixtures (scratch origin, gh stub, generated command) are private to those files, and a named-case grep already fails before the work. Alternatives: a new file with a second copy of the fixture (rejected: two gh stubs to keep alike); moving the fixture to tests/helpers (rejected: a wider diff than the fix).

Agent decision (2026-11-23, yolo): a run that finds its work already committed prints '✓ already committed'. Why: '✓ commit' must mean a commit was made, and the retry must still say where the work is. Alternatives: print no line (rejected: the steps would skip from lint to push); keep '✓ commit' (rejected: it is the false claim reported).

## Evidence and hypothesis

Dated observations of the incident (2026-11-04), not claims about today's tree: the assigned branch and remote head were 8eea12f602a2a427849c4d888c0ab7c0f961ea41; base was b26667d932524398e225b520ad016e1d3e84e9c1. There were zero ahead commits and no changed or additional backlog files. Base-only task differences: BF-MW1R0NT9OOY4, EN-MW1S8FDF8MPS and T-MW1M7LKNZNLS; backlog/README.md differed but was not parsed as a task. Log: landing 3 tasks; lint/commit/push ticks; GraphQL No commits between main and the mint branch. No PR existed for that branch.

Read on this tree (2026-11-23): `prepare` (ops/seedling_land.mjs) takes `net` from `git diff` of the worktree against the base tip plus untracked backlog files, so a file only the base changed is counted; its separate outside-backlog check uses the merge base. `perform` prints '✓ commit' after an empty staged diff as well as after a commit. Hypothesis: those two lines are the whole defect. The AC1 case on the parent commit confirms it; if it passes there, stop, look for another cause (lost task files, a failed commit, remote push lag) and record it here before changing code. Do not suppress GitHub errors or treat a network failure as success.

## The rule

- **Authored** means changed between the merge base of origin/base and HEAD, staged, unstaged or untracked, inside the backlog folder: the list `changes` already builds for the outside-backlog check.
- **Landing work** is an authored path whose worktree content also differs from origin/base (absent counts as content). So base-only changes are out, and so is authored content the base already holds.
- No landing work returns `unchanged` before the branch-name and outside-backlog checks, as an empty `net` does today ('no backlog changes is a no-op, outside change true' still passes).
- A git command that fails while working this out throws, which the status record already turns into `failed`. The merge base is now read before anything can be called unchanged.
- Nothing resets, restores or checks out the tree; `git add -A -- <backlog>` stays, since it compares with HEAD and stages only the branch's own work.

## Implementation and tests

Use the temporary HOME, repositories and process-boundary gh stub of tests/seedling-land.test.mjs; move its origin by committing from the fixture's main checkout, pushing and fetching. Assert task counts, bodies, receipts and git/PR outcomes, not internal call counts. For the close path, start from `seedlingFixture` and the 'seedling host landing' case in tests/ops-brainstorm.test.mjs, with the real node and a gh stub that records calls. Run each named case on the parent commit first and record the failure. Inspect sibling comparisons (the tab title's landing detector, NOT LANDED's scan), and list what you find as found work instead of expanding scope.

Follow affected checks and final-head ci-ok evidence rules. Preserve sandbox authority, merge policy and protected-branch guards.

## Related work and ownership

- T-MW1F5PVE5ZHM covers the same stale-base/deletion family in lib/backlog-index.mjs. This task covers ops/seedling_land.mjs; no prerequisite relationship.
- RS-MWSZPLI60RGP investigates the missed mint handoff (split out of this task on 2026-11-23).
- EN-MW1GTUIR0VHO owns visible verified landing progress. Preserve compatibility; no prerequisite for correct task selection.
- Archived BF-MV8UWCMR0QBK corrected earlier landing instructions; NF-MV8UWCMR8ZO6 and T-MVUELNBCFJ6L establish host/detached landing.
- EN-MW1TUJHQ8NK4 is the separately authored research recovery. Do not perform its publication within this fix.

## Validation at mint

Mint validation (2026-11-04): backlog lint passed and ready reported the task structurally ready. The regression cases intentionally fail before implementation; done marks stay unset, and execution still needs parent-failure and fixed-pass evidence.

## Execution evidence (2026-11-24)

Parent c9164e01edd06cab755abe1c734dca46293f40fe: `node --test --test-name-pattern='base-only task changes|only the branch own|landing progress claims' tests/seedling-land.test.mjs` fails: untouched yolo branch lands 3 tasks; mixed work lands 6 instead of 3; retry falsely prints `✓ commit`; unrelated root with identical content incorrectly records unchanged. The non-yolo base-only case prompts and declines instead of recording unchanged.

Root-cause hypothesis confirmed before implementation: ops/seedling_land.mjs prepare's tip-to-worktree net includes base-only paths, and returns before validating the merge base; perform prints commit unconditionally. Intersecting net with the existing authored changes list, resolving the fork before returning unchanged, and reporting actual commit creation should address these failures. If the regressions remain red after that change, this hypothesis is incomplete.

The generated-close parent check `node --test --test-name-pattern='seedling host landing: a moved base' tests/ops-brainstorm.test.mjs` also fails: agent status stays 23, but host prompts and records declined rather than unchanged. These regressions ran with production code unchanged.

Follow-up within AC2: the identical-untracked variant fails after the simple intersection (merge-queued rather than unchanged). Git diff treats a base file absent from the index as deleted even when an identical untracked file exists. The selection therefore also compares those untracked blobs with origin/base through checked ls-tree/hash-object commands. This refines the hypothesis without widening scope or hiding Git failures.

## Found work

Inspected ops/stranded_tasks.mjs and its tab_status.mjs caller. mintLanding uses a fork-point additions-only diff plus uncommitted additions and matches landed files by basename: it avoids base-only drift but does not represent edits/deletions. NOT LANDED's backlogChanges uses a fork-point diff plus status, so base-only drift is excluded; it does not filter authored content independently landed on the newer base. Existing ownership EN-MW1GTUIR0VHO covers visible landing progress, and T-MW1F5PVE5ZHM covers backlog-index stale-base/deletion behavior. Recorded only: these readers are outside this initiative's deterministic host repair, so no found-work mint or scope expansion.

## Design map consultation

Project query: what broke when Seedling landing compared backlog changes against the base tip.
Domain queries: Prefer process-boundary regression fixtures over mocks when reproducing Git base drift and landing receipts; Prefer reusing authored path selection over a new abstraction when fixing base-only landing differences; Prefer explicit failed comparison receipts over unchanged success when Git refs or merge bases cannot be read.
Applied PHED1BCE161E2347560106-S1-STRANDED_LIST_COVERS_EDITED_TASKS by preserving edited-task coverage in the landing tests; SEAG-13B-PREFER_REAL_IMPLEMENTATIONS by using real Git, Node and the generated close command with gh stubbed only at the network boundary; REF-02-RULE_OF_THREE by reusing existing fixtures and the authored changes list without a shared extraction; BAAA-03B-RESILIENCE_SURFACE_DEPENDENCY_FAILURES by preserving checked commands and asserting failed validation receipts. Four fitting entries read, no additional consultation.

Agent decision (2026-11-24, yolo): compare untracked backlog blobs explicitly when the base already has that path. Why: a tip diff alone mislabels identical untracked content as deleted and violates the authored-content rule. Alternatives: intersect path lists only (rejected: the identical-untracked regression still lands); stage files to compare them (rejected: a no-op must preserve the index).

Fixed verification: the full seedling-land file passes (62 tests at that run), the expanded focused cases pass (10 tests, including identical untracked/staged/committed content), and the generated host-landing group passes (3 tests). AC name/doc/fragment checks and backlog lint pass. Local AC1, AC2 and AC3 are marked; closure is proposed conditional on final-head ci-ok, and AC-SUITE stays locally unset. Affected checks are also run before publication; final CI evidence belongs in the PR body without an evidence-only commit.
