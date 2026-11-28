---
id: T-MWLNU11QVDX4
title: Refuse an open feature, bugfix, refactor or hook task minted without a spec block where the project requires one
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With backlog.requireSpec true, `backlog lint` on a fixture backlog fails, naming the file and `spec_missing`, for an open feature task that has no spec block and was created on or after the rollout date this change sets; it passes for the same task created before that date, for the same task once DONE, for a docs task, and for every case when requireSpec is false or unset. tests/backlog-lint.test.mjs holds each as a named case, and the first fails on the code before the fix."
    check:
      command: "grep -q 'lint refuses an open feature task created on or after the spec rollout date with no spec block' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs tests/backlog-spec.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The found-work step every yolo session and BATCH unit is given (FOUND_WORK_STEP in plugin/lib/autonomy.mjs and step 5 of chain/briefs/AGENT.md) tells the agent to set the kind with `<backlog cli> kind <id> <kind>` and fill the spec block it writes, and to run `<backlog cli> ready <id>` before committing the new task. tests/yolo-briefs.test.mjs pins the words in both places."
    check:
      command: "node --test tests/yolo-briefs.test.mjs && grep -q 'spec block' chain/briefs/AGENT.md && grep -q 'spec block' plugin/lib/autonomy.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: ops/task-spec.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: chain/briefs/AGENT.md }
  outputs:
    - { kind: interface, ref: "backlog lint's spec_missing refusal under backlog.requireSpec", ac: [AC1] }
    - { kind: doc, ref: "the found-work step in plugin/lib/autonomy.mjs and chain/briefs/AGENT.md", ac: [AC2] }
  effects:
    writes: ["ops/backlog_cli.mjs", "ops/task-spec.mjs", "plugin/lib/autonomy.mjs", "chain/briefs/AGENT.md", "docs/TEMPLATES.md", "tests/backlog-lint.test.mjs", "tests/backlog-spec.test.mjs", "tests/yolo-briefs.test.mjs"]
    changes: [backlog-schema, chain-brief]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21cd2-5426-7bb0-9408-47cba54a7755, usage: { input: 71562, cache_read: 1428352, output: 8192 }, context_pct: 18.2 }
---

## Review note (2026-11-27, at the operator's request before the first Morse grant)

One check changed. AC1 ran tests/backlog-lint.test.mjs and tests/backlog-spec.test.mjs whole, and both pass
today, though lint does not yet refuse a task with no spec block (only dispatch does, through readiness). So the
check passed with nothing done. Its text asks for named cases in tests/backlog-lint.test.mjs, the first failing on
the code before the fix; it now requires that first case by name, 'lint refuses an open feature task created on or after the spec rollout date with no spec block',
and still runs both files. It fails today. Name the other cases as the text lists them.

## What is wrong

Orbit's own config sets `backlog.requireSpec: true`, so `backlog ready`, `orbit drain` and Morse's schedule refuse an
open feature, bugfix, refactor or hook task with no `spec:` block (`spec_missing`, ops/task-spec.mjs:119-125). Nothing
refuses the task when it is minted. `backlog lint` fails a block of the wrong shape but passes a task with no block at
all, so the pull request that mints it goes green and the task lands on `main` in a state no unattended launcher will
start.

Observed 2026-11-18 in drain EN-MWK1WQUCI4XH ("Morse finalisation"): two of its own agents minted found work as
feature tasks without a block, EN-MWL92PYHU6X2 and T-MWLME9Q0TN9F (`origin: { by: agent, via: drain }`). The drain then
reported both `blocked` with `a feature task has no spec block; required by backlog.requireSpec`. The loop makes no
model call, so nothing in it can write the block, and both waited for the operator: an unattended drain stalled on
tasks it had created itself.

How the block is skipped today:

- `backlog kind <id> <kind>` writes the starter block under `backlog.specBlock: starter` (ops/backlog_cli.mjs:780),
  and lint then fails its `unfilled` placeholders. An agent that writes `kind: feature` into the frontmatter by hand
  never runs it, so no starter appears and lint has nothing to fail.
- The found-work step agents are given does not mention the block or `backlog ready`: `FOUND_WORK_STEP`
  (plugin/lib/autonomy.mjs:25) and step 5 of chain/briefs/AGENT.md say to fill in summary, criteria with checks,
  tests and points. Only the mint skill (step 6) asks for it, and an execution session minting found work is told
  not to open a MINT session.

## Root-cause hypothesis

