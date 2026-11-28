# Program 2026-10-23-1, stage `design-map`: end-stage report

Stage outcome asked for: ten units land on Codex. Five features are proved on fixtures, then five research reports
land under docs/research/, each with its measurement or its recorded refusal and route.

Result: **ten of ten units accepted**, in one run, `2026-10-23-1-design-map-0-1`, on Codex (`gpt-6.1-sol`). It ran
from 04:48Z to 10:34:06Z. **Nine tasks closed, and one ended routed with its refusal recorded** (RS-MVIX286BB6JA).
Units 1-5 landed the features (#667-#671). Units 6-10 landed five research reports:

- docs/research/design-map-lexical.md (#672)
- docs/research/design-map-embedding-text.md (#673)
- docs/research/design-map-fusion.md (#674)
- docs/research/design-map-rerank-inputs.md (#675): the BGE comparison is refused and routed, and the other
  comparisons are preserved
- docs/research/design-map-rfc-value.md (#676): the RFC pilot is at its ceiling after a 10/10 closed-book headroom
  check

The stage is `clean: false` only because the ten-unit run ended `unit-cap` rather than `plan-complete`
(T-MVKKONFKTT2K). Every surface check is empty, and nothing held or throttled.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Disposition |
|---|---|---|---|---|---|---|
| 1 | EN-MV8S57WOV4AV | #667 | c56d9cc | 40066272546, fd51b8d, success | 3 | accepted, task closed |
| 2 | EN-MVIX28BVLXCC | #668 | 0bfdd68 | 40067492291, 58fa26c, success | 1 | accepted, task closed |
| 3 | NF-MV7VML6J6AQS | #669 | 2839264 | 40069256088, da4680e, success | 1 | accepted, task closed |
| 4 | NF-MV8S56YKIKB1 | #670 | 0d68533 | 40072062546, 7c964f4, success | 1 | accepted, task closed |
| 5 | NF-MVIX28HAS241 | #671 | 99d413a | 40074147793, d5784a2, success | 1 | accepted, task closed |
| 6 | RS-MVIX27UPZMT1 | #672 | 690bf07 | 40076293419, 2de75f4, success | 1 | accepted, task closed |
| 7 | RS-MVIX27PJWTAO | #673 | 7773037 | 40078944680, 9c4f5b3, success | 1 | accepted, task closed |
| 8 | RS-MVIX280KQR8R | #674 | 84d2aa8 | 40080744981, f07ff5e, success | 1 | accepted, task closed |
| 9 | RS-MVIX286BB6JA | #675 | de194f7 | 40082858481, b053e55, success | 1 | accepted; task routed ops |
| 10 | RS-MV8S57I9WI22 | #676 | f70d0ce | 40085636455, 6eb60c5, success | 2 | accepted, task closed; minted T-MVM8EKSDADNQ |

Skipped, superseded or unfinished units: none. `program next` logged every acceptance and surface check
mechanically.

## CI publications

- **This stage:** 13 publications over 10 PRs, **1.30**, and every rolling-window unit is this stage's.
  - #667 had two fix rounds. The first was chain/program_brief.mjs:30, the program-brief budget at
    tests/program-brief.test.mjs:205 (16436/16400). The second was the program-entry compatibility at
    tests/ops-tooling.test.mjs:1006.
  - #676 had one test fix round: tests/review-inventory.test.mjs:120 R16, missing research-asset coverage
    registrations. That is the class T-MVI3JWQZ7FET's reader rule covers after `orbit update`.
- **Program so far** (67 accepted units): 77 publications, 1.15.

## The route

RS-MVIX286BB6JA (unit 9) needs `BAAI/bge-reranker-v2-m3`. It is absent from the prepared runtime and the local
Hugging Face cache, which holds `bge-reranker-base`, `ms-marco-MiniLM-L-6-v2` and the embedders. The boundary
checked this against batches/p12-design-map/PLAN.md:164: an alternative may be measured only from a model folder
the task names, or from a download the operator approved in the task. The task approves neither, so the route
stands, as the program's 2026-10-23 decision on these measurements foresaw. The operator's choice: supply the
folder, or approve a scratch-only download.

## Cost, time and metrics

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 1.89 |
| Boundary during the stage (unit 9's route) | 3.82 |
| **Stage, known** | **5.71** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 10 / 83) | 144.58 |
| Variance, known | **−138.87 (−96 %)** |

The briefs-tooling-2 stage-end session (USD 1.83), which started this stage, is counted there. Wall clock from
`stage-start` (04:48:03Z) to `run-ended` (10:34:06Z) was 5 h 46 min.

| Metric | Value |
|---|---|
| accepted_units | 10 |
| window | 04:48:03Z to 10:35:19Z, 5.79 h |
| **accepted_units_per_hour** | **1.728** |
| **boundary_usd_per_accepted_unit** | **null** (launched 2, ended 1, this session live); the ended one gives USD 0.38 |
| first_pass_share, retries, skipped_units, surface_mismatches, conflicts | 1, 0, 0, 0, 0 |
| escalations | ops 1 (RS-MVIX286BB6JA, open) |
| plan_churn | 0 |
| cache_rate | 0.986 |
| usage_coverage | runs 1/1, launches 10/10 |

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-design-map-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at f70d0ce. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #667 | 55 | 46 | 24 | 43 | 168 |
| 2 to 3 | #668 | 54 | 36 | 20 | 31 | 141 |
| 3 to 4 | #669 | 160 | 48 | 22 | 29 | 259 |
| 4 to 5 | #670 | 63 | 36 | 27 | 32 | 158 |
| 5 to 6 | #671 | 17 | 43 | 27 | 38 | 125 |
| 6 to 7 | #672 | 63 | 28 | 32 | 34 | 157 |
| 7 to 8 | #673 | 86 | 37 | 23 | 25 | 171 |
| 8 to 9 | #674 | 31 | 42 | 36 | 47 | 156 |
| 9 to 10 | #675 | 106 | 41 | 28 | 54 | 229 |
| Mean of 9 transitions | | 71 | 40 | 27 | 37 | 174 |

Reading: the mean total is −72 s against the baseline. Only 3 to 4 exceeds it, on A (160 s, ci-ok to unit-end).
Each phase is an observation, not a measured effect.

## Tasks, found work and decisions

- **Closed**, re-closed at this stage end with `backlog_cli.mjs done <id> --run 2026-10-23-1-design-map-0-1 --unit
  <n>`: EN-MV8S57WOV4AV (1), EN-MVIX28BVLXCC (2), NF-MV7VML6J6AQS (3), NF-MV8S56YKIKB1 (4), NF-MVIX28HAS241 (5),
  RS-MVIX27UPZMT1 (6), RS-MVIX27PJWTAO (7), RS-MVIX280KQR8R (8), RS-MV8S57I9WI22 (10).
- **Routed:** RS-MVIX286BB6JA, ops. **Transferred, superseded:** none.
- **Minted:** T-MVM8EKSDADNQ (slot 14, unit 10, in #676), "Repair live RFC PROCEDURE labels rejected by map
  validation". The configured live map has 32 PROCEDURE directives that the current RFC label validator rejects.
  The task is operator-owned and routed ops, because the live corpus lives outside the repository and its
  replacement needs the operator's approval. Lint passes and the task is `ready`. Fourteen of 50 slots are used,
  and no discovery is unreconciled.
- Agent decision (2026-10-24, yolo): let RS-MVIX286BB6JA's ops route stand without a lane hold. Why: the plan's own rule requires an operator-approved model source, and unit 10 did not depend on it. Alternatives: download the model from the boundary (rejected: the plan requires the operator's approval in the task); skip the comparison and close (rejected: AC1 names it).

## Risks and next

- **The `status` rename lands before the Claude stages.** The next stage, ops-features, runs Claude agents (Opus
  5.5), whose tool shell here is zsh. Until T-MVLWPCI3M22F (the `status` rename in chain/briefs/AGENT.md) lands, each
  unit start can fail once on the read-only `status`.
- **Claude's 7d window.** It read 75 % at the last re-plan, resetting 2026-10-26T17:59:59Z. Admission reads headroom
  before each start.
- `program next` gives `stage-end`, then `stage-start` for `ops-features` (seven Opus 5.5 units).
