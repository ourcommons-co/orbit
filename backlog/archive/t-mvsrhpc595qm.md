---
id: T-MVSRHPC595QM
title: Re-test Jev 1.14 reranking on a larger fresh design-map query set, sized for the hit@5 McNemar test
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [T-MVRUOQDU6TZU]
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-jev-rerank-larger.md has a '## Pre-registered' section committed before any request is scored. It names a new frozen set of design-scoped logged agent queries that excludes every query of RS-MVROX0P4GQBJ's set, its hash and the map hash; a size fixed before scoring by a stated power calculation (target power, alpha and the assumed gained and lost rates; at T-MVRUOQDU6TZU's observed 11 gained and 4 lost per 60 queries, exact enumeration gives 80% power at alpha 0.05 near 150 to 160 design queries, and 120 gives only 68%), with a floor below which the study stops rather than tops up; the arms (production hybrid + MiniLM stub, and Jev 1.14 pointwise at window 50 with design-map-jev-rerank.md's unchanged question and sha256); pooled blind judgments over every arm's top five by RS-MVROX0P4GQBJ's judge, every entry of a query graded in one turn; the concurrency the p95 is measured at; request and USD ceilings; and the decision rule with an exact McNemar test. Then '## Results' and '## Decision'. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-jev-rerank-larger.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '^## Decision' $f && grep -qi 'mcnemar' $f && grep -q '5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/README.md indexes the report with one line. A committed replay, results and judgments let a committed script recompute every figure without network, and a test checks the question sha256 against every replay record, as tests/jev-design-map-rerank-fresh.test.mjs does. No credential, project, person or home folder appears in the committed files (tests/scan.test.mjs)."
    check:
      command: "grep -q 'design-map-jev-rerank-larger.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Found in T-MVRUOQDU6TZU (docs/research/design-map-jev-rerank-fresh.md). On RS-MVROX0P4GQBJ's 60 fresh design-scoped
agent queries, Jev 1.14 raised hit@5 from 23 to 30 of 60 at window 50 (11 gained, 4 lost) and to 31 at window 100
(13 gained, 5 lost), and nDCG@5 from 0.373 to 0.585 and 0.636, with p95 1,526 ms and 1,914 ms. The registered exact
McNemar test gave p = 0.118 and 0.096, so MiniLM stays. The direction agrees with T-MVQBNLWO24T9's development
result, but at the observed split that study had only about 25% power at its 0.025 threshold. A post-review
sensitivity, grading every entry of a query in one turn, widened the gap (p = 0.049 and 0.041), so the mixed-turn
labels leaned against Jev. Size this rerun by power, not by the point at which the observed split would cross the
threshold: about 150 to 160 design queries for 80% at alpha 0.05, more if 60 queries overstate the effect. 21 of the
60 queries had no useful entry anywhere in the extended pool and cannot separate arms, so expect that share and
size for it.

Wait until the configured design-map query log holds enough new design-scoped searches logged after 2026-10-26,
from sessions that are not map work (RS-MVROX0P4GQBJ's exclusion rules, unchanged), then freeze a new set that
shares no query with RS-MVROX0P4GQBJ's. Queries cluster by session (many are one dispatch's routed queries): keep a
salted hash of each query's session in the frozen set, never the identifier itself, and report a session-clustered
sensitivity beside the per-query test. Run only window 50: window 100 was level with it (4 gained, 3 lost) at twice
the requests and an 86 ms p95 margin. Pool judgments over both arms' top fives from the start and grade each query's pool
in one turn, so no entry is unjudged and no two arms are graded in different turns. Reuse experiments/jev/design-map-rerank-fresh.mjs's door, question, replay keys and budget, and the
judge, rubric and hash order of docs/research/design-map-retrieval-fresh/judge.mjs. Measure the first stage on an
idle machine, or at least record the load. The design map only: project-map queries need their own decision.
Never touch the held-out forty.

## Tests that prove it

- The checks above, and the committed recompute script's output in the pull request.
- A test that recomputes the report's figures from the committed replay, results and judgments, and checks the
  question sha256 against every replay record, as tests/jev-design-map-rerank-fresh.test.mjs does.

Agent decision (2026-10-29, yolo): size 160 (82% power at alpha 0.05 at the observed 11 gained, 4 lost per 60), floor 153 (the smallest set with 80%), waiting for the log and freezing at 160 or on 2026-11-05T00:00Z, whichever comes first. Why: the task asks for 80% power; a floor at the 80% point means the study never runs underpowered again, and a deadline bounds the wait. Alternatives: floor 120 (rejected: 68% power repeats the underpowered test this task exists to fix); no deadline (rejected: an open-ended wait never ends the task).
Agent decision (2026-10-29, yolo): register the rules now and wait in this session for the log to fill, rather than run on the 96 eligible queries the log held. Why: registration before the set exists rules out choosing the set, and 96 queries give only 56% power. Alternatives: run on 96 now (rejected: underpowered); land a registration-only pull request and leave the task open (rejected: splits one pre-registered study across pull requests and dispatches).
Agent decision (2026-10-29, yolo): build windows under a scratch copy of the machine's confined runtime manifest with read-only grants for openssl@3's libssl and libcrypto, as RS-MVROX0P4GQBJ did. Why: the machine's manifest is stale and its sandbox refuses those libraries; a copy leaves every other session's runtime unchanged. Alternatives: run `orbit design-map setup --install` (rejected: rewrites the runtime every session on this machine uses, outside this task); time the first stage unconfined (rejected: not production's path).
Agent decision (2026-10-29, yolo): the session-clustered sensitivity is an exact sign-flip test over sessions, which equals the exact McNemar test when every session has one query. Why: exact, and it keeps the registered test's form. Alternatives: Durkalski's clustered McNemar chi-square (rejected: asymptotic, unreliable with few discordant sessions); a cluster bootstrap (rejected: random and not exact).
Agent decision (2026-10-29, yolo): after the Jev pass stopped on HTTP 429 at query 86 of 160, commit an amendment before any scoring that resumes it once from the stopped query, within the registered ceilings, and report the first-registered reading (inconclusive) beside the amended verdict. Why: the stop came from the provider's rate limit, not from any result, nothing had been read or judged, and a resume completes the registered sample at no cost to its ceilings. Alternatives: report inconclusive and mint a rerun (rejected: discards a frozen, power-sized set for a provider throttle and repeats the wait); rerun all 160 from the start (rejected: 4,300 + 8,000 requests pass the registered 12,000 ceiling).