The requirement is enforced at dispatch only, after the minting agent and its context are gone. Enforcing it in lint,
which the minting pull request already runs, puts the refusal where the agent that knows the scope can still fix it.
Confirming evidence: on the code before the fix, the AC1 fixture (an open feature task, no block, requireSpec true)
passes `backlog lint` and fails `backlog ready`.

A blanket lint rule cannot ship: 88 open tasks of these four kinds on `main` have no block today (counted 2026-11-18;
most predate T-MWIJUHJ8YQ76, the switch-on). So the rule needs a rollout date, read from the task's `created`, as
decision lines already have (`DECISION_ROLLOUT`, plugin/lib/yolo-decisions.mjs). Tasks created before it keep today's
behaviour: held at dispatch, not failed in lint.

## How

Follow templates/kinds/bugfix.md. Reproduce with the AC1 fixture first. Keep `specVerdict` the one judge of what
`spec_missing` means; lint should ask it, not restate the kinds. Keep adopters unaffected: `requireSpec` is off by
default, and with it off or unset lint says nothing new. Change one section of chain/briefs/AGENT.md only (step 5), as
AGENTS.md requires for brief changes. Say in docs/TEMPLATES.md, "The typed spec block", that lint now fails a missing
block for tasks created from the rollout date.

Agent decision (2026-11-18, yolo): scope the fix to a lint refusal for tasks created from a rollout date, plus the found-work wording. Why: lint runs in the minting pull request, where the agent that knows the scope can still write the block, and 88 older open tasks have none. Alternatives: fail lint for every open task with no block (rejected: it turns main's backlog lint red on 88 existing tasks); have the drain loop write a starter block itself (rejected: the loop makes no model call, and an unfilled starter is still refused).

Not in scope: backfilling the 88 older tasks, and having the drain write a block itself.

## Tests that prove it

- tests/backlog-lint.test.mjs: the named cases in AC1, each on a temporary backlog with its own `.orbit/config.json`:
  new open feature with no block and requireSpec true (fails, names the file); the same created before the rollout
  date (passes); the same DONE (passes); a docs task (passes); requireSpec false and unset (pass).
- tests/backlog-spec.test.mjs: lint's verdict and `specVerdict`'s `spec_missing` agree on the same row, so the two
  cannot drift.
- tests/yolo-briefs.test.mjs: the found-work words in AC2, in both the yolo rules text and the agent brief.

## Checks

AC1's check passes before the fix: it names the existing test files, and the cases it promises are written with the
fix. The reviewer confirms the named cases exist and that the first fails on the parent commit. AC2's check fails
today: neither file says `spec block`.

## Related

T-MWIJUGE5CQQE (the starter block `backlog kind` writes), T-MWIJUHJ8YQ76 (requireSpec switched on), T-MW4MLL4CUE1K
(the typed spec block). None must land first.

## Reproduction and cause (2026-11-27)

Before the fix, `node --test --test-name-pattern='lint refuses an open feature task created on or after the spec rollout date with no spec block' tests/backlog-lint.test.mjs` failed: lint exited 0 (`ok: 1 task file(s) under backlog`) instead of 1 on the isolated requireSpec fixture.
Root-cause hypothesis: ops/backlog_cli.mjs:362 checks only specErrors (shape), which permits an absent block; specVerdict already supplies spec_missing but lint never consults it. A date-gated call to that judge should make the reproduction fail lint while leaving older tasks and optional-spec projects unchanged. The regression matrix confirms or refutes that hypothesis.

Agent decision (2026-11-27, yolo): set the lint spec rollout date to 2026-11-27, the implementation date. Why: tasks minted from this change must supply a spec while older tasks retain their exemption. Alternatives: use the earlier report date (rejected: would retroactively reject tasks minted before enforcement existed); use a future date (rejected: would leave new unattended mints unprotected until then).

## Fix and local evidence

Lint now asks specVerdict for spec_missing under requireSpec only for tasks created from 2026-11-27. The required regression failed before the runtime change and passes after it; AC1's exact check passes (111 tests), including isolated true/false/unset configurations, pre-rollout, DONE and docs cases. AC2's exact check passes (13 tests), pinning kind, spec block and ready before committing in both found-work steps. The four required kinds agree with specVerdict on the same rows. The rollout gate addresses the confirmed missing call without changing readiness or backfilling older tasks.

Sibling search: specErrors/spec_missing callers and nearby found-work instructions show no additional in-scope enforcement gap. Lesson: none; the invariant is captured in regression tests. Proposed closure remains conditional on final-head ci-ok; AC3 is intentionally unmarked locally.
