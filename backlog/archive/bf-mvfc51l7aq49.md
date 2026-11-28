---
id: BF-MVFC51L7AQ49
title: Two tests check task files whose ids come from docs, which a backlog-only change can break
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A test reproduces the gap: a task file whose id only a doc names (not anything under tests/), read by a suite test that takes its ids from that doc, is changed (deleted, duplicated or re-ided) by a backlog-only change; before the fix the change is classified backlog-only and those tests do not run, after it they run (in the backlog job and in the green-base reader's pinned tip validation) or the change runs the matrix. tests/program-spec.test.mjs (ids from docs/PROGRAM.md) and tests/program-pm-practice.test.mjs (ids from docs/research/program-pm-practice.md) are covered, and nothing keeps a list that a new such test could miss without a failing check."
    check:
      command: node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs tests/program-spec.test.mjs tests/program-pm-practice.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 619, cycle_minutes: 49, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Found by the independent review of BF-MVF5W26G1LBN. That task makes a backlog-only change to a task file a suite
test names (its id anywhere under tests/) run the matrix (`suiteNamedTasks`, chain/base-verdict.mjs). Two tests
read task files by ids they take from docs instead:

- tests/program-spec.test.mjs (about lines 45-48) takes each `**departs from** XX-...` id from docs/PROGRAM.md and
  asserts its file exists in backlog/ or backlog/archive/.
- tests/program-pm-practice.test.mjs (about lines 50-58) takes every id in docs/research/program-pm-practice.md and
  asserts each exists exactly once, with a matching `id:` line.

Today every one of those ids is also named somewhere under tests/, so nothing slips through. Once a doc change
cites an id no test names, a later backlog-only change that deletes, duplicates or re-ids that task gets lint and
scan only, and main's next full run goes red.

Searching all of docs/ as well would name 286 of 346 task files and end the backlog-only fast path; searching the
two docs alone names 135. Both tests take 10-20 ms (snapshot `post-F-timings-39255978401`).

Suggested fix, to confirm: run these doc-to-task integrity tests in the backlog job beside the scan, and in the
green-base reader's pinned tip validation, from one list defined once (in chain/base-verdict.mjs) that the workflow
reads; plus a check that flags any test reading backlog files by ids it does not name, so the list cannot silently
miss a new one. A cheaper alternative is for the two tests to name their ids in tests/, but then the doc and the
test list must agree.

## Tests that prove it

- A fixture repository where a doc cites a task id that no test names and a test checks that task file: a
  backlog-only change deleting it fails the backlog path (red before).
- The two tests run in the backlog job (workflow pin) and in the reader's tip validation.

## Implementation evidence

Root-cause hypothesis (2026-10-23): `suiteNamedTasks` searches test source for the changed task id, while the
backlog job and `validateTip` run lint and scan only. A doc-derived id absent from test source therefore escapes
both paths. The fixture must remain classified backlog-only, yet deleting, duplicating or re-iding its task must
fail validation; accepting any of those mutations refutes the fix.

Before the fix, `node --test --test-name-pattern='doc-only task references|backlog job rejects' tests/base-verdict.test.mjs tests/ci-workflow.test.mjs`
failed: the reader proved all three broken tips green, and the backlog job did not execute the doc integrity tests.

Agent decision (2026-10-23, yolo): share the doc integrity list in base-verdict and audit actual repository task-file reads in the suite. Why: both fast paths stay bounded, and an unlisted reader of an unnamed id fails without relying on a source-pattern heuristic. Alternatives: search all docs for task ids (rejected: removes most fast-path savings); duplicate the cited ids in tests (rejected: creates another list that can drift).

The read audit also exposed `tests/operator-docs.test.mjs`'s Markdown-target check reading the unnamed task linked
from `docs/AGENT-REFERENCE.md`. It joins the shared list so the new guard does not leave an existing reader
uncovered. This is test coverage within AC1; no sibling runtime behavior changes or new tasks are minted.

Review found that directory listings and child Node reads could evade the first audit. Their regression fixtures
failed before extending it; the audit now checks listed task paths and passes its preload and reader identity to
child Node processes. Named-task and registered-reader fixtures still pass.

Confirmed cause: `.github/workflows/test.yml`'s backlog job omitted doc readers and `validateTip` in
`chain/base-verdict.mjs` ran the pinned scan without them. The shared list closes both gaps. Final local
verification before closure: 327 affected/required tests pass with the suite audit enabled; scan and backlog lint
pass. Review's directory/child cases are regression-covered. AC2 remains locally unmarked pending final-head CI.

The first CI attempt exposed the preload losing `realpathSync.native`; a symlink/parent traversal regression
reproduced it locally before the fix. Wrapped fs methods now preserve properties and wrap their native variants.
CI's read audit also identified static-safety's repository discovery and design-map-retrieval's fixture-derived
backlog paths. Both join the same integrity list so the inventory check covers existing readers as well as future
ones. No sibling runtime changes or new task mints.

The child propagation also needed to preserve CommonJS shebang scripts with nonstandard extensions. Passing
`--import` through NODE_OPTIONS switched their main loader and broke fixture backlog.sh commands. Positive named
and negative unnamed child-script regressions reproduced this before changing the inherited preload to
`--require` (with the Node 22 compatibility feature flag when needed).

A sanitized-environment regression also reproduces a CLI fixture whose cwd has intentionally malformed package
JSON. Child launchers remove this audit's inherited bootstrap when the caller explicitly removes the originating
test identity, preserving that fixture's original startup while ordinary inheriting Node readers remain audited.
