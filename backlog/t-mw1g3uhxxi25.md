---
id: T-MW1G3UHXXI25
title: "Record ci_attempts and first_pass by the contract's definition in BATCH, and recompute rows since #727"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: agent, via: einstein, note: "~/orbit-dev-ideas/einstein/2026-11-04-signal-scan-8cde3701/PROPOSALS.md", run: "2026-11-04-signal-scan-8cde3701" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a merged PR whose branch history holds one green `test` run on pull_request, a `design-map PR record` run from a body edit (finished or still in progress), and a later `test` rerun after the first green ci-ok, `orbit chain ci-rounds --pr <n> --json` prints ci_attempts 1 and first_pass true. The test fails against the old counting and is named for the body-edit case."
    check:
      command: "grep -q 'body-edit' tests/chain-ci-rounds.test.mjs && node --test tests/chain-ci-rounds.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "When gh fails, history is incomplete or no ci-ok has succeeded, the command says so and reports both fields unknown; nothing guesses a count. A PR that is queued and not yet merged is measured through now, so a missing merged_at is not treated as incomplete metadata."
    check:
      command: "grep -Eq 'unavailable|incomplete' tests/chain-ci-rounds.test.mjs && grep -q 'queued' tests/chain-ci-rounds.test.mjs && node --test tests/chain-ci-rounds.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Both counting sites in section 3 of chain/briefs/AGENT.md use the shared command and leave ci_attempts out when it reports unknown; neither uses `gh run list --branch` to count."
    check:
      command: "! grep -Eq 'gh run list --branch' chain/briefs/AGENT.md && grep -q 'orbit chain ci-rounds' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "chain/program-runtime.mjs takes ci_attempts for unit-accepted from the same reader built on ciRounds, with no second definition; a test with a body-edit run in the fixture history pins it."
    check:
      command: "! grep -q \"'run', 'list', '--branch'\" chain/program-runtime.mjs && grep -q 'body-edit' tests/program-runtime.test.mjs && node --test tests/program-runtime.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    text: "`node ops/backlog_ci_reconcile.mjs --since-pr 727` compares each recorded row with a PR number at or above 727 against ciRounds evidence and prints recorded and recomputed values per PR; `--write` rewrites ci_attempts and first_pass in the task files. After this task's rewrite it exits 0: every row with evidence matches, and rows without evidence are listed and left alone. It exits 1 on a mismatch and 2 when GitHub is unavailable, never reporting a match it did not read."
    check:
      command: "node ops/backlog_ci_reconcile.mjs --since-pr 727"
      expected_exit: 0
  - id: AC6
    done: true
    text: "The task body has a `## Recompute result` section, repeated in the PR body: the before/after table, rows left unknown, how much of the post-#727 rise remains after correction, and the recomputed attempts per PR over the latest ten accepted units against the 1.35 rule. If that value is above 1.35, the section says so and the task is routed to the operator; this task does not apply the reversal. If the recomputed values equal the recorded ones, inflation was refuted as the cause and the section says that instead."
    check:
      command: "grep -qs '^## Recompute result' backlog/t-mw1g3uhxxi25.md backlog/archive/t-mw1g3uhxxi25.md"
      expected_exit: 0
  - id: AC7
    done: true
    text: "docs/PROGRAM.md no longer tells a boundary session to sum `gh run list` attempts, docs/BATCH.md and docs/CONFIG.md name the shared command and the cutover (recorded rows below PR 727 keep the older branch-wide count), bin/orbit's usage lists `ci-rounds`, and a changelog fragment (changelog.d/t-mw1g3uhxxi25.md, which `orbit changelog compile` folds into CHANGELOG.md's [Unreleased]) says what the next `orbit update` changes."
    check:
      command: "! grep -q 'gh run list --branch <unit-branch>' docs/PROGRAM.md && grep -q 'ci-rounds' docs/BATCH.md && grep -q 'ci-rounds' docs/CONFIG.md && grep -q 'ci-rounds' bin/orbit && grep -q 'ci-rounds' changelog.d/t-mw1g3uhxxi25.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.107332, session: 39330040-ea19-497d-8b3c-23ba98aea662, usage: { input: 119, cache_creation: 161414, cache_read: 8960021, output: 51177 }, context_pct: 19.1 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: BATCH CI accounting and historical actuals still need correction, and the retained program-runtime reader must share the same definition while commands remain runnable.

BATCH units record `ci_attempts` differently from the contract, and the recorded series changed at #727 as a result.

