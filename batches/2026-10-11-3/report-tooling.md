# Program 2026-10-11-3, stage `tooling`: end-stage report

Plan `batches/p3-tooling/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 10 units. Stage started 2026-10-11T12:13Z,
ended 2026-10-11T21:20Z (about 9.1 hours). All 10 units accepted; none skipped, superseded or unfinished.

## Units

| Unit | Task | Run | PR | Merge | CI attempts |
|---|---|---|---|---|---|
| 1 find-and-fix-the | BF-MV3PAEWTUNU6 | tooling-0-2 | #175 | f5e6c9a | 1 |
| 2 close-actuals | EN-MV3G8QA2MB3H (dropped: DONE by program 2026-10-11-2) | tooling-0-3 | #179 (cursor only) | 23b573b | 1 |
| 3 actuals-command | EN-MV3G8QEMXMRP | tooling-0-4 | #182 | 751614c | 2 |
| 4 bugfix-method | EN-MV3G8RABVFCR | tooling-0-4 | #184 | 8391511 | 1 |
| 5 program-records | EN-MV3G8QJ8BX2P | tooling-0-4 | #185 | b23ff7b | 2 |
| 6 program-purpose | EN-MV3G8QNSBZ72 | tooling-0-4 | #186 | 3517112 | 1 |
| 7 past-programs | EN-MV3G8QSBO9V3 | tooling-0-4 | #187 | 5fef0c7 | 1 |
| 8 briefs-kind-templates | EN-MV3FHHFWML4D | tooling-0-4 | #188 | 449ffae | 1 |
| 9 review-once-refuses-when | BF-MV3J578AFR93 | tooling-0-4 | #190 | f93f753 | 1 |
| 10 shared-readiness | NF-MV3FHHK85F9K | tooling-0-4 | #191 | 682b329 | 3 (2 red, then green) |

Every `unit-accepted` carries `ci: success` (the PR's check rollup at merge). Actuals were filled by
`backlog_cli done --run --unit` and landed in #176, #183, #189 and #193.

## Tasks

- Closed: the nine above plus NF-MV3FHHK85F9K (closed by the boundary in #193 after it merged #191).
- Routed: NF-MV3FHHK85F9K was routed ops by unit 10's agent after two red CI rounds; the boundary cleared the route
  once a third run passed (agent decision recorded in the task and #193). BF-MV4BRR5Z6BIB routed ops (#194).
- Transferred: none.
- Found and minted (program slots 1-9): BF-MV3UXFVZRZ6B, BF-MV3UXFSPDEY4 (#176); BF-MV3V2EB4BPUY (#177, later closed
  as a duplicate of BF-MV3V41DJK1ZV by #178); BF-MV3X4HN2WRWY (#180 closed unmerged: duplicate of another session's
  BF-MV3X4U6U59H7); EN-MV3XVRCS9H9H, BF-MV3YEARP2C7F (#182, by unit 3's agent); T-MV46V1SL0M3S (#188, unit 8's
  agent); BF-MV4B83QN7SQY (#191, unit 10's agent); BF-MV4BRR5Z6BIB (#194). No found-held.

## Cost and time against appetite

- Appetite share: USD 85 (10 of 47 units).
- Settled for the stage: USD 3.87, all supervisors (tooling-0-2 0.65, tooling-0-3 0.51, tooling-0-4 2.71). The
  eleven Codex agent sessions are token-only (subscription): no USD figure. Boundary sessions are program-level,
  about USD 4.5 so far. Variance: about USD 81 under the share in USD terms; the agents' real cost is not in USD.
- Time: about 9.1 hours for 10 units against the plan's estimate of about 40 minutes a unit (6.7 hours) plus
  boundaries; the overrun is the two health retries' waits (about 50 minutes) and unit 10's CI rounds.

## Metrics (section 11)

- Cost per accepted unit: USD 0.39 (supervisor USD only).
- Cycle time per unit: 1,187 to 2,748 s, median about 2,370 s (40 min).
- First-pass share: `status` reports 1.0; by CI attempts 7 of 10 passed first time (units 3, 5 and 10 did not).
- Rework: 4 health retries (plan-invalid at the first start, base-red, launch-failed, test-failure); 0 skipped.
- Conflicts: 0. Surface mismatch: 0 (surface checks for tooling-0-2 #175, tooling-0-3 #179, tooling-0-4 #182 to #191
  all empty).
- Escalations: ops routes 2 (NF-MV3FHHK85F9K by the agent, cleared; BF-MV4BRR5Z6BIB, the operator unblocked the
  stage); 1 lane hold, released by the operator.
- Plan churn: 0 re-plans. Cache rate 0.987. Usage coverage: 3 of 4 runs, 10 of 11 launches.

## Decisions and rejected alternatives

- Merged #191 at the boundary after its third CI run passed, rather than leave it for the operator (would stall
  every later stage) or close it (loses finished work).
- Answered next's tasks-left re-plan with an ops route and a lane hold, not a re-plan: the task was DONE on
  origin/main and only the main checkout's working tree was stale.
- Closed #180 as a duplicate of another session's fix rather than land a second task.

## Open risks and questions

- BF-MV4BRR5Z6BIB: `next` reads statuses from the main checkout's working tree. Any task a boundary closes after a
  stage's last run can stall the stage again until the main checkout is fast-forwarded. It is routed ops; un-routing
  it lets an agent fix it.
- Flaky tests found this stage (BF-MV3UXFVZRZ6B, BF-MV3YEARP2C7F, T-MV46V1SL0M3S, BF-MV4B83QN7SQY) can cost later
  units CI rounds.
- The ref-lock fetch race (BF-MV3X4U6U59H7, another session's work) can end a run at launch again until it lands.

## Dependencies changed

None in the plans. The next stage's seven dependency-free tasks (DO-MV3FHHSSV6TF, DO-MV3FHHBJWU04, DO-MV3FHHOIOJHG,
RS-MV3GIZOBQST7, EN-MV3G8QWSWHJZ, EN-MV3G8PNPWKN9, EN-MV3G8Q5KY5XI) exit 0 from `backlog_cli ready` on 682b329.

## Next

Stage `docs-seedling` (`batches/p3-docs-seedling/PLAN.md`, 10 units) as planned; no exception plan.
