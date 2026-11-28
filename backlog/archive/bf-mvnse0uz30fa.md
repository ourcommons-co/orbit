---
id: BF-MVNSE0UZ30FA
title: Ops UI landing fixture inherits ORBIT_MAIN and loses its synthetic backlog
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With ORBIT_MAIN inherited from an adopted repository, the stranded-tasks landing fixture still discovers its nine synthetic tasks. The regression fails against the parent and passes after fixture isolation is fixed.
    check:
      command: 'ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    text: Landing fixtures isolate inherited project facts without weakening production foreign-project validation; an invalid fixture config or failed lookup is reported rather than silently producing an empty successful list. Other landing and watcher tests continue to pass.
    check:
      command: 'ORBIT_MAIN="$PWD" node --test tests/ops-ui.test.mjs'
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d2-e7b4-7712-94c2-d905c5a58855, usage: { input: 93591, cache_read: 1920640, output: 10022 } }
---

Found while validating BF-MVKLF9YBPIA4. A dispatched Orbit session exports ORBIT_MAIN. The landingFixture in
tests/ops-ui.test.mjs spreads process.env into its child environment, then creates a scratch repository without
adopting it. The test module sets ORBIT_BASE=staging and ORBIT_BACKLOG_DIR=docs/backlog but retains that foreign
ORBIT_MAIN. ops/project.mjs ensureProjectEnv detects the foreign repository and removes those facts as a group;
with no config in the scratch repo, the stranded-tasks CLI then scans its defaults and returns an empty list.

Evidence on parent e9683c4bae6356b555ea8426c61893bcdd977265: the named test
`stranded tasks: every task file on a branch or in a worktree but not on origin/staging, with status, branch, pushed and PR`
fails with `actual: []` instead of nine task ids. The current branch also fails. Running the same named test with
`env -u ORBIT_MAIN` passes. This was one failure among 439 affected tests, independent of the seedling fix.

Hypothesis: the landing fixture mixes its synthetic base/backlog facts with the dispatcher's repository identity.
Confirm by reproducing with an explicit foreign ORBIT_MAIN and observing the child environment at ensureProjectEnv;
refute if the fixture remains bound to its scratch repository. Fix the fixture boundary, not production's foreign
project validation. Search sibling fixture builders for the same process.env spread.

Tests that prove it: retain the smallest explicit inherited-ORBIT_MAIN regression beside the existing stranded-tasks
case, plus a failed-query or malformed-config case that reports failure rather than accepting an empty success.
Run the local checks and discharge suite-green through final-head CI, following AGENTS.md.

## Investigation (2026-10-26)

The dispatch base already includes `24e6206fe0657e0acce1b2d361b365fbcbbb9ebf`, which fixed this
fixture under BF-MVKGNJKJHR6O. Retain its `withoutOrbitEnv(inheritedEnv)` boundary, explicit fixture
identity/base/backlog facts, and named inherited-environment regression. This task completes the
missing malformed-config CLI coverage and verifies the original criteria.

Root-cause hypothesis: the parent fixture combines a foreign repository identity with its synthetic
base and backlog directory. Production correctly clears that foreign snapshot as a group; the
unadopted scratch repository then has no backlog and the scanner returns an empty success.
Confirm with a child-process probe before/after `ensureProjectEnv`; refute if the fixture retains
its scratch identity and facts through that boundary.

Reproduced from a `git archive e9683c4bae6356b555ea8426c61893bcdd977265` extraction under this
worktree's ignored `.orbit/bf-mvnse0uz30fa-parent`, using this worktree's installed dependencies:

- `ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file|diagnostic: ensureProjectEnv" .orbit/bf-mvnse0uz30fa-parent/tests/ops-ui.test.mjs`
  exited 1: the original nine-task assertion returned `[]` at parent `tests/ops-ui.test.mjs:2116`.
  The child probe showed `ORBIT_MAIN` naming the dispatch checkout, `ORBIT_BASE=staging` and
  `ORBIT_BACKLOG_DIR=docs/backlog` before resolution, and all three absent afterwards.
- Transplanted the retained one-task regression onto that parent, adding only the `inheritedEnv`
  injection parameter and spreading it as the parent spreads `process.env` (no isolation fix).
  `ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file survives" .orbit/bf-mvnse0uz30fa-parent/tests/ops-ui.test.mjs`
  exited 1: foreign identity returned `[]`; base-only contamination reported `cannot read origin/main`.
- AC1's exact command on the dispatch base exited 0: both injected-environment cases and the
  nine-task inventory passed (four tests including their parent). No production edit is needed.

The probe confirms the hypothesis at `ops/project.mjs:28-33`; the no-backlog result is at
`ops/stranded_tasks.mjs:144`. The retained fixture isolation at `tests/ops-ui.test.mjs:1797-1799`
prevents mixed snapshots without weakening production validation.

Agent decision (2026-10-26, yolo): retain the already-landed fixture fix and add the missing malformed-config CLI case. Why: the original regression is fixed on the dispatch base, while explicit failure coverage remains useful and required. Alternatives: reimplement fixture isolation (rejected: duplicates the existing fix); close as a duplicate without further checks (rejected: leaves AC2's explicit failure case and current final-head evidence incomplete).

Sibling search: `watcher` and `view` in `tests/ops-ui.test.mjs`, and
`tests/helpers/open-view-fixture.mjs`, still spread the ambient environment. Existing task
T-MVNF9LN4DL0Q, "Guard that every test child environment is built by a helper, not inherited (R1)",
already covers that work; no duplicate mint. `zshFixture` constructs its environment explicitly.

Lesson: none — the violated invariant is represented by retained regression and failure tests.

## Design map

Routed domains (kind bugfix, no routing overrides or explicit tags): testing-and-verification,
code-design-and-refactoring, reliability-and-operations. Consulted after the hypothesis and before
adding the failure case.

- Project query: `ops-ui landingFixture inherited ORBIT_MAIN environment isolation`.
  Read PH3B65EB2EA23D0C3D857C-S1-TEMP_HOME_STRIP_ORBIT_CHAIN from the configured project map's
  returned file path because the MCP has no project map configured. Not applicable as a directive:
  its full applicability is chain/program/run fixtures; this task changes the Ops landing fixture.
  The retained shared environment helper is consistent with its isolation rationale.
- testing-and-verification query: `Prefer isolated test fixture environments over inherited project state when spawning subprocesses`.
- code-design-and-refactoring query: `Fix environment contamination at the fixture boundary without weakening production repository validation`.
- reliability-and-operations query: `Report malformed configuration and failed lookups instead of returning empty successful results`.

All three design searches were unavailable: the MCP rejected live RFC entries with
`RFC directive for PROCEDURE must not have a label`. No design codes were read or applied;
no rephrased queries or validation bypass. This corpus issue is already tracked by T-MVM8EKSDADNQ,
"Repair live RFC PROCEDURE labels rejected by map validation".

## Verification

- AC1 exact command: exit 0, four tests passed, including both inherited-environment cases and
  the nine-task inventory.
- AC2 exact command: exit 0, all 162 Ops UI tests passed, including the new malformed-config
  case, landing checks, watchers and PTY tests. The new case also passed independently.
- `node --test tests/review-chain.test.mjs`: exit 0, all eight production project-validation
  and failure-handling tests passed. Production files are unchanged.
- Independent read-only review found no issues and reran the new negative case successfully.
- AC3 remains pending final-head `ci-ok`; the command remains `npm test`, with no local full-suite
  run. Closure is proposed conditional on that CI evidence and merge; the PR records the run and SHA.