`docs/CONFIG.md:315` defines `ci_attempts` as executed attempts of the PR's `test` workflow on `pull_request`, through
the first successful `ci-ok`, and `ciRounds` (`ops/backlog_ledger.mjs:79`) does that. `chain/briefs/AGENT.md:372` and
`:428`, `chain/program-runtime.mjs:196-198` and the procedure at `docs/PROGRAM.md:1398` instead sum every non-cancelled
run on the branch, with no workflow filter and no stop at first green. `.github/workflows/design-map-pr.yml` runs on
`pull_request: edited`, and the brief edits the PR body at `AGENT.md:425` just before counting, with a jq filter that
keeps a run still in progress. `ops/backlog_cli.mjs:531` then sets `first_pass` false when the count exceeds 1.

Readers: `ledger --gate first-pass` and routing medians (dispatched rows use the strict definition, unit rows the
loose one), `orbit chain briefs-report`, the 1.35 reversal rule at `docs/BATCH.md:819`, and lane promotion in
`docs/plans/program-throughput/PLAN.md:83`.

## Evidence

From PROPOSALS.md P1, ledger actuals by PR range (rows, mean ci_attempts, first_pass true, commits per PR): below 400:
49, 1.14, 42, 1.49. 400-599: 41, 1.24, 32, 1.22. 600-726: 73, 1.19, 60, 1.78. 727 and up: 23, 2.74, 4, 2.43.
Transcripts show `design-map PR record` in raw `gh run list` rows. PRs 825, 815 and 836 recorded 2 with one listed run.
Actions run lists were not read, because `gh` was unavailable to the investigator, so the bias size is unmeasured.

Root-cause hypothesis, to confirm: non-test runs, mostly from the brief's own body edit, enter the BATCH count.
Competing cause, not excluded: the post-#727 cohort really had more fix rounds, since commits per PR also rose. Taking
1 off each row still leaves a mean near 1.74, so part of the rise may be real. The recompute separates the two.

## Decisions

Operator decision (2026-11-04): graduate P1 with solution A: one shared reader built on `ciRounds`, used by the brief and `program-runtime`, with a recompute of rows since #727.
Operator decision (2026-11-04): rewrite the recorded rows since #727 in the committed actuals, with a before/after table in the PR body; this is the operator's approval for that one-time rewrite. Rows whose GitHub history is missing are left alone and listed.

## How

- `ledgerCi` in `ops/backlog_ledger_ci.mjs` already holds the paginated GitHub read, but it only fills rows where both
  fields are null, and it requires `merged_at`. Factor out a per-PR read that both the ledger and the new
  `chain/ci-rounds.mjs` use; keep `ciRounds` as the only definition. `chain/` already imports from `ops/`.
- `program-runtime`'s reading takes an injected `read`, so its tests can stub the GitHub calls.
- Both `AGENT.md` sites are in section 3, so this is one brief section for `orbit chain briefs-report` attribution. The
  brief change alters the brief hash, which is what the pairwise comparison needs.
- `first_pass` from a `test-failure` health line (`actualsOf`, `ops/backlog_cli.mjs:531`) stays as it is for new rows.
- The reconcile tool needs `gh` access and stays inside `ledgerCi`'s call limits per run, or reports what it could not
  read. Run it from a session with `gh` access; an Einstein or brainstorm sandbox has none.

## Tests

- `tests/chain-ci-rounds.test.mjs` (new): the body-edit case of AC1, an in-progress body-edit run, a rerun after first
  green, a billing refusal with no executed steps, a failed then green test run (2, false), `gh` failure, incomplete
  history, and a queued PR with no `merged_at`.
- `tests/program-runtime.test.mjs`: a merged reading with a body-edit run in the fixture history.
- `tests/batch-briefs.test.mjs`: the rendered brief uses the shared command at both sites.
- Fixtures for the reconcile tool: a mismatch exits 1, `--write` then exits 0, a row with no evidence is listed and
  untouched, and `gh` unavailable exits 2 with no write.

Related, all archived: T-MVICZO3ZWZCK, EN-MV6CIQEYYNCM, EN-MVIXIGN5E16S. The first_pass series is also the outcome
metric the test-reliability family needs (`docs/research/test-reliability.md`).

## Root cause

Reproduced first (2026-11-12), against the parent commit 9f146ef2: a program fixture whose `gh run list --branch`
held one green `test` run and one `design-map PR record` run recorded `unit-accepted` with `ci_attempts: 2`
(expected 1); the brief's jq over `[test success, design-map in progress]` printed 2.

Hypothesis (stated before the fix): non-`test` runs, mostly the `design-map PR record` run that the brief's own
PR-body edit starts (`pull_request: edited`), enter the BATCH count, because `chain/briefs/AGENT.md` section 3 and
`chain/program-runtime.mjs:196` sum every non-cancelled run on the branch with no workflow filter and no stop at the
first green `ci-ok`. Confirmed if the recorded rows from #727 up are higher than ciRounds over the same GitHub history
and the raw run lists show design-map runs; refuted if they are equal.

