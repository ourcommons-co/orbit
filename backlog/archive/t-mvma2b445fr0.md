---
id: T-MVMA2B445FR0
title: backlog ready reports a DONE task ready to dispatch
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-24
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-design-map-0-1, unit: 10 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`ops/backlog_cli.mjs ready <id>` on a task whose status is DONE or WONTFIX exits 1 and prints `not ready to dispatch` with a reason code `closed` naming the status (in `--json`, `ready: false` and that reason), while a TODO task with runnable criteria still prints `ready to dispatch` and exits 0. A named case in tests/backlog-cli.test.mjs, 'ready refuses a closed task', archives a fixture task with `done` and asserts both forms; it fails on the code before the fix, which reports the archived task ready."
    check:
      command: "grep -q 'ready refuses a closed task' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Every other reader of `readiness()` keeps its behaviour for open tasks: the existing 'ready distinguishes drafts, template defaults and runnable criteria without tightening lint' case passes unchanged, lint output is unchanged, and the chain's planning and start paths that call `ready` after their own status checks (chain/briefs/AGENT.md's one-shell start, program planning) are unaffected for TODO tasks; tests/backlog-cli.test.mjs and tests/batch-briefs.test.mjs pass."
    check:
      command: node --test tests/backlog-cli.test.mjs tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172e5-18d4-7bf0-bc26-b57e02207b9e, usage: { input: 88722, cache_read: 1698816, output: 9761 } }
---

`ops/backlog_cli.mjs ready <id>` (the `ready` case, ops/backlog_cli.mjs:1193-1199) prints `<id>: ready to dispatch` and
exits 0 whenever `readiness(row)` (ops/readiness.mjs:6) finds the acceptance criteria well formed. `readiness` never
reads `status`, so an archived DONE task is reported ready to dispatch.

Evidence (2026-10-24, main at ea81ab3): `node ops/backlog_cli.mjs ready NF-MV3IAFK5FX90` prints `ready to dispatch`
and exits 0. That task has been DONE in backlog/archive/ since ac8abca (2026-10-23 00:38Z). `ready EN-MV8S57WOV4AV`,
closed at the design-map stage end, does the same. chain/briefs/PROGRAM.md tells the planner that built-in tasks
pass `<cli> ready <id>`, so program 2026-10-23-1 planned NF-MV3IAFK5FX90 as ops-features unit 2, although it was DONE
before `program init` (01:17Z). `chain start` dropped it at fire time (`DROP: unit 2 NF-MV3IAFK5FX90 closed: status
DONE`). The boundary's own pre-start rechecks used `ready` too, so they reported it ready seconds before the drop.

Root-cause hypothesis: `readiness` was written as a criteria-quality check, while the command's text and its readers
treat it as dispatchability. Confirm with AC1's case before the fix: the archived fixture task reports ready.

Fix: in the `ready` command, or in `readiness` with a status-aware caller, refuse a closed status (DONE, WONTFIX)
with reason `closed`. Consider BLOCKED and operator ownership too, which PROGRAM.md also excludes from planning.
Keep any change to those to what the planner's rule already says, and record the choice as an agent decision.

Tests that prove it: AC1's named case beside 'ready distinguishes drafts, template defaults and runnable criteria
without tightening lint' in tests/backlog-cli.test.mjs, using its `project(t)` fixture and the CLI's own `done` to
close the task. Run it against the parent commit first.

Found at the design-map → ops-features boundary of program 2026-10-23-1, when the fire-time drop contradicted the
boundary's `ready` recheck. The origin names design-map's last unit because the boundary that found it reviewed
that run's end.

Agent decision (2026-10-24, yolo): mint this as a BF task at the boundary rather than route it. Why: the defect is reproduced in one command and its fix is local; planning already has a fire-time drop that contains the damage. Alternatives: record it only in the stage report (rejected: every planner and boundary keeps trusting the wording); hold ops-features (rejected: the drop already removed the closed unit and the other six tasks are open).

## Investigation and regression evidence

Before changing production code, `node --test --test-name-pattern='ready refuses a closed task' tests/backlog-cli.test.mjs`
failed against parent e9683c4bae6356b555ea8426c61893bcdd977265: both DONE and WONTFIX subcases reported
`ready to dispatch`, returning 0 where 1 was expected. The fixture first proves TODO readiness, then archives
through the CLI (`done` for DONE, `status` for WONTFIX) and checks the archived status and original path removal.

Root-cause hypothesis: the CLI treats a criteria-only verdict as dispatch eligibility. At the parent,
ops/backlog_cli.mjs:1214 reads `ledger(b).all` (including archives), and :1216 calls `readiness(r)` without a
status check. ops/readiness.mjs:6 checks criteria only. An archived task with valid criteria returning success
confirms this; a refusal before any production change would refute it. The regression confirms it.

Agent decision (2026-10-25, yolo): guard DONE and WONTFIX in the ready command using CLOSED, leaving readiness(), BLOCKED and operator ownership behaviour unchanged. Why: this fixes the demonstrated false success while preserving open-task behaviour; PROGRAM.md and AGENT.md already exclude BLOCKED and operator-owned tasks separately. Alternatives: make readiness() status-aware globally (rejected: it intentionally checks criteria and has other consumers); add BLOCKED and ownership refusals to ready (rejected: unnecessary to fix closed tasks and would broaden open-task behaviour).

Sibling search: chain/ready.mjs:317 combines readiness with handOut, which already enforces status and ownership;
chain/briefs/AGENT.md checks status, ownership and dependencies before ready. No further closed-task readiness
defect found. The CLI guard keeps the pure verdict and permissive lint unchanged.

The three-line CLI fix refuses CLOSED statuses before computing criteria readiness. The named regression now
passes in text and JSON for both archived statuses, and still accepts runnable TODO tasks. AC1's full check
passed (76 tests). Independent review found no issues. Final suite-green evidence belongs in the PR body;
AC3 stays locally unset and closure is conditional on the final PR head's ci-ok result.

Found work: BF-MVNRPXNETG3M, Refuse unsafe backlog status edits to flow-mapping front matter. An initial
JSON-front-matter fixture exposed pre-existing status/done corruption; the new task records the reproduction,
localisation and safe-write regression requirements. It is independent of the readiness fix.

Lesson: none; the readiness invariant is captured by the regression test.
