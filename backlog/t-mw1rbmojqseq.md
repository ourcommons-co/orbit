---
id: T-MW1RBMOJQSEQ
title: "Make orbit update safe to run unattended: mutual exclusion, crash recovery, health check and last-good"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [concurrency]
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Two concurrent updates serialise; a run start and update activation exclude each other; a kill after any phase is detected and resumed or reported by the next update; a failed health check returns the checkout and dependencies to last-good and reports it; `orbit update --rollback` does the same on request; local changes are still refused."
    check:
      command: "node --test tests/update-safety.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md describes the journal, health check and `--rollback`, and says what rollback cannot restore; AGENTS.md's recovery section names `--rollback`; changelog.d/t-mw1rbmojqseq.md supplies the release note for [Unreleased], as AGENTS.md requires."
    check:
      command: "grep -q 'orbit update --rollback' docs/OPS-MENU.md && grep -q 'orbit update --rollback' AGENTS.md && grep -q 'orbit update --rollback' changelog.d/t-mw1rbmojqseq.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1babf-d36f-7212-b4cd-15ab3e3fa9f4, usage: { input: 130833, cache_read: 4933760, output: 40549 }, context_pct: 68.1 }
---

`orbit update` was written for a person watching it. `updateChecked` (lib/adopt.mjs:281) pulls, may run `npm ci`, updates the plugin, rewrites Codex's global AGENTS.md and runs `adoptAll` over every project, in sequence, with no lock and no check for live work; a failure leaves it part-way. This task makes it safe to run with nobody there, and automatic UPDATE (T-MW1RBNUL8OPV) must not ship before it. Socrates: "the biggest risk is mistaking a freeze check for safe activation".

Required: (1) one update at a time; (2) mutual exclusion between update activation and run start, so a run never starts on a half-updated copy and a run's freeze (T-MW1RBNBKCUO5) cannot be missed by an update in flight; (3) a phase journal, so an interrupted update is seen and resumed or reported by the next one; (4) a post-update health check that exercises the real commands; (5) last-good recorded, `orbit update --rollback`, and an automatic return to it on a failed health check; (6) the docs state exactly what rollback restores (checkout, dependencies) and what it cannot (a plugin already refreshed, adopter files already written); (7) a press still works and names any live runs it would run under; (8) the refusal over local changes is kept; `--check` still writes nothing.

Tests that prove it: tests/update-safety.test.mjs drives `update` with a temporary HOME and scratch remote, with stub `claude` and `npm` on PATH: two concurrent updates; a run start racing activation; a kill after each phase then a rerun; a failing health check; rollback; local changes refused.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Only a freeze blocks an automatic UPDATE: not live runs, programs, drains or interactive sessions. Considered: unattended work blocks (agent's recommendation), any live agent blocks. This overrides the convention in RUNTIME_CHANGE_LAGS_INSTALLED_COPY that supervisors keep their code until the program ends; how a running supervisor stays safe is the next question.
- Operator decision (2026-11-04): A version that changes the guards themselves (hooks, yolo rules, the update path, freeze code) updates like any other; CI and soak are the bar. Considered: hold for one press (agent's recommendation, because an agent could otherwise loosen its own limits and have that go live with nobody looking), auto with a loud notice and longer soak. Consequence accepted: yolo rule 8's ban on agents running `orbit update` stays, but the operator's press no longer stands between a self-merged guard change and the machine; last-good rollback and the update notice are what remain.

Agent decision (2026-11-08, yolo): Report abandoned activation locks for operator inspection instead of stealing them. Why: git, npm or plugin children can outlive a killed updater, so owner death alone does not prove activation has stopped. Alternatives: PID-based lock stealing (rejected: surviving writers can overlap); age-based expiry (rejected: a slow live writer can still own the operation).

Agent decision (2026-11-08, yolo): Publish AC2's release note in changelog.d/t-mw1rbmojqseq.md and align its check with AGENTS.md. Why: repository rules require fragments and CI refuses direct Unreleased edits. Alternatives: edit CHANGELOG.md directly (rejected: prohibited by repository rules); compile all existing fragments with this feature (rejected: unrelated release bookkeeping and the new fragment would not be a base-side deletion).
