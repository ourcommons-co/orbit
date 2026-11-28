---
id: T-MVQ6BKJCKOCW
title: PTY cleanup should ignore unrelated process churn when no owned session survives
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled unrelated process churn while every registered PTY session is absent does not exhaust end_sessions teardown; the named regression fails on the parent and passes after the fix. Preserve the owned-child fork-race protection.
    check:
      command: "grep -q 'PTY ownership ignores unrelated process churn' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY ownership ignores unrelated process churn' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: A live owned writer is still terminated and proven absent, ownership query failures refuse cleanup, an unrelated live sentinel stays alive, and a child forked by an owned exiting process cannot escape the proof. Keep the real PTY cleanup regressions passing.
    check:
      command: "grep -q 'PTY ownership preserves owned fork races' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head ci-ok passes; record its run and head SHA in the PR body.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a17bf9-3599-7600-b016-6c6480b41a8e, usage: { input: 80684, cache_read: 3157760, output: 21290 } }
---

Found during BF-MVNNIB5CODSV's affected-test run on 2026-10-27. Twelve existing Ops UI tests
failed in their after-hook with `owned PTY processes survived teardown: []`, from
`tests/helpers/open_view_processes.py:71`; no program-claim regression failed. The first run had 1089
cases: 1076 passed, these twelve cleanup failures, and one separately corrected dispatch-help assertion.
The failing cases included MEMORY topics, NOT LANDED, TOKENS, LOAD and worktree-picker refresh.

Hypothesis to confirm: `members` marks `raced` whenever any same-user non-zombie process disappears
between ps and getsid, before it can establish that the process belongs to a registered session.
`end_sessions` then refuses to accept an empty owned set until one global scan has no such races. Activity
in unrelated sessions can therefore exhaust its five-second deadline while every owned PTY is absent.
The snapshot-row zombie check addresses one cause but not unrelated live process churn.

Reproduce with a deterministic fixture before changing the helper. Capture the parent failure; do not
merely increase deadlines or ignore all races, because an owned parent may fork a writer during the scan.
Scope this fix to the ownership proof and its fixtures, preserving failed-query refusal and teardown safety.
Do not change production program holds or dispatch.

Related: BF-MVOOB8PGIOLP adds ownership to a different menu fixture; BF-MVGE7RU9ONX8 and T-MVI1H7UM0BMM
cover PID reuse. None owns this same-user process-churn case. No dependency on BF-MVNNIB5CODSV is needed.

## Tests that prove it

Add the named cases beside the existing noSurvivors and PTY teardown tests in tests/ops-ui.test.mjs.
Use recorded PTY session identities and an unrelated sentinel, with controlled enumeration/get-session
races. Assert an empty owned set can complete despite unrelated churn, an owned fork cannot survive,
and an unreadable process table never permits scratch deletion. Keep test resources in temporary HOME
and scratch directories. Run the bugfix reproduction and routed design-map procedure before implementing.

## Reproduction and root cause

Parent: `4dae5f19c55e27a7ffb6d175e91ecf47d4b8e587`. Before changing the helper,
`node --test --test-name-pattern='PTY ownership ignores unrelated process churn' tests/ops-ui.test.mjs`
failed (one test, exit 1) at `tests/helpers/open_view_processes.py:71` with
`owned PTY processes survived teardown: []`. The fixture records and reaps a real PTY session,
then makes an unrelated process exit between every enumeration and `getsid`, alongside a live
unrelated sentinel in that process group. A logical clock exhausts the existing deadline deterministically.

Root-cause hypothesis, recorded before the fix: `members` treats every live-row ESRCH as potentially
owned (`open_view_processes.py:56`), so `end_sessions` requires unrelated processes to stop churning.
The parent reproduction confirms that empty ownership still times out. Resolve disappearing rows
through a surviving member of their snapshot process group: all members of one group share a session.
Only a group proven unrelated may clear its race; owned or unclassified groups must still force a
rescan, because an exiting member could fork a writer. Refutation would be an escaped owned fork,
a signalled sentinel, or cleanup after a failed ownership query.

## Resolution

`snapshot` now records process groups. `members` classifies each group through surviving peers whose
current group still matches the snapshot, then resolves vanished rows after all peers have been read.
Only groups proven outside the recorded sessions can clear a race. Owned, unclassified, and moved-group
rows retain conservative retry behavior. Query failures still propagate; teardown deadlines and
production program holds/dispatch are unchanged.

The new named tests cover the reproduced unrelated churn, an exiting owned PTY parent that forks a
writer into a separate group, sentinel survival, and scratch preservation for process-table, session,
and group query failures. Sibling search covered the shared open-view/program fixture callers and
PTY drivers: they use this same helper; no independent copy of the faulty race predicate was found.

Agent decision (2026-10-27, yolo): Resolve unrelated exits using surviving snapshot-group peers and retain retries for unclassified groups. Why: this narrows the ownership proof without weakening fork containment. Alternatives: extend the teardown deadline (rejected: unrelated churn can continue indefinitely); ignore every lookup race (rejected: an owned parent can fork a writer after enumeration).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then one per domain; all used the assigned session ID and `--hybrid --rerank`):
- project: What broke when PTY fixture process ownership teardown in open_view_processes.py changed?
- testing-and-verification: Prefer deterministic process race fixtures and negative controls over timing sleeps when verifying teardown ownership
- code-design-and-refactoring: Prefer a small ownership proof change over widening cleanup deadlines when unrelated process churn prevents teardown
- reliability-and-operations: Prefer proven process ownership and fail closed on unreadable queries when terminating writers before deleting scratch directories

All four searches exited 1 before returning results: the configured `.venv-embeddings/bin/python`
interpreter was missing. Consultation was unavailable, not a successful search; no entries were read.

Lesson: none. The violated invariant is captured in regression tests.

## Validation

AC1's exact command passes. All 271 cases in the five files listed by `orbit test affected` pass:
backlog lint, Ops UI, open-view teardown, program PTY teardown, and review inventory. The owned-fork
test also fails against an isolated mutation that ignores all races, confirming the negative control.
AC2 is verified by that full Ops UI run; its standalone criterion command is also run before handoff.
AC3 remains pending final-head `ci-ok` evidence in the PR body; no local full-suite run or suite-green mark.
