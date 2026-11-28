---
id: EN-MV3G8P5G3HS2
title: Record fixed program scope and add the intake report
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The final stage report gains an intake section listing minted-not-admitted, found-held, operator-minted, claimed-blocking-but-rejected (with the reason) and critical tasks, each with its id and title (docs/research/program-intake-policy.md, \"The intake report (proposed format)\")."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A new program file defaults `limits.unattended_mints` to the grant's maximum (batches/PROGRAM-GRANT.md), not 0."
    check:
      command: "node --test tests/program.test.mjs tests/program-spec.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's first paragraph and chain/briefs/PROGRAM.md state fixed scope: a program runs its planned tasks plus blockers admitted under EN-MV3G8PEKU47S, and nothing else; operator mints are never admitted mid-program. The spec example stops showing `unattended_mints: 0`."
    check:
      command: "grep -q 'fixed scope' docs/PROGRAM.md && grep -q 'fixed scope' chain/briefs/PROGRAM.md && ! grep -q 'unattended_mints: 0' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 9, model: gpt-6.1-sol, pr: 239, cycle_minutes: 46, ci_attempts: 1, first_pass: true }
---

RS-MUY1I433APG6 recommended "fixed scope with an intake report" (docs/research/program-intake-policy.md) and left the
choice to the operator. Neither docs/PROGRAM.md nor chain/briefs/PROGRAM.md records a decision. Separately, the spec's
example shows `unattended_mints: 0`, so a new program can quietly mint nothing.

Operator decision (2026-10-11) on program intake: operators mint freely at any time, whatever the phase. Agent mints
during a phase must never be lost, and must not interrupt hands-free execution unless they genuinely block the plan.
Recorded as Option A (fixed scope) plus an evidence-gated admission path for genuine blockers (EN-MV3G8PEKU47S). Not
Option B.

Agent decision (2026-10-11, yolo): kind feature, 3 points. Why: the draft said "docs + feature, 2-3 pts", a task takes
one kind, the report and the default are code, and the phased plan counts it as 3. Alternatives: kind docs (rejected:
the intake report is new behaviour).

Source: draft D5a of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-13, yolo): derive final intake from landed task provenance, member/program events and an init-time backlog baseline, and default omitted mint limits from the checked project's grant ceiling. Why: this uses the existing report export and records unknown legacy facts explicitly without changing dispatch policy. Alternatives: infer operator mints from creation dates (rejected: date-only timestamps cannot order same-day mints); let the boundary write every category manually (rejected: replay and recovery can lose held work or ledger provenance).
