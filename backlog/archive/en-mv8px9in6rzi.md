---
id: EN-MV8PX9IN6RZI
title: Let memory inbox-add carry a priority that orders rows under the index cap at consolidation
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit memory inbox-add --priority high|normal|low` (default normal; any other value refused with exit 2 and the rule named, the inbox untouched) records the priority on the pending row in MEMORY.inbox.md in a form the row validator, `orbit memory lint` and the swap accept; `/memory-consolidate`'s brief (plugin/commands/memory-consolidate.md) places rows under the 20 KiB / 180-line cap by priority before section order, so a high row is placed before a normal one of the same section and low rows are the first moved to the archive list when the cap binds; the MEMORY browser's Inbox lens shows each row's priority. tests/memory-inbox-add.test.mjs covers add, default, refusal and lint; tests/memory-workflow-contract.test.mjs pins the brief's ordering rule."
    check:
      command: node --test tests/memory-inbox-add.test.mjs tests/memory-index-lint.test.mjs tests/memory-workflow-contract.test.mjs tests/ops-memory-view.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MEMORY.md says what priority is for: retention under the loader cap, not landing speed (landing is the operator's swap at a quiet point, EN-MV8PX6ZORV5O), and that a lesson that must reach the next agent at once is a guard, test, doc or brief by the four-way test, never a memory row."
    check:
      command: grep -q -- '--priority' docs/MEMORY.md && grep -q 'retention' docs/MEMORY.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 653, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The operator asked whether new memories should carry importance levels so that high-importance lessons land
sooner. The index has a hard loader cap (25 KiB / 200 lines, kept to 20 KiB / 180 by the consolidator), so the
decision that matters at consolidation is which rows stay loaded when the cap binds, and today the brief has
no signal for it beyond section order. Landing speed is a different thing: it is the swap, which is the
operator's and waits for a quiet point (EN-MV8PX6ZORV5O), and a lesson that would cause problems if the next
agent lacked it is already routed away from memory by docs/MEMORY.md's four-way test (a violated invariant is
a test or guard, a stable fact is docs, a procedure is a skill), all of which land through a pull request and
are enforced rather than remembered.

Operator decision (2026-10-15, from the Ops triage): add the priority as a retention signal; keep the trigger
(25 pending rows or a month, whichever first) and the swap as they are.

Agents never edit MEMORY.md or the inbox directly (the memory-index-guard hook); the only new writer surface is
the existing inbox-add flag, and the swap stays the operator's.

Agent decision (2026-10-24, yolo): Store high and low priority in a trailing HTML comment and treat untagged rows as normal, preserving the signal in the proposed index. Why: the shared parser can keep priority separate from hooks while legacy rows retain their byte budget. Alternatives: tag every normal row (rejected: consumes bytes and can invalidate existing rows); store priority in a sidecar file (rejected: adds another writer artefact and can drift from the row).
