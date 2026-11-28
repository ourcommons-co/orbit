---
id: BF-MUW7DNER6ZD4
title: Count an in-plan dependency as satisfiable in the fire-time pre-flight
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: >-
      `chain/ready.mjs` `judge` no longer drops a plan task whose only hand-out reasons are unmet dependencies
      when every unmet dependency is itself a task of the same plan in an earlier unit and is not dropped. Such a
      task is kept, and the verdict carries one `in-plan-dependency` WARN per kept task naming the unit it waits
      on. A dependency in the same unit or a later unit, a dependency outside the plan that is not DONE, and a
      dependency whose own unit was dropped (the cascade) are dropped as today, with the drop detail saying which
      case it is. The hand-out rule (`handOut`, docs/ADAPTER.md) keeps its signature: `judge` decides from the
      rows and `depStatus` it already gathers. tests/ready.test.mjs covers the kept case, the three dropped cases
      and the cascade, over the existing fixture world.
    check: { command: node --test tests/ready.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The first handover of a run with kept in-plan dependencies says, in a paragraph of its own after the drops,
      which unit waits on which (chain/start.mjs writes it through `--body-file`, as it writes the drop
      paragraph), and chain/briefs/AGENT.md step 3 (refresh the backlog) adds, additively, that a task whose
      dependency is still not DONE at refresh time is dropped from the unit and named in the cursor, so a routed
      or unfinished dependency never lets a dependent unit guess. tests/start.test.mjs covers the paragraph;
      tests/batch-briefs.test.mjs pins the brief's new line.
    check: { command: "node --test tests/start.test.mjs tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    text: >-
      docs/BATCH.md (the pre-flight in "Starting a run", and section 4 step 4) and the header comment of
      chain/ready.mjs describe the in-plan rule and the WARN code, and nothing they say about DROP is now wrong.
    check: { command: "grep -q 'in-plan-dependency' docs/BATCH.md && grep -q 'in-plan-dependency' chain/ready.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The fire-time pre-flight contradicts the planner. `chain/batch_plan_brief.mjs` tells the planning session to put a
dependent task in a later unit than its dependency, and `chain/ready.mjs` then drops that task anyway: `judge`
hands every plan task to `handOut` with `statusOf` answering from the ledger, so a dependency that is TODO because it
is planned for an earlier unit of the same run counts as unmet. Verified on the backlog-polish run
(`batches/backlog-polish/CURSOR.md`: "Left out at fire time: T-MUVZAARE8429 (unit 4, waits on T-MUVZAAOTUCQ5)").

Any pipeline of more than one unit with a dependency inside it needs this fixed, and the program layer
(AR-MUW7E24G3OEG) plans whole pipelines. The rule: a dependency on an earlier unit of the same plan is satisfiable,
because units run in order and each lands through a merged pull request before the next starts. It is a WARN, not
silence, so the operator and the planner still see it. A dependency in the same or a later unit is a plan-order
fault and stays a drop; a dependency whose own unit was dropped cascades. Cross-plan dependencies are the program
layer's business (stage order), not this task's.

Hand-out stays the adapter's one rule (docs/ADAPTER.md): do not change `handOut`'s signature or
`ops/hand_out.mjs`; `judge` already has every row's `depends_on` and the dependency statuses it needs.
