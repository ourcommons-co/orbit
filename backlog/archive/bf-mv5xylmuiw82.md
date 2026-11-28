---
id: BF-MV5XYLMUIW82
title: A headless program supervisor exits when its turn ends, losing the waiter it backgrounded
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "chain/briefs/SUPERVISOR.md tells a headless supervisor that its session ends with its turn, so it waits in the foreground: `orbit chain run next $RUN --wait 9` (never 10, the tool's foreground maximum), never backgrounded, and never ends its turn while the run is live. A named test 'headless supervisor: waits in the foreground, at most nine minutes, and never ends its turn mid-run' in tests/batch-briefs.test.mjs pins those lines and fails on the parent commit; tests/operator-docs.test.mjs's pin of `--wait 10` is updated with it."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: the task body gains a paragraph starting 'Relaunch decision:' recording whether chain/program-start.mjs should also relaunch a supervisor whose process exits while its run is live (no `run-ended`, worker alive), with `claude -p --resume <session>` inside `limits.supervisor_usd`, or whether the brief alone is enough; the decision names the evidence from the adopting project's run log. If the relaunch is built, a test in tests/program.test.mjs drives `startMemberRun` with a stub `claude` that exits at once and asserts the relaunch and its budget; if not, the paragraph says what would change the answer. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: grep -qs '^Relaunch decision:' backlog/bf-mv5xylmuiw82.md backlog/archive/bf-mv5xylmuiw82.md
      expected_exit: 0
actuals: { run: 2026-10-15-1-survive-0-1, unit: 2, model: gpt-6.1-sol, pr: 357, cycle_minutes: 34, ci_attempts: 1, first_pass: true }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
A member run's supervisor backgrounded its wait and ended its turn; the headless `claude -p` process exited with
it. The program's next boundary logged `launch-failed: supervisor-exited` while the orphaned unit agent kept
working, and the playbook's one retry (`chain/playbook.mjs:42`, `'launch-failed': retry([2])`) recovered the
run. The adopting project's own supervisor brief now says "wait in the foreground, at most nine minutes" as a
workaround; Orbit's default brief does not.

The code as it is. `startMemberRun` (chain/program-start.mjs:123-128) launches the supervisor as a one-shot
`claude -p --session-id <uuid> --model <supervisorModel> --permission-mode bypassPermissions
--dangerously-skip-permissions --max-budget-usd <limits.supervisor_usd>` with `ORBIT_HEADLESS=1` and `CI=true`,
through `heldProcess` (chain/held-process.mjs:6-22: detached, stdio to `supervisor-<session>.log`, unref). Its
prompt is one line naming the brief (:125). Nothing re-prompts, resumes or watches it while the run is live; unit
agents get chain/claude-agent.mjs as a wrapper, the supervisor gets none. When its turn ends, the process ends.
The only check is after the fact: `reconcileRuns` (chain/program-runtime.mjs:53-111), called from
`boundaryProgram` (:259), finds a `run-started` whose `supervisor_pid` is dead, writes `supervisor-stop` with
reason `<ending>: supervisor-exited` (:91-95), lets the orphaned worker drain (:98) and then logs `run-ended`
(:107-109); chain/program-model.mjs:147 reads the code before the first `:`, so the playbook sees
`launch-failed`.

chain/briefs/SUPERVISOR.md says nothing about headless turns or backgrounding. Its loop (:47-50) is `orbit chain
run next $RUN --wait 10`, which "returns at once with anything to act on, or after ten minutes of `wait`"
(`--wait` takes 0-15 minutes, chain/run.mjs:873). Hypothesis for the mechanism: ten minutes is Claude Code's
foreground Bash maximum, so a `--wait 10` that returns at the limit times out in the tool, and a model that hits
that timeout backgrounds the next call and ends its turn. The brief's only "headless" line (:9) is about asking.
The brief cannot be extended, only replaced: a plan's `briefs.supervisor` (docs/BATCH.md:107,
chain/ready.mjs:152) or the project's `chain.briefs.supervisor` (docs/CONFIG.md:48) wins at
chain/program-start.mjs:125.

Expected: either the default supervisor brief carries the instruction (wait in the foreground, `--wait` at most
nine minutes, never background the wait, never end the turn while the run is live), or `program start` wraps
the supervisor so a headless supervisor cannot end its turn mid-run. The brief change is this task's required
criterion; the relaunch is its review item.

A sibling seen while reading is minted as DO-MV5Y9CQNO7TY: docs/PROGRAM.md:547 and :1089 (and
tests/ops-chain-watch.test.mjs:196, tests/ready.test.mjs:54) call the reason `launch-failed: supervisor gone`
while the code writes `supervisor-exited`.

Agent decision (2026-10-13, yolo): fix the default brief first and decide the relaunch as a review item. Why: the brief is where the adopting project's workaround proved itself, it costs no budget, and tests/batch-briefs.test.mjs already pins the brief's lines. Alternatives: build the relaunch wrapper only (rejected: a supervisor that ends its turn still loses its place in the loop, and each relaunch spends `supervisor_usd`); leave it to each project's brief override (rejected: the override replaces the whole brief, so every project would copy it).

Root-cause hypothesis (2026-10-15): `chain/program-start.mjs:123-129` starts a one-shot headless supervisor,
but `chain/briefs/SUPERVISOR.md:12` says to keep each turn short and its loop prescribes `--wait 10` without
prohibiting background waits. Ending that turn therefore exits the supervisor; `chain/program-runtime.mjs:72-98`
then records its death while leaving the worker to drain. The named regression test should fail against the
unchanged brief and pass once it prescribes foreground waits of at most nine minutes and keeps the headless
turn open. That verifies the missing instruction; the proposed tool-timeout trigger remains an inference,
not a measured cause of the reported exit.

Regression evidence: on the unchanged parent brief, `node --test --test-name-pattern='^headless supervisor:'
tests/batch-briefs.test.mjs` exited 1 on the missing headless-lifetime instruction. The full AC1 command
reported 40 passes and two expected failures (the named regression and the updated operator-docs wait pin).

Relaunch decision: keep the brief-only fix; do not add `claude -p --resume <session>` in `chain/program-start.mjs`
in this unit. The adopting project's 2026-10-12/13 run-log evidence reported in this task is a boundary's
`launch-failed: supervisor-exited` while its orphan worker remained alive, followed by the playbook's one
successful retry. That establishes the lost-supervisor failure, not that automatic resume is necessary after
the foreground-wait instruction. The source log is not in this checkout; this decision relies on the recorded
task evidence rather than claiming a fresh observation. The launcher currently budgets one invocation with
`limits.supervisor_usd`; adding a resume needs cumulative budget accounting and a single-owner lifecycle before
reconciliation publishes `supervisor-stop`. Reconsider if a run using this brief still records a premature
supervisor exit with no `run-ended` and a live worker; collect the supervisor log/tool status and test a bounded
resume within the remaining allowance before introducing it.

Agent decision (2026-10-15, yolo): keep the launcher unchanged and apply the foreground lifetime rule to the default brief and its current documentation. Why: the recorded exit is addressed at the missing instruction and the task explicitly makes relaunch a review item. Alternatives: add a resume wrapper now (rejected: no post-instruction recurrence is recorded and repeated invocations need shared budget and lifecycle ownership); retain project-only brief overrides (rejected: each replacement would have to rediscover and copy the same instruction).

Sibling search: the boundary session's equivalent headless lifetime gap is already BF-MV6M3S1L7B6R (unit 3);
the reason-string mismatch is already closed by DO-MV5Y9CQNO7TY (unit 1). No new out-of-scope work found.
