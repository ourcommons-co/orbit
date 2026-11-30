---
id: CH-MW3VR7PCL575
title: Remove the orbit chain program write commands once the retirement tasks land, keeping program records readable and BATCH unchanged
type: CH
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - DO-MW3FCBP1DSB8
  - EN-MW3FCB8KN4CU
  - EN-MW3FCC6X1U3C
  - EN-MW3FCCLJ9KX4
  - EN-MW3FCD1KVUZ4
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`orbit chain program` no longer starts or advances a program: the verbs that plan, start, supervise or change one (`ready`, `supervise`, `init`, `next`, `chain`, `rebase`, `intervene`, `ask` and the rest; the task's first step lists them from chain/program.mjs's dispatcher, and each is removed or refuses naming docs/research/drain-vs-program.md and `orbit drain`). The read verbs (`status`, `report`, `log`) still work on a fixture retired program. tests/program-commands-retired.test.mjs drives the command as a child process for each verb, both ways."
    check:
      command: "test -f tests/program-commands-retired.test.mjs && node --test tests/program-commands-retired.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: behaviour-test
    text: "The removal refuses to take effect over an unfinished program: a repository whose `<state>/programs/` holds a non-terminal program can still stop it (the one write verb kept for that case, until none is left), and the test covers it. BATCH is unchanged: tests/run.test.mjs and tests/start.test.mjs pass without edits to what they assert, and a standalone `orbit chain run` still starts. Ops Program status, Run history, `orbit status` and `ops/program_record.mjs` still read the records, and tests/program-records.test.mjs (EN-MW3FCD1KVUZ4) passes unchanged."
    check:
      command: "test -f tests/program-commands-retired.test.mjs && grep -q 'an unfinished program can still be stopped' tests/program-commands-retired.test.mjs && git diff --quiet origin/main -- tests/run.test.mjs tests/start.test.mjs tests/program-records.test.mjs && node --test tests/program-commands-retired.test.mjs tests/run.test.mjs tests/start.test.mjs tests/program-records.test.mjs tests/ops-program-watch.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: docs-updated
    text: "docs/PROGRAM.md's notice, docs/BATCH.md, docs/AGENT-REFERENCE.md, bin/orbit's usage and lib/operator-help.mjs say which program verbs remain. changelog.d/ch-mw3vr7pcl575.md says what the next `orbit update` removes, that an adopting project needs its own `drain.grant` to use `orbit drain` instead, and that it has no opt-out beyond staying on an earlier commit. Modules no reader imports any more are deleted; modules a reader still needs stay."
    check:
      command: "grep -q 'orbit drain' docs/BATCH.md && grep -q 'drain.grant' changelog.d/ch-mw3vr7pcl575.md && grep -q 'drain-vs-program' chain/program.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: chain/program.mjs }
    - { kind: path, ref: ops/program_watch.mjs }
    - { kind: path, ref: lib/activation-entry.mjs }
    - { kind: doc, ref: docs/research/drain-vs-program.md }
    - { kind: fixture, ref: tests/helpers/program-test-fixture.mjs }
  outputs:
    - { kind: interface, ref: "orbit chain program <verb>", ac: [AC1, AC2] }
    - { kind: path, ref: tests/program-commands-retired.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/PROGRAM.md, ac: [AC3] }
  effects:
    writes: [chain/program.mjs, lib/activation-entry.mjs, ops/program_watch.mjs, bin/orbit, lib/operator-help.mjs, tests/program-commands-retired.test.mjs, tests/ops-program-watch.test.mjs, docs/PROGRAM.md, docs/BATCH.md, docs/AGENT-REFERENCE.md, changelog.d/ch-mw3vr7pcl575.md]
    changes: [cli-surface, ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at 086665a8)

Still wanted. Four of the five tasks in `depends_on` are DONE. The verbs are in chain/program.mjs's dispatcher
(about lines 736-812): ready, supervise, boundary, settle, wake, mint-slot, check, verify-intake, ask, chain, queue,
init, intervene, log, next, rebase, report, status and stop. There is no `veto`, so AC1 no longer names it, and
`stop` is the one write verb kept (AC2), so AC1 no longer lists it among the removed.

