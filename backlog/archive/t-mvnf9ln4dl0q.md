---
id: T-MVNF9LN4DL0Q
title: "Guard that every test child environment is built by a helper, not inherited (R1)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/env-isolation.test.mjs statically checks every file under tests/: a child process environment is built by one helper that starts from an allow-list and strips CHAIN_*, ORBIT_*, NO_COLOR, CHAIN_PROVIDER and CI, never by spreading process.env; the guard fails on the parent commit (25 files spread process.env) and passes after they are converted or explicitly allow-listed with a reason."
    check:
      command: "test -f tests/env-isolation.test.mjs && node --test tests/env-isolation.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "BF-MVKGNJKJHR6O's case passes with ORBIT_MAIN and ORBIT_BASE exported by the caller: ORBIT_MAIN=\"$PWD\" ORBIT_BASE=main node --test --test-name-pattern='stranded tasks: every task file' tests/ops-ui.test.mjs."
    check:
      command: "ORBIT_MAIN=\"$PWD\" ORBIT_BASE=main node --test --test-name-pattern='stranded tasks: every task file' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 10.075676, session: 3890e790-2da5-4c83-8472-d5d04e14c106, usage: { input: 1636, cache_creation: 198781, cache_read: 8225582, output: 80546 } }
---

Rule R1 and recommendation F1 of docs/research/test-reliability.md (RS-MV6CIQ15LUIL, #689): 12 recorded failures came from an inherited environment, and 25 test files spread `process.env` into children today. This guard closes BF-MVKGNJKJHR6O (the stranded-tasks fixture inheriting ORBIT_MAIN and ORBIT_BASE), which six units of program 2026-10-23-1 worked around. The report orders it second by records prevented (13).

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 21.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Investigation (2026-10-30)

Parent `0d042f01` (merge of #927). BF-MVKGNJKJHR6O's own case already passes there (its fixture fix landed, archived
row): `ORBIT_MAIN="$PWD" ORBIT_BASE=main node --test --test-name-pattern='stranded tasks: every task file' tests/ops-ui.test.mjs`
runs 4 tests, 0 failures. What the parent lacks is the rule. The guard written first and run against the unchanged
tree, `node --test tests/env-isolation.test.mjs`, failed its walk with 148 inheriting lines in 60 files (the report
counted 25 files for one form, `...process.env`; the rule also reads `env: process.env`, a default parameter, a copy
through Object.entries, Object.assign or structuredClone, and the Python `**os.environ`).

Root cause: no shared helper existed that a child's environment had to come from. `withoutOrbitEnv` and `chainEnv`
each started from a full copy of `process.env` and removed one family, so every other site spread `process.env`
itself, and each launcher variable reached children until a failure named it (the twelve R1 rows). The fix is one
helper that starts from an allow-list, `tests/helpers/hermetic-env.mjs` (`hermeticEnv(extra)`), with `chainEnv` and
`withoutOrbitEnv` built on it, every site converted, and the static rule holding the line. Evidence: the guard
fails on the parent and passes after the conversion; every converted test file was run with `node --test`.

Two fixtures relied on inheritance beyond the blocked families and changed shape: tests/helpers/pgrep-fixture.mjs
bakes the real pgrep path and the error switch into its script (its `inEnv` route put `PGREP_REAL` on
`process.env` for a probe built from the default environment), and the files whose parent sets fixture facts for
children (tests/ops-ui.test.mjs, tests/ops-worktrees.test.mjs, tests/ops-tooling.test.mjs, tests/memory-inbox-add.test.mjs)
pass them through one file-level `childEnv(extra)` wrapper.

Agent decision (2026-10-30, yolo): keep NODE_OPTIONS and ORBIT_BACKLOG_READ_TEST in the allow-list, as the one ORBIT_ name, pinned by a test. Why: the suite's read audit (tests/helpers/backlog-read-audit.mjs) follows a test into its Node children on exactly those two, and they are the suite's own values, never a launcher's. Alternatives: strip them with the rest of ORBIT_* (rejected: the audit would silently stop reaching children, weakening a guard); have the audit re-add itself in its spawn wrapper (rejected: that wrapper deliberately drops the preload from a sanitised child).
Agent decision (2026-10-30, yolo): an allow-list of exact names, with GIT_* and fixture switches passed explicitly or baked into fixture scripts. Why: a GIT_ prefix would inherit the operator's identity variables, the class R1 closes, and a per-call `keep` option is a second inheritance path the static rule cannot read. Alternatives: GIT_ prefix in the allow-list (rejected: inherited identity); `hermeticEnv(extra, { keep })` (rejected: unreadable by the rule).
Agent decision (2026-10-30, yolo): a file-level `childEnv` wrapper where a file's parent process sets fixture facts for its children. Why: hermeticEnv cannot tell a test's own ORBIT_BASE from a launcher's, and repeating the facts at twenty sites invites drift. Alternatives: read the facts back from process.env in the helper (rejected: indistinguishable from the launcher's); repeat them per site (rejected: drift).

Siblings: every site is converted or allow-listed in this change; the rule leaves nothing of the pattern to list as
found work. A spawn with no `env` option at all inherits everything by Node's default and is outside this rule.

CI round 1 (run 40940146265, head 68be41d6): shard 1 failed 32 memory-inbox-add cases with exit 3 (the memory
folder's git init could not commit). Cause: that file's two CLI runners built their environment from
`withoutOrbitEnv()`, which used to start from the whole `process.env` and so carried the file's own
`GIT_CONFIG_GLOBAL`; from `hermeticEnv()` it no longer does, and the Ubuntu runner has no fallback identity (macOS
derives one, so the case passed locally). Fix: both runners go through the file's `childEnv`. Shard 2 and macOS
failed only the R4 clock guard on tests/mirror-adapter.test.mjs:404, a file #928 landed on main after this branch
was cut, with its own ci-ok run predating #927's guard: main is red at 3d97b906. Carried here by merging
origin/main and dropping that elapsed-time ceiling (the case already proves the bound through the SIGKILL and
`interrupted` assertions).
Agent decision (2026-10-30, yolo): fix main's R4 violation in this pull request rather than wait. Why: ci-ok is required and main is red, so no pull request lands until the line is fixed, and dropping the ceiling is the conversion R4 asks for. Alternatives: a clock-allow comment (rejected: the bound coordinates nothing the other assertions do not prove); a separate fix pull request first (rejected: one more CI run for a one-line change already needed here).
