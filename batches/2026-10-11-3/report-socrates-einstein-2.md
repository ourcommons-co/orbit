# Program 2026-10-11-3, stage `socrates-einstein-2`: end-stage report

Plan `batches/p3-socrates-einstein-2/PLAN.md` (replaced `socrates-einstein`), one lane (Codex `gpt-6.1-sol`), 8 units,
runs -2-1, -2-0-2 to -2-0-5 and -2-0-7. Stage started 2026-10-13T00:13Z, ended 2026-10-13T13:20Z (about 13 hours).
Units: 6 accepted (two of them dependency drops), 2 skipped (delivered outside a run). Three tasks transferred to
`socrates-einstein-3`.

## Units

| Unit | Task | Outcome | PR | Merge |
|---|---|---|---|---|
| 1 | RS-MV3HHV8ZFTH5 | skipped: agent and recovery hit the time cap during CI; the boundary merged it | #245 | 2416d3d |
| 2 | EN-MV3G8R5VERFG | accepted | #249 | bd3f5e5 |
| 3 | EN-MV3GIZSVRK3O | skipped: two red macOS rounds on a flake; the boundary merged it after a green third run | #252 | 40554df |
| 4 | NF-MV3HDH37V1T5 | accepted | #254 | e553fc9 |
| 5 | NF-MV3HDH7EKTWV | accepted (2 CI attempts; first try ended in Codex "model at capacity", operator released the hold) | #260 | 9071a29 |
| 6 | NF-MV3GIZXE2PNQ | accepted, route only: premise on Codex's budget cap; the boundary answered it (#262), task transferred | #261 | aeedc8b |
| 7 | NF-MV3GJ06DWUC9 | accepted, dependency drop; transferred | #264 | 0f4b681 |
| 8 | NF-MV3GJ01WXBJB | accepted, dependency drop; transferred | #267 | 6eb4e0f |

## Tasks

- Closed: RS-MV3HHV8ZFTH5, EN-MV3G8R5VERFG, EN-MV3GIZSVRK3O, NF-MV3HDH37V1T5, NF-MV3HDH7EKTWV (actuals in #248, #250,
  #253, #256, #262).
- Transferred to `socrates-einstein-3`: NF-MV3GIZXE2PNQ, NF-MV3GJ06DWUC9, NF-MV3GJ01WXBJB.
- Routed: units 5-8's tasks went ops after the second crash (#258) and the operator cleared them; NF-MV3GIZXE2PNQ's
  product route was answered at the boundary with Orbit's Codex time-cap pattern. None open.
- Found and minted: NF-MV64MQQ8N2H1 (20), BF-MV66IOVUMQMJ (21), BF-MV6A8E55ZZS4 (22), BF-MV6EFCUNNS40 (23: Codex
  capacity is transient, not a crash), BF-MV6JEY8ZSEHG (24: the 20 ms render budget flakes on CI), BF-MV6LQO9HM6GW (25).

## Cost and time against appetite

- Appetite: USD 68. Settled supervisors: USD 5.77 (six runs); the Codex agents are token-only. About USD 62 under in
  USD terms.
- Time: about 13 hours for 8 units, including a base-red wait on slow main CI, a second-crash hold until the operator
  released it, and a base-red retry on a timing flake.

## Metrics (section 11)

- Accepted 6, skipped 2. Cost per accepted unit USD 0.96 (supervisor USD only). Cycle time of executed units 1,355 to
  4,507 s.
- First-pass share 1.0 as reported. Retries 3 (base-red twice, test-failure once); one second-crash hold.
- Conflicts 0. Surface mismatch 0 (all runs' surface checks clean).
- Escalations: product 1 (answered at the boundary), ops 1 (the capacity hold, released by the operator).
- Plan churn for logical stage socrates-einstein: 2 attempts, both landed (#243, #268); the cap is now spent. Cache rate
  0.978. Usage coverage: 6 of 7 runs, 6 of 18 launches.

## Decisions and rejected alternatives

- Merged #245 and #252 at the boundary rather than route finished, green work.
- Answered NF-MV3GIZXE2PNQ's budget question with the established Codex time cap rather than leave it with the
  operator (#262).
- Re-planned the three Einstein tasks into `socrates-einstein-3` rather than route them or move them to program
  2026-10-13-1 (#268).

## Open risks

- The logical stage socrates-einstein has no re-plan attempts left: a further fault in `socrates-einstein-3` that needs
  a re-plan routes as product and holds.
- Program wall clock: about 23 of 72 hours left at the re-plan; three units at roughly an hour each fit.
- Flaky tests and slow main CI caused most of this stage's stops (BF-MV6JEY8ZSEHG, BF-MV6A8E55ZZS4, BF-MV4Z6C15JNX9).

## Next

Stage `socrates-einstein-3` (`batches/p3-socrates-einstein-3/PLAN.md`, 3 units).
