---
id: T-MWYZRP3KGANC
title: "Launch gate A: accept the cost cap and start the memory replay"
type: T
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on:
  - RS-MWYZRGNATMHE
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "This file carries an 'Operator decision (<date>): gate A cost cap accepted' line naming the cap in USD that docs/research/project-memory-outcome/gate-a.json registers, and the run gate-a.mjs started is recorded in docs/research/project-memory-outcome/gate-a.runs.json with at least one attempt. Review item: that the operator, not an agent, accepted the cap is reviewed in the pull request; the check proves the line and the record exist."
    check:
      command: "grep -Eq '^Operator decision \\([0-9-]+\\): gate A cost cap accepted' backlog/t-mwyzrp3kganc.md && test -s docs/research/project-memory-outcome/gate-a.runs.json"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.json }
    - { kind: doc, ref: docs/research/project-memory-outcome/gate-a.md }
  outputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.runs.json, ac: [AC1] }
    - { kind: doc, ref: backlog/t-mwyzrp3kganc.md, ac: [AC1] }
  effects:
    writes: [docs/research/project-memory-outcome/gate-a.runs.json, backlog/t-mwyzrp3kganc.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 227.353441, session: a616796d-68dc-4876-be85-849c694a87ce, usage: { input: 1538, cache_creation: 2954982, cache_read: 371340089, output: 805128 }, context_pct: 88.3 }
---

The operator's step of gate A: accept the cost cap RS-MWYZRGNATMHE registered and start the replay.

## Why

Gate A spends on model runs, at most 48, behind a cap set from one smoke run. Every spend in EN-MWYXU5YGEKC2 sits
behind an operator task, and this is gate A's.

## What

Read docs/research/project-memory-outcome/gate-a.md (the arms, run count, cap and resume rule). If the cap is
acceptable, record `Operator decision (<date>): gate A cost cap accepted, <cap> USD` in this file and start the run
with the command the registration names. If not, record the refusal and route RS-MWYZRPHTI99R; nothing else spends.

## Tests that prove it

The check of AC1: the decision line and a non-empty run record.

## Operator decision

Operator decision (2026-11-28): gate A cost cap accepted, 95.0976 USD. The operator's words, in the session that minted EN-MWYXU5YGEKC2, after being shown the cap, the 24 runs and the arm-A pilot: "accept both". `--check-registration` held (24 runs, all 11 altered copies refused). That session's own `--launch` was stopped about 2.5 minutes in, during its first Claude Code run and before any run record was written, because another session had started the same trial at 01:54:55 local; that other launch is the trial, and its run record closes this task. The stopped run's spend is not in the trial's cap accounting.

## Started (2026-11-28)

Gate A was launched at 14:54Z with the registration's `launch_command`, from a worktree on branch
`feat/t-mwyzrp3kganc-launch-gate-a`, as a detached process, so it runs on after the session that started it. Its
first run finished: F1/T-MW4MLKS2QLZX, Claude Code, arm A, repeat 1: exit 0, 28.2 minutes, USD 4.5367, target
failure not repeated. The pull request that carries this commits that first snapshot of
docs/research/project-memory-outcome/gate-a.runs.json, which is AC1's evidence.

**This task stays open until the trial ends**, by finishing, at the cap or at a second throttle (the
registration's resume rule). RS-MWYZRPHTI99R scores every registered run, so it must not start on a trial still
running; the drain holds it while this task is open. When gate-a.runs.json's `status` is no longer `running`,
commit the final record from that worktree and close this task (`ops/backlog_cli.mjs done T-MWYZRP3KGANC`); the
drain then launches RS-MWYZRPHTI99R. A throttle stop is resumed once with `gate-a.mjs --resume`, from the same
worktree, as the registration says.

## Ended (2026-11-28)

The trial ended with status `complete`, USD 73.3531 spent of the 95.0976 cap, no resumes. Of the 24
registered runs, 21 ran and 3 were not run by the registration's pilot rule (stopped cells:
F1/claude). The final docs/research/project-memory-outcome/gate-a.runs.json
is committed with the close of this task. Scoring the runs and applying the pass rule is RS-MWYZRPHTI99R's.
