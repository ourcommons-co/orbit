---
id: T-MW63KVBA41KD
title: Replace duplicated harness prose after pack preservation and delivery acceptance
type: T
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLKS2QLZX
blocked_reason: null
created: 2026-11-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The dispatch brief no longer carries its own 'How to finish' prose: the land pack holds those rules by id, and the brief points at the pack. The test 'the brief carries no How to finish prose; the land pack holds its rules by id' in tests/hooks-packs.test.mjs proves it, replacing the assertion that today requires the prose to stay."
    check:
      command: "! grep -q \"'## How to finish\" ops/task_brief.mjs && grep -q 'the brief carries no How to finish prose; the land pack holds its rules by id' tests/hooks-packs.test.mjs && node --test tests/hooks-packs.test.mjs tests/packs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Every dispatched worker still receives those rules: the land pack reaches a BATCH unit and a task with no kind as well as a task with a kind, within the pack size limits. The test 'every dispatched worker, BATCH and kindless included, gets the land pack rules the brief no longer carries' in tests/hooks-packs.test.mjs proves it."
    check:
      command: "grep -q 'every dispatched worker, BATCH and kindless included, gets the land pack rules the brief no longer carries' tests/hooks-packs.test.mjs && node --test tests/hooks-packs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: docs-updated
    text: "docs/PACKS.md and the test no longer say the brief's prose stays until this task's trigger holds; docs/plans/target-rollout.md records the evidence for compaction survival; changelog.d/t-mw63kvba41kd.md says what the next orbit update changes."
    check:
      command: "! grep -q 'until T-MW63KVBA41KD' docs/PACKS.md && ! grep -q 'until T-MW63KVBA41KD' tests/hooks-packs.test.mjs && test -f changelog.d/t-mw63kvba41kd.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: packs/land.md }
    - { kind: path, ref: lib/pack-delivery.mjs }
    - { kind: doc, ref: docs/PACKS.md }
  outputs:
    - { kind: path, ref: ops/task_brief.mjs, ac: [AC1] }
    - { kind: path, ref: lib/pack-delivery.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/PACKS.md, ac: [AC3] }
  effects:
    writes: [ops/task_brief.mjs, "packs/*.md", lib/pack-delivery.mjs, plugin/hooks/pack-delivery.mjs, chain/briefs/BACKLOG-UNIT.md, tests/hooks-packs.test.mjs, tests/packs.test.mjs, docs/PACKS.md, docs/plans/target-rollout.md, changelog.d/t-mw63kvba41kd.md]
    changes: [chain-brief, plugin-hook]
  capabilities:
    required: [node-tests, plugin-hooks]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1582)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger holds.
The trigger below is unchanged, word for word. The task had no kind and no criteria; it now has both, and a spec
block.

**Where things stand.** The dispatch brief still carries its "How to finish" section (ops/task_brief.mjs), and a
test in tests/hooks-packs.test.mjs requires it to stay "until T-MW63KVBA41KD's trigger holds"; docs/PACKS.md says
the same. The seven finishing rules do live in the land pack (packs/land.md), kept byte-equal by id by the lint.

**A gap that would bite if the prose were removed today**, and AC2 is there for it: pack delivery sends only the
implement pack for the task's kind (lib/pack-delivery.mjs), so a BATCH unit and a task with no kind get no pack at
all, and nobody gets the land pack. Remove the brief's prose without fixing that and every worker loses the
finishing rules. The land pack's pinned section is also several times the size the session-start hook injects.

**The trigger's clauses:** rules preserved by id, partly shown (seven pack files exist, though the rollout
checklist names a different seven workflows); size limits, partly enforced by the lint; delivery at supported
boundaries, tested against fixtures only; planted pinned facts across three compactions, no evidence anywhere. So
the trigger does not hold, and the compaction evidence has no task that produces it.

All three checks fail today. The body below says to add a CHANGELOG line; it is a fragment,
changelog.d/t-mw63kvba41kd.md. plugin/hooks/ is on the Router's high severity list and the task changes what every
brief carries: `consequence: high`. Points: 3. This task's id appears in tests/hooks-packs.test.mjs (the assertion
above), so a change to this file makes CI run the full suite.

Trigger (operator rollout decision, 2026-11-09): preserve every rule by ID in the seven workflow packs, enforce
size limits, verify supported boundary delivery and planted pinned facts across three compactions, then remove
only the duplicated prose. No paired production sample or calendar trial blocks activation. Unsupported output
substitution must remain explicit. Track evidence in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, comparative quality is no longer an activation prerequisite):

Trigger (Operator decision, 2026-11-07, decision 3 in §12 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md)):
packs replace the brief's "How to finish" prose (`ops/task_brief.mjs`) and the kind templates only when all three hold:
K-1 (the compaction cliff measured on Orbit task files) confirms the mechanism; K-2 (10 pinned facts, 3 forced
compactions) recalls at least 90% with no confident-wrong answer through the hook path; and a paired run of packs
against today's briefs on comparable tasks shows a landing rate (pass^k) at least as high at the same or lower cost.
Until then packs run beside the brief (T-MW4MLKS2QLZX). When it triggers: remove the moved prose from the brief and
the kind templates' duplicated rules, keep one copy in the packs, and add a CHANGELOG line.
