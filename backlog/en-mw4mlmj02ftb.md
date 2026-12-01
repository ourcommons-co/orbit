---
id: EN-MW4MLMJ02FTB
title: Switch the target architecture on, one piece at a time, each when its evidence passes
type: EN
status: DEFERRED
owner: agent
stream: implement
kind: docs
tags: [initiative-closure]
points: 1
depends_on:
  - T-MW4MLLRF9AXA
  - T-MW4MLLV7SP2A
  - T-MW4MLLYXYY77
  - T-MW4MLM2IOHZU
  - T-MW4MLM7320C3
  - T-MW63KVBA41KD
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once its drain's report says complete.
    check:
      command: "for f in t-mw4mllrf9axa t-mw4mllv7sp2a t-mw4mllyxyy77 t-mw4mlm2iohzu t-mw4mlm7320c3 t-mw63kvba41kd; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: backlog/t-mw4mllv7sp2a.md }
    - { kind: path, ref: backlog/t-mw4mllyxyy77.md }
    - { kind: path, ref: backlog/t-mw4mlm2iohzu.md }
    - { kind: path, ref: backlog/t-mw4mlm7320c3.md }
    - { kind: path, ref: backlog/t-mw63kvba41kd.md }
    - { kind: doc, ref: docs/plans/target-rollout.md }
  outputs:
    - { kind: path, ref: backlog/en-mw4mlmj02ftb.md, ac: [AC1] }
  effects:
    writes: [backlog/en-mw4mlmj02ftb.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

This initiative stays DEFERRED: the review changes no status. It holds no work of its own and closes when its
members are done, so only a spec block was added. AC1's check reads each member's status, which is why every edge
is kept: it cannot be tested without them. One member, T-MW4MLLRF9AXA, is DONE; the other five are DEFERRED, each
with its own trigger, and each was given a kind, criteria and a spec block in this review. AC1 fails today, as it
should.

The third initiative for [docs/plans/target-architecture.md](../docs/plans/target-architecture.md). Its members are DEFERRED until their trigger, named in each file, is met; the
operator moves a member to TODO when it is. Do not drain this initiative until then.

The 2026-11-09 operator rollout decision replaces calendar trials and minimum production samples with functional
contracts, fault injection, available historical replay and bounded native integration. Original research targets
remain evaluation goals, not activation blockers. [The rollout checklist](../docs/plans/target-rollout.md) records
missing mechanisms beyond these six switch-on tasks. Dispatch remains the operator's; no drain is launched here.

Members, in the order the plan expects them to land: T-MW4MLLRF9AXA, T-MW4MLLV7SP2A, T-MW4MLLYXYY77, T-MW4MLM2IOHZU, T-MW4MLM7320C3, T-MW63KVBA41KD.
