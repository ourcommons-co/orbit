# Socrates (Claude) on overlap-local-suite.md

Author: Codex. Reviewer: Claude (opus).
Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718.
Reviewed draft SHA-256: 1571e414befd131e5f8f8f1cd48930b6fa65e28e6898d7335fd1312192623706.
One read-only critique turn through ops/socrates.mjs reviewTurn,
2026-10-19T07:08:35.208Z, 1.2 minutes.
Context: this task's worktree. The exported review API preserves the provider/tool restrictions
and saves the review here; the CLI publisher targets the main checkout.

## 1. Is the problem real, and for whom?

Yes. Every BATCH or Ops unit waits for the local suite and then for hosted CI, one after the other. The note's figures check out against the records: L is 697.603 s and 703.466 s (`validation-after-optimisation.json:16949,16956`), and A1 waited 22 minutes in the queue before a 661.8 s suite (`backlog/archive/ch-mvemuce0j54r.md:104-105`). The cost falls on the operator's wall-clock time and on how many units a session can finish. It is not a correctness problem.

## 2. Does it already exist?

Not as overlap. Two existing pieces are close to it:

- **Tested-tree reuse** (`docs/BATCH.md:62-74`) already skips the matrix when a proof matches the tree. It only applies on main pushes, as the note says.
- **The 1.35 reversal rule** belongs to EN-MV9GSKJYWB8L (`backlog/en-mv9gskjywb8l.md:31,85`). That task is still BLOCKED (`:5,13`).

RS-MVEUZHJ0KP7D (`backlog/rs-mveuzhj0kp7d.md`) asked exactly the questions the note answers. Nothing duplicates it.

## 3. What is wrong or unverified?

**Verified:**
- PR scope uses `git diff --name-only "$BASE...$HEAD"` (`.github/workflows/test.yml:87`).
- The backlog-only shortcut needs every changed file to be under `backlog/` (`:91`).
- Branch runs cancel each other (`:15-17`).
- The audit runs on `BASE..HEAD` (`:201-203`).
- The audit "gates nothing" (`docs/BATCH.md:171`).
- The closure-commit counterexample has already happened once. A1's closing commit touched only backlog files and still got its own hosted run (`ch-mvemuce0j54r.md:98-99`). This is the note's strongest evidence, and it doesn't cite it.

**Not verified or questionable:**
- **The 17/10 = 1.70 figure.** I could not find a stored total. The JSON has per-PR `full_suite_publications` fields and separate `ci_attempts: 1` rows (`:17984ff`), so the total must be re-counted by hand.
- **The meaning of 1.70.** If 1.70 is right, today's serial flow is already over 1.35. Either the reversal rule is already tripped, or the note is counting a different quantity than EN's "CI attempts per pull request." The note picks a metric definition without saying so. It should either settle the definition or flag the gap to the operator.
- **Hosted C values of 589 s and 734 s.** These fit `pr_open_to_merge_s` (596 s and 745 s, `:204,219`), but the note doesn't point to the job rows they came from.
- **The cost table counts the early hosted run only as waste.** A1's hosted run failed on shard 1 (`ch-mvemuce0j54r.md:96`), and 9 of 25 local attempts were red. An early draft run would surface a hosted-only failure about Q+L sooner and shorten the fix loop. The note never weighs that benefit against the extra publication.

## 4. Biggest risk and smallest version

**Biggest risk (if built):** a green early `ci-ok` merges, or gets marked accepted, while the local run is still pending. Draft status and `--match-head-commit` reduce this but don't enforce it, which the note admits.

**Smallest version worth building:** not a brief change. It is narrow cross-head reuse on PRs. When the only change since a green, verified head is under `backlog/`, reuse that head's matrix evidence and run only the closure audit. This cuts C2 to almost nothing:
- It recovers most of the overlap saving.
- It also removes the extra run in today's serial flow whenever closure lands as a separate commit, as A1's did.

The note waves this off as needing a "separate design and trust review." That is correct, but it should be minted as the follow-up idea. It changes what evidence is trusted, so it goes to the operator.

## 5. Is the decision justified?

**Deferring is justified.** The closure commit really does trigger a second full matrix on today's protocol (`test.yml:87,91`; A1's PR #418 showed it), so a briefs-only reorder saves no wall time. It also adds hosted runs, which works against the 1.35 rule.

Two weaknesses:
- **Length.** About half the note designs a merge-hold protocol it then recommends not building. That is defensible, because the task asked for it, but it buries the key point: a backlog-only closure commit forces a full rerun.
- **"No execution task is minted."** This throws away the one lead the study found. Park the cross-head reuse idea as operator-owned rather than ending with nothing.

Fix the 1.35 metric question before landing. As written, the note implies the reversal rule has already fired under the current serial order.
