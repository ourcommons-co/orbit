# Program 2026-10-11-3, stage `docs-seedling`: end-stage report

Plan `batches/p3-docs-seedling/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 10 units, two runs. Stage started
2026-10-11T21:21Z, ended 2026-10-12T05:24Z (about 8.0 hours). All 10 units accepted; none skipped or superseded.
Two units left their task unfinished: both are routed product (below).

## Units

| Unit | Task | Run | PR | Merge | CI attempts |
|---|---|---|---|---|---|
| 1 ops-menu-plan-debate | DO-MV3FHHSSV6TF | docs-seedling-0-1 | #197 | 5aa932f | 1 |
| 2 yolo-spec-built | DO-MV3FHHBJWU04 | docs-seedling-0-1 | #199 | c3a9e44 | 1 |
| 3 program-plan-subjects | DO-MV3FHHOIOJHG | docs-seedling-0-1 | #200 | aac2234 | 1 |
| 4 einstein-method | RS-MV3GIZOBQST7 | docs-seedling-0-2 | #203 | f30d06e | 1 |
| 5 memory-gate | EN-MV3G8QWSWHJZ | docs-seedling-0-2 | #204 | 4df2254 | 1 |
| 6 worktree-resume | EN-MV3G8PNPWKN9 | docs-seedling-0-2 | #205 | 396d95b | 1 |
| 7 worktrees-actions | EN-MV3G8PS98Q9W | docs-seedling-0-2 | #206 | f79d809 | 1 |
| 8 seedling-label | EN-MV3G8PWSIK5U | docs-seedling-0-2 | #207 | f94ebdd | 2 |
| 9 seedling-access-open-web | EN-MV3G8Q5KY5XI (routed product, unfinished) | docs-seedling-0-2 | #208 (route only) | af4e1a1 | 1 |
| 10 run-the-second-opinion | EN-MV3G8R5VERFG (dropped: routed product) | docs-seedling-0-2 | #210 (cursor only) | 3786614 | 1 |

Every `unit-accepted` carries `ci: success`. Actuals landed in #198, #201 and #209.

## Tasks

- Closed: the eight tasks of units 1-8.
- Routed product: EN-MV3G8Q5KY5XI, by unit 9's agent (`premise`). Markdown-only shell writes cannot be enforced
  with directory write grants: Codex 0.160.1 rejects `*.md` write globs and Anthropic's Linux write rules take
  literal paths only. The agent recommends a narrow Orbit-owned Markdown writer, which changes AC2/AC3.
  EN-MV3G8R5VERFG, by this boundary (#209): it depends on EN-MV3G8Q5KY5XI.
- Transferred: none. Found and minted: DO-MV4DWZQNE2IM (slot 10, #198: the docs offer a nonexistent `/mint-task`),
  BF-MV4GOBANJ9PC (slot 11, #201: the launch's `git pull` races the main checkout's FETCH_HEAD). Unit 1's second
  discovery was already BF-MV3UXFSPDEY4; no new task.

## Cost and time against appetite

- Appetite share: USD 85. Settled for the stage: USD 4.59 (supervisors 1.36 and 3.23; the Codex agents are
  token-only, no USD). Boundary sessions are program-level. Variance: about USD 80 under in USD terms.
- Time: about 8.0 hours for 10 units, including a 15-minute CPU headroom hold before run docs-seedling-0-2 and the
  launch-failed retry.

## Metrics (section 11)

- Cost per accepted unit: USD 0.46 (supervisor USD only).
- Cycle time: 1,185 to 3,678 s, median about 1,900 s (32 min).
- First-pass share: `status` reports 1.0; by CI attempts 9 of 10 (unit 8 needed two).
- Rework: 1 retry (launch-failed: "Cannot fast-forward to multiple branches", BF-MV4GOBANJ9PC); 0 skipped.
- Conflicts: 0. Surface mismatch: 1. Run docs-seedling-0-2's PR #207 changed `codex/orbit-notify.sh`, outside the
  lane's surfaces (and every stage's). No sibling lane ran, so nothing was frozen. Run docs-seedling-0-1 (#197,
  #199, #200) was clean.
- Escalations: product 2 (both open, awaiting the operator); no holds.
- Plan churn: 0 re-plans. Cache rate 0.987. Usage coverage: 2 of 2 runs, 10 of 11 launches.

## Decisions and rejected alternatives

- Routed EN-MV3G8R5VERFG product and did not hold the lane. Holding would stall the remaining stages, though none
  of `ops-surfaces` or `program-yolo` waits on the answer. Leaving it unrouted would have ended this stage on a
  tasks-left re-plan for a task no agent can start.

## Open risks and questions

- Product question on EN-MV3G8Q5KY5XI (the write mechanism). Until answered, EN-MV3GIZSVRK3O and
  NF-MV3GIZXE2PNQ in stage `socrates-einstein` will drop at that stage's pre-flight, and their own dependants with
  them.
- Surfaces: `codex/**` is in no stage's predicted surfaces; a later lane touching the Codex wrapper would mismatch
  again. Widen at the next re-plan if one is needed.
- BF-MV4BRR5Z6BIB (next reads the main checkout's working tree) and BF-MV4GOBANJ9PC (launch pull through
  FETCH_HEAD) remain open; either can stall or end a later stage.

## Dependencies changed

EN-MV3G8Q5KY5XI and EN-MV3G8R5VERFG are routed, so their dependants in `socrates-einstein` cannot run as planned.

## Next

Stage `ops-surfaces` (`batches/p3-ops-surfaces/PLAN.md`, 10 units) as planned.
