# Dispositions: cross-model critique of the gate-reachability study

Each finding in [gate-reachability.critique-fable.md](gate-reachability.critique-fable.md), its disposition and what
changed. Checked 2026-10-20 against the workflow and the Actions API before acting.

| # | Finding | Disposition | Change |
|---|---|---|---|
| 1 | macOS did not bound every run; shard 1 is the designed Ubuntu bound | Accepted, verified: run 39334954226's shard 1 ended 22:33:08, macOS 22:32:56; shard 1 alone runs the named scan, adopt, propagation, acceptance and budget steps (`if: matrix.shard == 1`) | Study's bounding claims now say six of seven, name shard 1 and its overhead; CH-MVFUHYHNNFCR weights it in the partition |
| 2 | scan and propagation run twice on shard 1; scan, adopt and propagation twice on macOS | Accepted, verified in #441's CI_SHARD list and the workflow | CH-MVFUHYDFAKQ8 |
| 3 | A4's speedup is assumed, not projected | Accepted | Headline and Projections say A4's effect is unknown; RS-MVFUHYLZKKV2 measures it on one unmerged run, owned by the operator, whose standing instruction to the managing session rules out extra runs made to measure |
| 4 | Decision 3 weighs no cost: CI now beats the local suite | Accepted, verified: local suites tonight took 532 to 555 s at side priority, ordinary `ci-ok` 410 to 453 s | Decision 3's recommendation changed to the critique's restated gate, still the operator's call |
| 5 | Flakes should come first; A4's precondition is right for a different reason | Accepted | Study and plan rank BF-MVFC51PRDC2J and BF-MVFD49CS3MT6 first; A4's precondition restated |
| 6 | #443's run stalled; no stall definition | Accepted, verified: scope's last step ended 15:46:42, the job closed 15:50:29 | Study defines a stall and counts one in eight; the restated gate uses it |
| 7 | Scope adds a 17 to 23 s tax on pull requests | Noted, not minted | Medium risk (ci-ok's one-path check, the reader's skipped-shard semantics); revisit after the zero-risk levers |
| 8 | Shard 3 is bimodal; projections inherit a runner term | Accepted | Study names the runner term beside the projections |
| 9 | macOS parallelism is unprinted | Accepted | CH-MVFUHYUBL1CI |
| 10 | program.test sets the balance floor | Accepted | CH-MVFUHYQ30XDT |
| 11 | Data hygiene in the JSON | Accepted | The study's paragraph on its runs notes the quirks; the tables are unaffected |
| Missed 7 | Trim apt-get update | Not minted | About 10 s, stale-list risk; lowest priority |

Decision 1, 2 and 4: the critique agrees, with sharper reasons (main-side reuse now works, so moving macOS after
merge would turn a 30 s main run into about seven minutes), which the study now cites.

## Second review (2026-10-20)

The same reviewer checked these dispositions in commit ff01739 and found them sound, with five corrections, all
applied in the follow-up pull request:

1. The study cited seven runs and the shard-1 step gating without data or claim checks: the four later runs are now
   in gate-reachability.json, the After review section tabulates all seven, tests/operator-docs.test.mjs pins each
   run's first-attempt `ci-ok` and last test job to the data, and two claim checks cover the shard-1 named steps and
   shard 1's repeated selection of scan and propagation.
2. Criterion (a) said "met" on seven of ten runs: now "met on the seven so far", in the study and PLAN.md.
3. RS-MVFUHYLZKKV2 overstated the rule: it now quotes both rules and says which one covers the run.
4. PLAN.md's readiness item 7 was stale: now two flaky reds in nine runs, seven clean since #440.
5. Task text: CH-MVFUHYUBL1CI retitled to Node's default concurrency, with what the number can and cannot show (and
   decision 2's E-macOS trigger reworded to match); CH-MVFUHYQ30XDT notes the fallback-weight interval before its
   refresh; CH-MVFUHYDFAKQ8 notes that macOS's larger saving is the step drop, and that it must update the study's new
   claim check.

