# Socrates (claude) on COMBINED-S2-INPUT.md

Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718. Skipped parts: none.

One critique turn, 2026-10-18 11:41 UTC, 1.0 min, read-only in <review-worktree>.

## 1. Is the problem real, and for whom?

Yes. It matters to unit agents and the operator, and to any adopting project waiting on EN-MV9GSKJYWB8L (BLOCKED).
- None of the full-suite PR runs met five minutes: C3 ran 589–780 s (JSON `statistics.C3_full_PR_s`).
- A single file now exceeds five minutes on its own: 306.3 s in #411. So adding runner capacity (option E) cannot reach the gate unless the suite's shape changes first. The report states this; the comparison should say it outright when it rejects E.
- The 10 h 6 min of holds is real (`batches/2026-10-15-1/REPORT.md:20-24`). But 9 h 11 min of it was overnight, so D recovers mostly unattended hours.

## 2. Does it already exist?

- **D is not new.** It is BF-MV99IN272TUE, already TODO (`backlog/bf-mv99in272tue.md`). It needs prioritising, not minting.
- **A3, A4 and A5** are the 17 Oct proposal's F6, F5 and F7. The note admits this, so the comparison should cite them as existing unminted proposals, not as new options.
- **Verified in code:**
  - CLI `init` runs a dry run before `initProgram` (`chain/program.mjs:621-624`), while the exported function goes straight to check and init (`:143-148`).
  - chain-isolation re-runs three files and snapshots the scratch repo (`tests/chain-isolation.test.mjs:14,39-41`).
  - The proof judge accepts only `pull_request` evidence (`chain/base-verdict.mjs:74`).
  - The audit never re-runs `npm test` (`ops/acceptance_evidence.mjs:14`).
  - No concurrency flag is set (`tests/helpers/ci-shard.mjs:43`).
- The attempt ratios match the JSON (`quality`: 22/15, 15/10, 6/4).

## 3. What is wrong or unverified?

- **The "no merge queue" inference is weak.** `main-rules.json` comes from the effective-rules API, which as far as I know returns ruleset rules only. A merge queue set through classic branch protection would not show up there (not checked here). The stronger evidence is zero `merge_group` runs among 81, but that covers only this window. Keep it as "not in the path during the window", not "not enabled".
- **The prediction scoring is too strict in one place and too loose in another.**
  - P1 is marked "not measurable", yet 589–780 s run-to-ci-ok is 9.8–13 min, and #404's push span (830 s) differs by only 4 s. P1 roughly holds.
  - P6 is marked "not causally measurable", but serial time went from 1,098 s (17 Oct snapshot) to 1,296–1,344 s. The suite got slower during #6–#13, and that should be stated.
  - Four of six predictions are labelled fail or unmeasurable. That makes the "three failures trigger a revision" rule almost meaningless.
- **Serial totals vary 38% within C3** (976–1,344 s). That undercuts F's assumed margin of "up to 20%" and A1's "-240 s" estimate. Any A1 measurement needs several runs.
- **The outside report's 241 s floor is stale.** Its file figures (241/213 s) predate #411's 306/219 s.
- **The 13 s / 59-process figure and the ~400 s attribution are still unreproduced.** Both documents label them correctly.

## 4. Biggest risk and smallest worthwhile version

**Risk:** the combined decision gets treated as settled, and #14 closes on a provisional report. RS-MVA7HZQGJ4PK AC1 explicitly asks for merge-to-next-unit delay, accepted units per elapsed hour and a pre/post comparison. The report says the first two are unknown and gives no window comparison. That is honest, but it means AC1 is not met. AC3 (suite) has not run. On top of that:
- #13 has local AC2 failing (2392/2393) with no waiver.
- The coordinator cannot steer the PR #413 worker, because Ghostty access was refused.
- There is no approved finite qualification plan.

The labelling ("provisional", "insufficient-evidence", gates false in JSON `gates`) is correct. Closure is blocked by these four items, not by wording.

**Smallest version:** one A1 change measured over at least 3 hosted runs. It should keep two CLI refusal cases (`program-check.test.mjs:325-338`), and nothing else should change. It is the only option that lowers the 306 s floor, and it is test-only.

## 5. Is the decision justified?

- **"Insufficient-evidence" for #14 is justified.** The underfilled C3 cohort (four accepted units), the missing qualification stage and the failing #13 all support it.
- **Keeping the options note Parked is justified.** Its parking condition (report in, then Socrates) is now met, but the user has barred minting. The next state should be "ready for operator decision on D priority and A1".
- **Required fixes before the comparison is dispositioned:**
  - Correct the P1 and P6 scoring.
  - Soften the merge-queue claim.
  - Note that D already exists as a task.
  - Add AC1's unmet items to the report's "Completion still required" list.
