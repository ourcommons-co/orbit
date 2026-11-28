---
id: BF-MW4MLJXNXMGW
title: Read the hosted macOS concurrency from config instead of assuming 5
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - T-MW4MLJD5LE74
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: chain/headroom.mjs takes the macOS concurrency from a config key (default 5, the Free/Pro/Team value); with the key at 50 a reading of 6 queued macOS jobs no longer warns. The test, named for macOS concurrency, fails on the parent commit.
    check:
      command: grep -q 'macOS concurrency' tests/headroom.test.mjs && node --test tests/headroom.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.972843, session: 0cdd5836-6c94-4b6b-b688-59d7891f4d6a, usage: { input: 22, cache_creation: 73011, cache_read: 700034, output: 12433 }, context_pct: 8.8 }
---

**Why.** The organization is on Enterprise Cloud, so hosted macOS concurrency is 50, not the 5
`chain/headroom.mjs` assumes (operator, 2026-11-06, recorded in the options report for T-MW3D1IG4VN7T). The governor in
EN-2's lander must treat macOS as a dollar limit, not a slot limit (§4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md)).

**What.** A key in the machine or project config (name it in docs/CONFIG.md), default 5; Orbit's own `.orbit/config.json`
sets 50. Reproduce on the parent commit first (kind steps). CHANGELOG line (adopter-visible default stays 5).

**Reproduced (parent 501a56dc).** `node --test --test-name-pattern='macOS concurrency' tests/headroom.test.mjs`: both
new tests fail, the first with `actual: ['headroom-ci'], expected: []` for 6 queued jobs with `macosConcurrency: 50`;
`validate` refuses the key as `chain.headroom.macosConcurrency: unknown`.

**Hypothesis.** The limit lives only as a comment beside `ciWarnRuns: 4` (`chain/headroom.mjs:60`): the warning at
`chain/headroom.mjs:416` compares against a number derived by hand from five, and `thresholdsFrom` has no input that
carries the concurrency. Confirmed if deriving `ciWarnRuns` from a `chain.headroom.macosConcurrency` key turns the test
green with the default still 4; refuted if the warning still fires with `ciWarnRuns` at 49.

**Cause (confirmed).** The hypothesis held: `ciWarnRuns: 4` was a hand-derived constant for a limit of five, with nothing
to set the limit itself. `thresholdsFrom` now derives it, one under `chain.headroom.macosConcurrency` (default 5, so 4
stays the default), and an explicit `ciWarnRuns` still wins. With the key at 50 the threshold reads 49 and the 6 queued
jobs no longer warn; Orbit's own `.orbit/config.json` sets 50.

**Siblings.** No other code holds the limit: `ciWarnRuns` is read only at `chain/headroom.mjs` through `thresholdsFrom`,
which every caller uses. `readCi` counts all workflow runs, not macOS jobs, which matters more now pull requests run no
macOS; listed as found work in the pull request, not minted.

Agent decision (2026-11-07, yolo): the key is `chain.headroom.macosConcurrency` and `ciWarnRuns` derives from it unless set. Why: the map's convention puts host and plan limits under `chain.headroom`, validated by the loader, and adopters' `ciWarnRuns` keeps working. Alternatives: a machine-file key (rejected: the plan belongs to the project's organization, and thresholds do not read the machine file); replacing `ciWarnRuns` outright (rejected: breaks adopters' configs and the documented default).