**The fifth edge, EN-MW3FCC6X1U3C, is kept, for a different reason.** That task no longer moves the study to
drains: on 2026-11-27 the operator re-pointed it to a task-id cohort read at headless dispatch. It still requires
`orbit design-map study ... --program` to behave as before, and the study's program readers live in chain/
(chain/program_brief.mjs, chain/run.mjs). This task deletes modules no reader imports, so it lands after the study
task, when it can see what the study still reads. The operator's words below name these five tasks.

What the text below misses:

- ops/program_watch.mjs prints hints that name `wake` and `queue resume`, and tests/ops-program-watch.test.mjs
  asserts them. lib/activation-entry.mjs lists the write verbs. docs/BATCH.md still mentions "New program".

Agent decision (2026-11-27, yolo): `stop` is the only write verb kept; a watch hint that names a removed verb is reworded to say programs are retired and to name `stop`, and the watch test's assertions for those hints change with it. Why: AC2 keeps exactly one write verb, and a hint that names a command which now refuses would mislead. Alternatives: keep `wake` and `queue resume` too (rejected: AC2 says one verb); leave the hints (rejected: they would name refused commands).

So tests/ops-program-watch.test.mjs may change where it asserts those hints; tests/run.test.mjs,
tests/start.test.mjs and tests/program-records.test.mjs must not, and AC2's check now proves that with
`git diff --quiet`. AC2 used to pass with nothing done: Node skips a test file that does not exist, so the check
ran only the existing files. Both checks now require the new test file first. AC3 used to grep CHANGELOG.md, which
already matched; the entry is a fragment, changelog.d/ch-mw3vr7pcl575.md, which must name `drain.grant`.

T-MW2BQAE134OL (a program boundary's settle) becomes moot when this lands, and is routed as a close candidate.
`bin/orbit` is on the Router's medium severity list and the task removes commands an adopting project may still
use, hence `consequence: high` and `complexity: consequential`. Files this task creates:
tests/program-commands-retired.test.mjs and the fragment.

Programs retire (docs/research/drain-vs-program.md, Decision), and the operator has now said the commands can go too. This task removes the commands that start or advance a program, once the five retirement tasks have landed and nothing depends on them.

Operator decision (2026-11-06): "We can remove the commands too once all these tasks land or at another safe time."

Agent decision (2026-11-06, yolo): "the commands" means the verbs of `orbit chain program` that plan, start or change a program; the read verbs and BATCH stay. Why: BATCH has its own grant and live run tiles and stands alone without programs, and retiring programs said nothing about it, while the read verbs serve the records the operator chose to keep for Einstein; this is also the easier choice to undo. Alternatives: remove BATCH as well (rejected: no decision retires it, and `orbit chain run` is what a standalone batch uses); remove every program verb and module at once (rejected: Ops Program status, `orbit status` and the Einstein records still read through them, against the operator's decision of 2026-11-04 to keep those logs and reports).

Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work.

**A safe time.** Dispatch this only when every task in depends_on is DONE and `orbit status` lists no unfinished program. A project that adopted Orbit may still run programs of its own, and this reaches it at its next `orbit update`, so the changelog line has to say so plainly.

**Size.** chain/run.mjs alone mentions programs on over a hundred lines, because a BATCH run can be a program's member. Leave that reading in place unless a line is plainly dead: this task removes the command surface, and thinning the engine is not its job. If it turns out to need more than the points allow, land the verbs and mint the rest.

Tests that prove it: tests/program-commands-retired.test.mjs (new, child process per verb over tests/helpers/program-test-fixture.mjs), with the existing BATCH and program-watch suites unchanged.


## Outcome (2026-11-30)

WONTFIX: PROGRAM is retired. chain/program.mjs and ops/program_watch.mjs are absent at HEAD; #34 removed the remaining PROGRAM subsystem. This cleanup has no surviving runtime target.
