# Program 2026-10-11-3, stage `program-yolo`: end-stage report

Plan `batches/p3-program-yolo/PLAN.md`, one lane (Codex `gpt-6.1-sol`), 10 units, runs 0-1 and 0-3 (0-2 was refused at
start). Stage started 2026-10-12T12:56Z, ended 2026-10-12T23:42Z (about 10.8 hours). Accepted 9, skipped 1 (unit 4,
delivered outside the run).

## Units

| Unit | Task | Run | PR | Merge | CI attempts |
|---|---|---|---|---|---|
| 1 | BF-MV3K4HKXAPYN | 0-1 | #228 | 1b8c043 | 1 |
| 2 | BF-MV3QT28J3033 | 0-1 | #230 | f652433 | 1 |
| 3 | NF-MV3G8ORUXYLF | 0-1 | #231 | 7fd2feb | 1 |
| 4 | EN-MV3G8OWFKNEZ | 0-1 (skipped) | #232, merged by the boundary | e460587 | 3 (2 red on tracked flakes) |
| 5 | EN-MV3G8P0X9CBE | 0-3 | #235 | 8761c5b | 1 |
| 6 | EN-MV3G8REXSNH5 | 0-3 | #236 | 9257a06 | 1 |
| 7 | EN-MV3G8Q15H3WU | 0-3 | #237 | 171b990 | 2 |
| 8 | EN-MV3G8PJ55TNX | 0-3 | #238 | 875a400 | 1 |
| 9 | EN-MV3G8P5G3HS2 | 0-3 | #239 | e813124 | 1 |
| 10 | EN-MV3G8PEKU47S | 0-3 | #240 | b16c9b9 | 1 |

Every `unit-accepted` carries `ci: success`. Actuals landed in #229, #233, #234 and this boundary's PR.

## Tasks

- Closed: all ten plan tasks (EN-MV3G8OWFKNEZ by the boundary in #234 after merging #232).
- Routed: none open (unit 4's agent routed its task ops on its branch; the boundary cleared it).
- Found and minted: BF-MV5A62U4NP7V (slot 16), BF-MV5ALKJGR946 (slot 17), BF-MV5HTLZP288V (slot 18, unit 4's agent),
  BF-MV5ILF35PXD3 (slot 19: a test-failure retry cannot start while the unit's own PR is open).

## Cost and time against appetite

- Appetite share: USD 85. Settled supervisors: USD 6.95 (0-1 2.95, 0-3 4.00); Codex agents are token-only. About USD 78
  under in USD terms.
- Time: about 10.8 hours, including the retry wait, run 0-2's refusal and #232's third CI run.

## Metrics (section 11)

- Accepted 9, skipped 1. Cost per accepted unit USD 0.77 (supervisor USD only).
- Cycle time 1,781 to 3,653 s, median about 2,900 s (48 min).
- First-pass share: `status` reports 1.0; by CI attempts 8 of 10 (units 4 and 7 needed more).
- Rework: 1 retry (test-failure, unit 4), which could not start (BF-MV5ILF35PXD3).
- Conflicts 0. Surface mismatch 1: #232 (run 0-1) changed `.github/workflows/test.yml` (`fetch-depth: 0` for the
  backlog job's decision lint), outside every lane's surfaces; no sibling ran, nothing frozen. Run 0-3 was clean.
- Escalations: none open. Plan churn: 1 re-plan attempt (run-fault plan-invalid), resolved by retry, no plan change.
  Cache rate 0.985. Usage coverage: 2 of 3 runs, 9 of 15 launches.

## Decisions and rejected alternatives

- Merged #232 once its third CI run passed, cleared the agent's ops route and skipped unit 4. Rejected: route ops and
  skip (finished work waits on the operator); a plan change (no plan was wrong).

## Open risks and questions

- BF-MV5ILF35PXD3 and BF-MV552KQA5NE6: until they land, a Codex unit that ends red on a flake, or at its time cap
  during CI, needs the boundary to integrate it by hand.
- `.github/**` is in no lane's surfaces; widen it at the next re-plan if CI changes recur.
- The flaky fixtures (BF-MV4Z6C15JNX9, BF-MV5HTLZP288V, T-MV46V1SL0M3S and the NO_COLOR/CHAIN_PROVIDER fixture tasks)
  now cost most units at least one local rerun and caused both of this stage's red CI rounds.

## Next

Stage `socrates-einstein` (`batches/p3-socrates-einstein/PLAN.md`, 7 units) as planned.
