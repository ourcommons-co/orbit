---
id: T-MW4MLLNMF9TJ
title: "Einstein v2 scanners: pattern keys over CI causes and orchestrator events, failure signatures, RRR and verification strength"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLK980RH3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/einstein_scan.mjs computes, without a model: pattern_key recurrences counted in attempt families with the 3 occurrences / 2 tasks / 30 days rule; failure signatures (verifier cause, agent-causal, mechanism); RRR over each PR's ## CI attempts causes; verification strength (none, agent, tool, customer) per landing; and orchestrator events (catch-up merges, appended plan revisions, gate escalations, replan-required, lander evictions). It writes candidates only; briefs-report reads drain run folders."
    check:
      command: test -f tests/einstein-scan.test.mjs && node --test tests/einstein-scan.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/EINSTEIN.md documents the scanners and that promotion is a PR with next-window numbers.
    check:
      command: grep -q 'pattern_key' docs/EINSTEIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.48667, session: a924a376-1d3b-46cd-8be8-aaa9e8135875, usage: { input: 40, cache_creation: 191927, cache_read: 2682071, output: 70734 }, context_pct: 20.9 }
---

**Why.** LLM self-judgement of traces found 41.7% of real failures, 83.3% with executable tests in the loop
(HarnessPro); six appended reminder rules took compliance from 100 to 80.7 (HarnessX); harness edits evolved on one
benchmark dropped another from 94 to 32 (continual-evolution forgetting). Promotion is therefore executable, family-aware
and replace-by-id. §8 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md) (agreed points a–e).

**What.** Scanners and the candidate file; admission gates and the promotion PR are EN-3.

## Agent decisions

Agent decision (2026-11-08, yolo): an occurrence is an attempt family, a task and its retries, and `tasks` counts only families that name a task, with a gate decision's `inputs_hash` standing in for its task. Why: the plan says retries are one family in every count, and a decision row names no task. Alternatives: count raw rows and require 2 tasks (rejected: one stubborn task and one other would pass, which is what families exist to stop); treat each pull request of a task as its own family (rejected: a second pull request for one task is a retry).
Agent decision (2026-11-08, yolo): the 30 days are the window ending at the scan, not any 30-day span in history. Why: a candidate should say what recurs now, and a fixed window gives the next-window comparison its edges. Alternatives: any sliding window (rejected: a pattern fixed months ago would stay a candidate); calendar months (rejected: counts would reset at a month boundary).
Agent decision (2026-11-08, yolo): `customer` is an approving review by someone other than the author and not a bot, `tool` is `ci-ok` passing, and `agent` is the body's last CI attempt saying success. Why: the plan names the four levels without defining them for a landing, and these are the facts a merged pull request carries. Alternatives: read `tool` from the body's `## CI evidence` (rejected: that is the agent's word); read `customer` from a new operator record (rejected: nothing writes one yet).
Agent decision (2026-11-08, yolo): pass^k in briefs-report is pass@1 to the k, per pack revision. Why: a drain runs each task at most twice and stops at the first landing, so repeated trials of one task do not exist to count. Alternatives: the share of tasks landing within k attempts (rejected: that is a different measure, and k is capped at 2); per-task trials (rejected: no such data).
Agent decision (2026-11-08, yolo): the drain's `launched` row now records `replan`. Why: `replan-required` reached only the note, so no scanner could count it. Alternatives: parse the note files (rejected: prose); read `fence-state.json` (rejected: disposable, and removed on the next match).
