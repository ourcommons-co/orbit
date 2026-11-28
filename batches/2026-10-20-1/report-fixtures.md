# Program 2026-10-20-1, stage `fixtures`: end-stage report

Stage outcome asked for: nine units land one after another on the frozen configuration, each pull request recording
its local full suites and CI attempts by cause, and this report prints the collector's ten-run table beside that
record. Result: eight of nine units accepted, one skipped (unit 2, routed ops), one lane hold released by the
operator. The CI configuration stayed frozen: no unit touched `.github/**`, the shard helper or the timing snapshot.

## Units

| Unit | Id | Task | Run | PR | Merge | CI (ci-ok) | Publications | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | ci-evidence-collector | CH-MVFXPHQSKJDS | 0-1 | #453 | 5e1f4ed | success | 1 | accepted |
| 2 | launcher-guard-pgrep | T-MV46V1SL0M3S | 0-1 | #455 (closed unmerged) | none | success on a2d3bcd | 1 | skipped; task routed ops |
| 3 | file-opener-suite-load | BF-MV8253FXXRAX | 0-2 | #457 | 46a3ab6 | success | 1 | accepted |
| 4 | worktrees-hold-age-clock | BF-MVBQBCTS9FW7 | 0-2 | #458 | 2c6dcf7 | success | 2 | accepted |
| 5 | load-wait-notice-clock | BF-MVC2RIVBAL7X | 0-2 | #459 | b9416db | success | 1 | accepted |
| 6 | resident-startup-ack-drain | BF-MVCBI89SXSQ7 | 0-2 | #460 | ddea1df | success | 1 | accepted |
| 7 | pty-teardown-drain | BF-MVEPBTQN4A6M | 0-2 | #461 | 0feab98 | success | 1 | accepted |
| 8 | phase-progress-clock | BF-MVC2RIQE4V7R | 0-2 stopped, 0-3 finished | #462 | 263d70c | success | 2 | accepted |
| 9 | fzf-sibling-producers | T-MVCBNBORMWYQ | 0-3 | #465 | c6c712d | success | 1 | accepted |

Runs: `2026-10-20-1-fixtures-0-1` (units 1–2, ended `test-failure`), `-0-2` (units 3–7, ended `external` in unit 8),
`-0-3` (units 8–9, `plan-complete`). Boundary PRs: #454 (found work after unit 1), #456 (skip unit 2, land its route,
evidence and mints), #463 (route units 8 and 9, lane hold). The operator's #464 released the hold.

## Local full suites and failing-test owners (from each PR's "Local suites")

| Unit | Revision | UTC | Exit | Result | Failing test and owner |
|---|---|---|---|---|---|
| 1 | d759651 | 02:21:31–02:30:03 | 1 | 2503/2504 | tests/base-verdict.test.mjs:334 `main !== trunk`, unowned then; now BF-MVG370I0IZ3D |
| 1 | f1759b8 | 02:30:48–02:39:29 | 0 | 2504/2504 | none (run with CHAIN_REPO_ROOT unset; the leak was shown, not retried blind) |
| 2 | 32647b5 | 03:06:42–03:15:59 | 1 | 2504/2506 | tests/handoff.test.mjs:98 and tests/ops-codex.test.mjs:142, unowned at run time; now T-MVG44YQFNNVZ and T-MVG44YUNBBCO |
| 3 | 337d21c | 03:47:10–03:55:42 | 0 | 2505/2505 | none |
| 4 | b843a73 | 04:13:08–04:21:46 | 0 | 2507/2507 | none |
| 5 | ae99bf3 | 04:38:25–04:47:09 | 0 | 2510/2510 | none |
| 6 | 17835d4 | 05:04:27–05:13:21 | 0 | 2511/2511 | none |
| 7 | 2ac9a74 | 05:33:26–05:42:16 | 0 | 2513/2513 | none |
| 8 | (first attempt) | none | none | none | no suite: history appends blocked by the abandoned load-history lock |
| 8 | a93d4f5 | 06:20:59–06:29:57 | 0 | 2519/2519 | none |
| 9 | f339998 | 06:55:58–07:04:41 | 0 | 2532/2532 | none |

Every suite ran through `orbit load run`, with `orbit load check --json` before and after. Units 3–9 (unit 8's second
attempt) verified their history samples; unit 2's two readings could not be appended (the 2026-10-19 lock, T-MVG3L1VVIZOK).
Standing decision 1 (known-flake stop) was never used: the two reds that occurred were unowned at run time.

## CI publications per pull request, by cause

| PR | Publications | Causes after the first |
|---|---|---|
| #453 | 1 | none |
| #455 | 1 | none (closed unmerged) |
| #457 | 1 | none |
| #458 | 2 | evidence or closure commit (cursor sentinel `- Found: none`), which cancelled the first run |
| #459 | 1 | none |
| #460 | 1 | none |
| #461 | 1 | none |
| #462 | 2 | main integration plus evidence and closure commit, after the operator released the lock hold |
| #465 | 1 | none |

No fix rounds, no flaky retries, no provenance rejections. BF-MVFC51PRDC2J (standing decision 2) did not recur.

