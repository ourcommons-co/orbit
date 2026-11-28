---
id: T-MW1RBNBKCUO5
title: Hold a freeze for UPDATE while a run, program or drain is live
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [concurrency]
points: 3
depends_on: [T-MW1RBMY14U4T, T-MW1RBMOJQSEQ]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "During a run or program an `update` freeze exists and an automatic update refuses naming it. It releases at the end, stays while any worker of the group lives, and lapses when the group is dead. `pull` is not frozen by it."
    check:
      command: "node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md says runs hold an update freeze for their life."
    check:
      command: "grep -q 'update. freeze' docs/PROGRAM.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1bb22-a439-7f80-954c-a01270cef8d1, usage: { input: 134911, cache_read: 5507968, output: 25799 }, context_pct: 63.6 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: freezes protect live BATCH runs and drains, plus any still-running program commands; retirement does not make live legacy workers safe to update underneath.

A running supervisor reads the installed copy live, and RUNTIME_CHANGE_LAGS_INSTALLED_COPY records that a program keeps its code until it ends. With only freezes blocking UPDATE, each run, program and drain holds an `update` freeze for its life, taken under the exclusion from T-MW1RBMOJQSEQ so no start races an update.

The holder must cover the supervisor as well as its workers (Socrates): a worker that outlives its supervisor still holds, and a dead group releases. A boundary hook lets a continuous drain release between tasks; T-MW1M7LR0RHTS decides when, since a drain could otherwise hold updates off indefinitely, and the long-block notice is the backstop. The freeze never covers `pull`: launch.lock serialises that.

Tests that prove it: tests/run-update-freeze.test.mjs on the chain's dry agent (chain/dry-agent.mjs) with a temporary HOME: the freeze exists during a run and is gone after; killed supervisor with a live worker; all dead; a start racing an update.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Runs hold a freeze while live: a run, program or drain takes a freeze tied to its own life, and an automatic UPDATE waits for it. Considered: versioned installs with an atomic swap (agent's recommendation; biggest piece, changes the installed copy's layout), accept the risk. Known cost: a continuous drain could hold updates off, so the long-block notice applies.
- Operator decision (2026-11-04): Only a freeze blocks an automatic UPDATE: not live runs, programs, drains or interactive sessions. Considered: unattended work blocks (agent's recommendation), any live agent blocks. This overrides the convention in RUNTIME_CHANGE_LAGS_INSTALLED_COPY that supervisors keep their code until the program ends; how a running supervisor stays safe is the next question.

Agent decision (2026-11-08, yolo): Register supervisor PID freezes and separate detached worker-group freezes under the existing activation gate. Why: existing launch sites detach workers into independent groups, which can outlive their supervisor. Alternatives: one supervisor PID freeze (rejected: loses protection on supervisor death); one shared process group for all workers (rejected: changes existing cancellation and session isolation contracts).