Evidence that confirmed it: `gh run list --branch fix/p13-ops-fixes-unit-2` (PR 825) lists one `test` run and two
`design-map PR record` runs; PR 809 lists two `test` runs (failure, success) and three design-map runs, recorded 4,
ciRounds 2. Over all 23 rows, 19 were higher than ciRounds and none lower.

Fix: one per-PR read (`prCiRounds` in `ops/backlog_ledger_ci.mjs`, built on `ciRounds`) behind the ledger,
`orbit chain ci-rounds` (the brief's two sites) and program acceptance, so only the `test` workflow's executed
attempts through the first green `ci-ok` count. `node ops/backlog_ci_reconcile.mjs --since-pr 727 --write` rewrote the
recorded rows.

## Recompute result

`node ops/backlog_ci_reconcile.mjs --since-pr 727` read all 23 recorded rows with a PR at or above 727 (2026-11-12);
19 differed and were rewritten, 4 already matched. Rows left unknown: none (every row had complete `test` history
with a green `ci-ok`).

| PR | Task | Recorded ci_attempts / first_pass | Recomputed |
|---|---|---|---|
| 809 | T-MVKKONFKTT2K | 4 / false | 2 / false |
| 810 | T-MVKWCNE3KLOQ | 1 / true | 1 / true |
| 811 | T-MVMHTTQI4RG8 | 6 / false | 3 / false |
| 812 | T-MVMHTTHM2JNQ | 2 / false | 1 / true |
| 813 | T-MVNDEFOWDIRF | 4 / false | 2 / false |
| 814 | BF-MVNDHDIGBEV5 | 2 / false | 1 / true |
| 815 | T-MVQBS29NWSAF | 2 / false | 1 / true |
| 816 | BF-MVLHWQVF83I6 | 1 / true | 1 / true |
| 818 | T-MVKXJZQ2138Y | 1 / true | 1 / true |
| 819 | T-MVKYS8COSVC5 | 5 / false | 2 / false |
| 820 | T-MVNF9LEZUQLE | 3 / false | 1 / true |
| 821 | T-MVNSUQS6JGV7 | 3 / false | 1 / true |
| 823 | T-MVKBJ48KMOHE | 6 / false | 2 / false |
| 825 | T-MVKEMZVU3KWT | 2 / false | 1 / true |
| 826 | T-MVKFJWNQJ2H4 | 2 / false | 1 / true |
| 827 | BF-MVOYJJ4WSH0U | 2 / false | 1 / true |
| 829 | T-MVOUP2I44MI1 | 2 / false | 1 / true |
| 830 | T-MVQDHN20F4NJ | 2 / false | 1 / true |
| 831 | T-MVQ64TR85VYV | 3 / false | 1 / true |
| 832 | BF-MVOOB8PGIOLP | 2 / false | 1 / true |
| 834 | T-MVOB8MOJ54IP | 5 / false | 2 / false |
| 836 | T-MVNF9MAJRL1D | 2 / false | 1 / true |
| 837 | RS-MVNGQRVXFXTJ | 1 / true | 1 / true |

The post-#727 rise was mostly inflation. Mean ci_attempts 2.74 recorded, 1.30 recomputed; first_pass true 4 of 23
recorded, 17 of 23 recomputed. Against the earlier cohorts' recorded means (1.14, 1.24, 1.19), about 0.1 attempts
per PR of the rise remains; those earlier rows keep the branch-wide count, so the remainder is an upper bound, in
line with the rise in commits per PR. The recomputed attempts per PR over the latest ten accepted units (PRs 825 to
837) are 1.10 (recorded 2.30), under the 1.35 rule: the reversal does not apply and nothing is routed to the operator.

## Agent decisions

Agent decision (2026-11-12, yolo): AC7's changelog check reads `changelog.d/t-mw1g3uhxxi25.md` instead of CHANGELOG.md. Why: CI's `orbit changelog check` refuses a direct edit to [Unreleased] and a compile can fold only fragments already on the base, so this PR cannot put the line in CHANGELOG.md; the fragment is the repository's way in. Alternatives: edit CHANGELOG.md [Unreleased] directly (rejected: CI refuses it); run `orbit changelog compile` over every pending fragment (rejected: it still cannot fold this PR's own fragment and rewrites other tasks' entries).
Agent decision (2026-11-12, yolo): program acceptance omits ci_attempts when the history is incomplete or not found (HTTP 404), and stays unknown only when GitHub is unavailable. Why: a project without `test.yml` would otherwise never be accepted mechanically, while an outage still retries. Alternatives: any CI read failure leaves the unit pending (rejected: blocks every project without Orbit's workflow); ignore all CI read failures (rejected: an outage would publish acceptance without its count forever).

