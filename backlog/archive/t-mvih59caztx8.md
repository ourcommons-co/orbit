---
id: T-MVIH59CAZTX8
title: orbit test affected selects tests/static-safety.test.mjs for an added runtime file
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-routing-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`selectAffected` (ops/test_affected.mjs) lists tests/static-safety.test.mjs when the changed paths include a runtime file (the `runtime` pattern: bin/, ops/, chain/, lib/, plugin/, claude/, codex/, zsh/, .githooks/, install.sh) that has no coverage-map row, such as a new ops module, by a rule beside BACKLOG_LINT rather than a map row; a project whose tree has no tests/static-safety.test.mjs selects nothing for it. A named case in tests/ops-test-affected.test.mjs passes `['ops/new_module.mjs']` with an empty map and asserts the test is listed; it fails on the code before the fix."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The rule's reach is decided with evidence and recorded in this task: either every changed runtime file selects tests/static-safety.test.mjs (static-safety scans every tracked source, so an edit to a mapped file can break it too), or only unmapped ones, with the test's local duration measured to justify the choice. A named case covers a mapped runtime file under the chosen rule, and a change touching only docs/ selects nothing new."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-2, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 636, cycle_minutes: 18, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`orbit test affected` (ops/test_affected.mjs `selectAffected`) selects tests from the coverage maps' rows per changed
file, plus a rule that adds tests/backlog-lint.test.mjs for any change under the backlog directory. A runtime file
with no map row (a new module) is reported as `unmapped` but selects no test, so tests/static-safety.test.mjs, which
scans every tracked source (`git ls-files`, tests/static-safety.test.mjs:11), never runs locally for it. Unit 4 of run
2026-10-21-3-routing-0-1 (NF-MVHPYZ7FAHYF, PR #556) added ops/ ledger code with two regex `exec` calls lacking a
safety-allow comment. Every local run passed, and CI's first attempt (run 39654423656) failed on static-safety;
the fix round was e460862. This is the same shape as T-MVHZZWJZPAE1 (tests/jev-retrieval.test.mjs, which reads every
tracked file) in stage affected-loop-2. That task fixes one whole-tree test by its trigger; this one adds the rule
for the static-safety scan.

Found by unit 4 of run 2026-10-21-3-routing-0-1, recorded in its unit-end `found` list (not minted there:
authorisation.mint none); minted at the program 2026-10-21-3 routing stage-end boundary under mint slot 7.

Root-cause hypothesis: `selectAffected` adds map dependents and specific reader rules but has no runtime-wide
static-safety rule (`ops/test_affected.mjs:35-55`). An empty-map call with `['ops/new_module.mjs']` should therefore
report it unmapped without selecting static-safety; a failing named regression would confirm this gap.

Confirmed before the fix: `node --test tests/ops-test-affected.test.mjs` passed 81 tests and failed the six new
positive static-safety cases. The empty-map call and CLI additions returned no tests, and mapped edits returned
only their existing dependents. The fix adds the runtime reader rule beside BACKLOG_LINT; the existing caller
filters absent guard files and preserves unmapped diagnostics. The installed reader gains it after `orbit update`.

Agent decision (2026-10-24, yolo): select static-safety for every changed runtime path, including mapped edits. Why: its source walk is independent of coverage rows, and a local `node --test tests/static-safety.test.mjs` run passed all 6 tests in 2.29 s wall time (2218 ms reported by Node), including ShellCheck and zsh checks. Alternatives: unmapped runtime paths only (rejected: mapped edits can introduce the same unsafe calls); a row per runtime file (rejected: the next new file would still have no row).
