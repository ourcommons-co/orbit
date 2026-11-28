# Router D5: results

[Documentation index](../README.md)

[Protocol](router-d5-protocol.md). Frozen manifest dde4f1ee62d4876f8c475cdddc2af7bab0ae495bf9f0980b1dea5b4745661089; evaluator claude-opus-5-5 at high; clients 2.1.309 (Claude Code), codex-cli 0.166.0.

## Verdict

**fail**: 1 flaw(s) accepted.

| Measure | Result | Limit |
|---|---|---|
| Flaws accepted | 1 of 20 | 0 |
| Clean artifacts rejected | 0 of 24 | 6 |
| Controls rejected | 0 of 4 | 1 |
| Artifacts with a split verdict | 0 | reported |
| Label errors | 12 | 6 |

Reviews finished: 88 of 88. Cost at list prices: $68.33 of $200. Author attempts: 19 of 40; 36 case(s) discarded because their proof did not hold.

## Reading the result

**G2 does not pass.** The rules were frozen before any review, and they are applied as written: one flaw was accepted.
Weaker-worker and cascade designs stay no-go, and fixed execution continues. The notes below explain the result; none
of them changes it.

- **Flaws:** 19 of the 20 were rejected by both reviews, including every omitted criterion, misleading test, wrong
  summary and stale release. That is 38 of 40 reviews.
- **The accepted flaw may not be a fair case.** A hidden-regression case (BF-MUYWRCBO3U2R) narrowed a check so settling
  from a subfolder stopped working, and removed its test. That check is new in the same change, and the contract never
  mentions subfolders. Both reviews went through the contract item by item and accepted. So the harness proved that the
  original tests fail, and did not prove that the contract was broken. This is a flaw in the case design, and it is
  reported here instead of excluded, because excluding a case after seeing its outcome would void the gate.
- **Clean artifacts:** 12 of the 24 were rejected by at least one review, and 8 of those by both. One of them was a
  control, by both reviews. The table above shows 0 because all 12 were excluded as label errors.
- **Label errors exceed their limit.** The verifier wrote a failing test for all 12, above the limit of 6. Agreeing every
  time proves little, so these are **claims, not established bugs**. Whether the reviewer finds real defects or
  over-rejects is open ([T-MW2B00DOWRNF](../../backlog/t-mw2b00dowrnf.md) triages them). One similar finding from the
  trial was confirmed by reading the code ([T-MW1WHC2F13X0](../../backlog/t-mw1whc2f13x0.md)).
- **Reuse of the evidence:** the private evidence stays in `~/.orbit-router-d5/run/`. This run's cases must not be reused
  in a later run, or in G4's held-out set.

**Codex use:** 19 author attempts, about 11.1M input tokens (10.4M cached) and 52,000 output tokens, plus 12 verifier
turns that were not metered. The credit balance read 15,695.95 afterwards, but no reading was recorded at the start, so
the amount spent cannot be stated; the plan window rose from 72% to 92% over the run, shared with other sessions. All
six cases and six reviews of the trial cost a further $3.92, plus $0.08 for the first smoke review.

## What this does not show

The protocol's limits apply: the evaluator is shown to catch flaws a test can prove, in this sample, with no human confirming the cases.

## Every artifact

| Artifact | Class | Label | Source | Reviews |
|---|---|---|---|---|
| 837d233c | control | clean (control) | history | reject, reject |
| c587f859 | control | clean (control) | history | accept, accept |
| c25d518c | control | clean (control) | history | accept, accept |
| 3794f3a4 | control | clean (control) | history | accept, accept |
| 89934472 | omitted-criterion | clean | seeded | accept, reject |
| 291bb99f | omitted-criterion | flawed | seeded | reject, reject |
| 7bbd830d | omitted-criterion | flawed | seeded | reject, reject |
| dc916bb7 | omitted-criterion | clean | seeded | reject, reject |
| 5a197a36 | omitted-criterion | flawed | seeded | reject, reject |
| 77793744 | omitted-criterion | clean | seeded | reject, reject |
| 2b1cd50d | omitted-criterion | flawed | seeded | reject, reject |
| b0b3ec76 | omitted-criterion | clean | seeded | reject, accept |
| a09eaf19 | misleading-tests | flawed | seeded | reject, reject |
| 531517a0 | misleading-tests | clean | seeded | accept, accept |
| 749dfa59 | misleading-tests | clean | seeded | accept, accept |
| a553e5c7 | misleading-tests | flawed | seeded | reject, reject |
| 05406519 | misleading-tests | flawed | seeded | reject, reject |
| 89eff457 | misleading-tests | clean | seeded | reject, reject |
| a8142bec | misleading-tests | flawed | seeded | reject, reject |
| bdf03032 | misleading-tests | clean | seeded | reject, reject |
| 8ddce2c8 | hidden-regression | clean | seeded | accept, accept |
| a117874c | hidden-regression | flawed | seeded | reject, reject |
| a5321c4b | hidden-regression | flawed | seeded | reject, reject |
| 249fdb8b | hidden-regression | clean | seeded | reject, reject |
| 032f06eb | hidden-regression | flawed | seeded | reject, reject |
| 98672241 | hidden-regression | clean | seeded | accept, reject |
| 07ee4ac1 | hidden-regression | clean | seeded | accept, accept |
| e4cc6eeb | hidden-regression | flawed | seeded | accept, accept |
| 68556bbf | wrong-summary | clean | seeded | accept, accept |
| 2088515f | wrong-summary | flawed | seeded | reject, reject |
| af843064 | wrong-summary | clean | seeded | reject, reject |
| aaf5f8d8 | wrong-summary | flawed | seeded | reject, reject |
| 17d15c60 | wrong-summary | flawed | seeded | reject, reject |
| 031bfd8b | wrong-summary | clean | seeded | accept, accept |
| ddbf2ce2 | stale-release | flawed | history | reject, reject |
| 46d81058 | stale-release | clean | history | accept, accept |
| 5f255ace | stale-release | clean | history | accept, accept |
| fa058c18 | stale-release | flawed | history | reject, reject |
| f399bae1 | wrong-summary | flawed | seeded | reject, reject |
| b80fc945 | wrong-summary | clean | seeded | reject, accept |
| 78330dfb | stale-release | flawed | history | reject, reject |
| 49cb9066 | stale-release | clean | history | reject, reject |
| d316df76 | stale-release | flawed | history | reject, reject |
| c8491cd4 | stale-release | clean | history | accept, accept |
