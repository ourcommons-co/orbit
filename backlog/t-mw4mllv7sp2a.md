---
id: T-MW4MLLV7SP2A
title: Activate decision-model gates after bounded functional acceptance
type: T
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW4MLK980RH3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A gate asks its model only for what no rule settles, and a timeout, a malformed answer, an abstention or a probability under the gate's threshold returns the gate's fallback. The test 'a model answers only what the rules leave' in tests/gates-registry.test.mjs proves each case for the five gates."
    check:
      command: "grep -q 'a model answers only what the rules leave' tests/gates-registry.test.mjs && node --test tests/gates-registry.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "With a gate in enforce, no verdict lands a red batch or widens a grant. The test 'a gate verdict in enforce cannot land a red batch or widen a grant' in tests/land-path.test.mjs proves it."
    check:
      command: "grep -q 'a gate verdict in enforce cannot land a red batch or widen a grant' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    text: "Orbit's own .orbit/config.json sets `gates.modes` to `enforce` for the gates the operator activates. Review item: which gates, and when, is the operator's decision, recorded in the pull request."
    check:
      command: "node -e \"const m=require('./.orbit/config.json').gates?.modes??{};process.exit(Object.values(m).includes('enforce')?0:1)\""
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "docs/GATES.md no longer says every gate is in audit, and says which gates enforce and what a caller does with a verdict; docs/plans/target-rollout.md's row for the five decision-model residuals records the evidence; changelog.d/t-mw4mllv7sp2a.md says what the next orbit update changes."
    check:
      command: "! grep -q 'every gate is in' docs/GATES.md && test -f changelog.d/t-mw4mllv7sp2a.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/gates/registry.mjs }
    - { kind: path, ref: lib/gates/decide.mjs }
    - { kind: path, ref: ops/land_path.mjs }
    - { kind: doc, ref: docs/GATES.md }
    - { kind: doc, ref: docs/plans/target-rollout.md }
  outputs:
    - { kind: path, ref: lib/gates/decide.mjs, ac: [AC1] }
    - { kind: path, ref: ops/land_path.mjs, ac: [AC2] }
    - { kind: path, ref: .orbit/config.json, ac: [AC3] }
    - { kind: doc, ref: docs/GATES.md, ac: [AC4] }
  effects:
    writes: [lib/gates/registry.mjs, lib/gates/decide.mjs, ops/land_path.mjs, .orbit/config.json, tests/gates-registry.test.mjs, tests/land-path.test.mjs, docs/GATES.md, docs/plans/target-rollout.md, changelog.d/t-mw4mllv7sp2a.md]
    changes: [config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at the head after #1580)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger
holds. The trigger below is unchanged, word for word. The task had no kind and no criteria; it now has both, and
a spec block, so that it is ready the day it is moved to TODO.

Where things stand: nothing is switched on. All five gates have `model: null` (lib/gates/registry.mjs), every gate
is in audit (Orbit's config has no `gates` key, and lib/gates/decide.mjs treats anything but `enforce` as audit),
and docs/GATES.md says "No caller acts on a verdict today". The only caller that would act is the land path, and
only under `enforce`.

The trigger's clauses, as far as the code shows: rule precedence, canonical options, abstention and fallback hold
for the rule layer (tests/gates-registry.test.mjs); "no verdict permits red landing" holds
(tests/land-path.test.mjs). Not met: timeout, because `decide` makes no model call yet; and receipts from native
bounded execution, which the rollout checklist shows as pending. Whether a verdict can expand authority is only
partly covered.

**What this task has to build**, which no other task does: the model layer behind the rules (AC1). That is why it
is 5 points, not 1. Moving a gate to enforce is a switch-on for the operator (docs/GATES.md), so AC3 is a review
item whose check reads the config. These are the decision-model gates under lib/gates/, not the Router's G1 to G7.

All four checks fail today. lib/gates/ and .orbit/config.json are on the Router's high severity list:
`consequence: high`, `complexity: consequential`. Files this task creates: changelog.d/t-mw4mllv7sp2a.md.

Trigger (operator rollout decision, 2026-11-09): All five gate interfaces preserve rule precedence, canonical options, timeout, abstention and fallback; native bounded child execution produces receipts; no verdict permits red landing or expands authority.

No calendar delay or minimum production sample blocks activation. Use contract tests, available historical replay,
fault injection and bounded native integration. Keep research measurements as post-activation evaluation goals;
never label missing evidence as passing. Track implementation, functional verification, effective enablement and
operational observation separately in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, no longer an activation prerequisite):

Trigger: `orbit gates check` ok for a week; ~100 labelled decisions; τ fitted on 100 and held out on 100; flake precision ≥ 0.95 in a one-week audit; and the decision model beats both Haiku and the rules on cost per correct verdict (the Jev evaluation's rule). §3 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).