## The collector's ten-run table

`node tests/helpers/ci-evidence.mjs --last 10`, run at this boundary (2026-10-20 07:5x UTC):

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s |
|---|---|---|---|---|---|---|---|---|---|---|
| 39384372795 | 465 | 2026-10-20T07:06:17Z | 541 | success | test (ubuntu-latest, 1) | 125 | 1 | no | none | none |
| 39380991987 | 462 | 2026-10-20T06:32:45Z | 429 | success | test (ubuntu-latest, 1) | 10 | 1 | no | none | none |
| 39378304550 | 462 | 2026-10-20T06:04:26Z | 426 | success | test-macos | 14 | 1 | no | none | none |
| 39376502902 | 461 | 2026-10-20T05:44:25Z | 431 | success | test-macos | 69 | 1 | no | none | none |
| 39373845263 | 460 | 2026-10-20T05:14:39Z | 417 | success | test-macos | 29 | 1 | no | none | none |
| 39371503454 | 459 | 2026-10-20T04:48:16Z | 411 | success | test (ubuntu-latest, 1) | 29 | 1 | no | none | none |
| 39369371794 | 458 | 2026-10-20T04:24:06Z | 433 | success | test-macos | 35 | 1 | no | none | none |
| 39369271316 | 458 | 2026-10-20T04:22:56Z | 114 | failure | test-macos | 1 | 1 | no | none | none |
| 39367028628 | 457 | 2026-10-20T03:57:48Z | 373 | success | test (ubuntu-latest, 1) | 10 | 1 | no | none | none |
| 39365011320 | 456 | 2026-10-20T03:34:30Z | 405 | success | test-macos | 10 | 1 | no | none | none |

10 ordinary runs; 10 known first-attempt verdicts; nearest-rank p50 417 s, p90 433 s; flaky reds 0; dependency
delays 0; job-close delays 0. Run 39369271316's "failure" is the cancellation by #458's second publication (every
job cancelled), not a red. Full publications for the window's PRs: 10 attempts over 8 PRs = 1.25 attempts per PR
(selected PRs, not a consecutive-PR release window, as the collector says).

## Tasks

- Closed by accepted units (actuals filled by each unit's `done --run --unit`): CH-MVFXPHQSKJDS, BF-MV8253FXXRAX,
  BF-MVBQBCTS9FW7, BF-MVC2RIVBAL7X, BF-MVCBI89SXSQ7, BF-MVEPBTQN4A6M, BF-MVC2RIQE4V7R, T-MVCBNBORMWYQ.
- Routed: T-MV46V1SL0M3S (ops, open). Its repair and regression are on branch `feat/p7-fixtures-unit-2` (PR #455,
  closed unmerged, CI green); what remains is a local full suite on that head. BF-MVC2RIQE4V7R and T-MVCBNBORMWYQ were
  routed ops for the lock hold and un-routed by the operator in #464.
- Transferred or superseded: none (no re-plan).

## Intake

All found work is outside the program's fixed scope; nothing was admitted.

| Task | Kind | Slot | Origin | Note |
|---|---|---|---|---|
| BF-MVG370I0IZ3D | bugfix | 1 | unit 1 (boundary mint) | base-verdict prefers inherited CHAIN_REPO_ROOT |
| T-MVG3L1RLO06J | bugfix | 2 | unit 2 | sibling ASCII pgrep probes beside non-UTF-8 argv |
| T-MVG3L1VVIZOK | bugfix | 3 | unit 2 | load-history appends fail silently; abandoned-lock recovery (caused the unit 8 hold) |
| T-MVG44YQFNNVZ | bugfix | 4 | unit 2 | handoff clipboard fixture; **claimed blocking, rejected** |
| T-MVG44YUNBBCO | bugfix | 5 | unit 2 | Codex rollout first-title fixture; **claimed blocking, rejected** |
| NF-MVG4OFU8MLYQ | feature | 6 | unit 2 (boundary mint) | verify-intake cannot confirm a claim on a suite-green AC |
| T-MVG580GJALGW | bugfix | 7 | unit 3 | persistent-viewer fixture lifetime |
| BF-MVGBTJ7MX432 | bugfix | 8 | unit 9 | remaining Ops producers restore fzf terminal modes |

- Critical: none. Found-held: none. Operator-minted during the program: none recorded.
- Claimed blocking but rejected: T-MVG44YQFNNVZ and T-MVG44YUNBBCO claimed T-MV46V1SL0M3S AC2; `verify-intake`
  rejected both as "No claim names an unfinished planned acceptance criterion", because unit 2 had been skipped. Had it
  not been, the 120 s verifier limit would have rejected them as incomplete (NF-MVG4OFU8MLYQ).

## Cost and time against appetite

- Appetite: one stage, so its share is the whole `budget_usd` 75 (75 × 9 / 9).
- Settled USD: supervisors 2.48 (0.65 + 1.24 + 0.59), boundaries 1–5 6.75, this boundary about 2.3 at writing, so
  about 11.5 in all, 15% of the appetite (variance −63.5). Agent sessions ran on Codex (gpt-6.1-sol) and are recorded
  as tokens only, so their USD is unknown, not zero; usage covers 9 of 10 launches (unit 8's first agent has none).
- Forecast at planning: USD 33–52. The known spend is below it, but agent USD is not in it.
- Time: stage-start 02:10:47Z to the last acceptance 07:48:58Z, 5 h 38 min, of which the lane hold took 9 min
  19 s (06:07:44Z–06:17:03Z), all of it waiting for the operator. Unit cycle times 21–36 min (median 25 min).

## Metrics (section 11)

- Accepted units 8; skipped 1; superseded 0; retries 1 (run 0-2 after `test-failure`).
- First-pass share 0.875; cost per accepted unit USD 0.31 (supervisor and boundary only; agent USD unknown).
- Surface mismatches 1: #465 added `tests/helpers/sibling-producer-fixture.mjs` and
  `tests/helpers/sibling-producer-pty.py`, which the lane's surfaces do not list. Not frozen files; one lane, so no
  sibling to freeze. Conflicts 0.
- Escalations: ops 1 open (T-MV46V1SL0M3S). Questions 0; interventions 0; plan churn 0 attempted.
- Cache rate 0.98.
- Boundary holds: one lane hold, `f35f302e-7b1d-472b-aa34-e74dc396cc57` (reason route, external: abandoned lock
  `~/.cache/orbit/load-history.jsonl.lock` made 05:53:15Z), released by the operator at 06:17:03Z.

## Decisions and rejected alternatives

- After unit 1: minted BF-MVG370I0IZ3D as intake, not a verified blocker; recorded the member unit as its origin.
- After unit 2: skipped the unit instead of accepting it on green CI under standing decision 1. Owners minted after an
  unowned red would extend the operator's exception, which the program never does. Holding the lane was rejected
  because seven independent units would have stalled. PR #455 was closed with its branch kept.
- After unit 2: ran `verify-intake` when `next` required it, although the PR said it would not be useful.
- After unit 8's first attempt: followed the playbook's route-and-hold for `external`. Rejected: ruling the history
  samples optional and retrying (an improvised retry), and removing the lock from the boundary (Orbit never steals an
  abandoned lock; the cache is the operator's).
- At stage end: accepted unit 9 with the two helper files outside the surfaces, recorded as a mismatch. They are new
  test helpers for the unit's own fixture and touch nothing frozen.

## Open risks and questions

- T-MV46V1SL0M3S: the operator decides whether to finish it from #455's branch (reopen and run a local suite) or
  dispatch it again.
- Abandoned state locks: `acquireStateLock` (plugin/lib/state.mjs) has no stale-lock recovery, so a killed writer
  stops load-history appends until someone removes the lock by hand. It happened twice in two days (2026-10-19 and
  05:53:15Z today). T-MVG3L1VVIZOK is the fix.
- Three fixture flakes found under full-suite load (T-MVG44YQFNNVZ, T-MVG44YUNBBCO, T-MVG580GJALGW) are now owned,
  but not fixed.
- The surface grammar listed helpers by name. A unit that needs a new helper shows as a mismatch, which is noise, not
  a breach.

## Dependencies changed

- T-MV46V1SL0M3S now depends on T-MVG44YQFNNVZ and T-MVG44YUNBBCO (unit 2's reverse edges for its AC2 claims).
- No plan dependency changed; no re-plan.

## Next

Stage `fixtures` was the program's only stage, so the program can end after this report lands. Gate reading for
EN-MV9GSKJYWB8L: eight of nine units landed first-pass or with one bookkeeping republication, on one frozen CI
configuration. In the ten-run window, CI had no flaky reds and 1.25 attempts per PR. The stage needed the operator
once (the lock hold, 9 min); unit 2 is the one open item. The next program can draw from the eight intake tasks
above, the four fixture and lock bugfixes first.

## Intake

### critical

- none

### minted-not-admitted

- BF-MVG370I0IZ3D — base-verdict's configured-base reader prefers an inherited CHAIN\_REPO\_ROOT over the repository it is given
- BF-MVGBTJ7MX432 — Isolate remaining Ops view producers from fzf terminal modes
- NF-MVG4OFU8MLYQ — verify-intake can confirm a blocks claim on a suite-green criterion
- T-MVG3L1RLO06J — Keep sibling ASCII pgrep probes valid beside non-UTF-8 argv
- T-MVG3L1VVIZOK — Expose failed load-history appends and document safe abandoned-lock recovery
- T-MVG44YQFNNVZ — Investigate the clipboard-copy fixture losing copied.txt under full-suite load
- T-MVG44YUNBBCO — Remove the Codex rollout fixture's first-title failure under helper startup delay
- T-MVG580GJALGW — Control the persistent-viewer fixture lifetime across parent scheduling pauses

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- T-MVG44YQFNNVZ — Investigate the clipboard-copy fixture losing copied.txt under full-suite load — No claim names an unfinished planned acceptance criterion
- T-MVG44YUNBBCO — Remove the Codex rollout fixture's first-title failure under helper startup delay — No claim names an unfinished planned acceptance criterion
