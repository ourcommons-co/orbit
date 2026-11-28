---
id: RS-MUY1K1B03Y5Y
title: "Evaluate Jev retrieval against the complete Orbit research workflow"
type: RS
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 3
depends_on: ["RS-MUY1K15A6WRR","EN-MUW7DO14XE9G"]
blocked_reason: null
created: 2026-10-07
summary: "Run the bounded, frozen comparison and decide whether Jev saves real prior-work research effort while preserving relevant tasks and contrary decisions. Report adoption, rejection or insufficient evidence without enabling production behavior."
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Produce docs/research/jev-results.md and a sanitized machine-readable result bundle consumable by experiments/jev/cli.mjs evaluate. Record corpus/fixture/source revisions, exact model and rubric versions, dated provider prices, execution settings and every exclusion. Score the frozen development and held-out partitions separately. Tune only on development data and freeze the policy before test inference. The offline evaluate command reproduces reported metrics from the result bundle; tests reject missing expected cases and mismatched source/model versions."
    check:
      command: "node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Compare three arms on representative paired research requests: existing agent search, lexical-only candidate assistance and Jev-assisted candidates. Use equivalent starting evidence, required reads, model/settings and output obligations; record ordering and cache conditions. Measure initial shortlist recall separately from reranker quality, related-task and contrary-decision retention, downstream source-supported conclusions, tool calls, reading input, corrective reads, complete latency and costs including all Jev calls, retries and fallback. Use at least 20 held-out requests for downstream workflow comparison within the fixed budget; label a smaller completed run inconclusive. Do not score copying prelabelled IDs as a workflow or treat agreement with the incumbent as ground truth."
    check:
      command: "node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Exercise ambiguous/no-match inputs, missing candidates, contradictory sources, prompt injection, changed option order and missing state; include service failure replays. Report per-case errors, coverage versus error at the frozen policy, uncertainty intervals and correlated case families. Account for failures of the combined workflow rather than claiming that a confidence gate necessarily improves results. Show whether each predeclared target passed; a lower token count cannot offset a material missing decision or invented conclusion."
    check:
      command: "node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Stay within the prerequisite's USD 5 and 2,000-request aggregate ceilings across all paid providers, including baseline and downstream calls; use only existing authorized credentials and approved corpus content. Record actual billed/API-equivalent costs and subscription usage separately. Stop at the cap. If account access, known prices, reviewed labels or representative workflows are unavailable, report the blocker and retain the runnable replay; do not mark the empirical criteria complete or claim a successful evaluation."
    check:
      command: "rg -n 'Budget|Coverage|Decision|Limitations' docs/research/jev-results.md"
      expected_exit: 0
  - id: AC5
    done: true
    text: "The Decision section chooses either reject, continue observation, or propose a separate opt-in integration, with source-linked reasoning against the frozen criteria. Report recipe/model-version differences and uncertainty. No production integration, altered prompts/guards, new memory infrastructure, dispatch rules or automatic task decisions are part of this task. A justified negative finding completes the research; implementation work requires a separate task."
    check:
      command: "test -f docs/research/jev-results.md && rg -n 'Decision|Limitations|Sources' docs/research/jev-results.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The full suite passes and the result reproduction runs offline without provider credentials."
    check:
      command: "npm test"
      expected_exit: 0
---

Published examples establish an architectural fit, not Orbit savings. The key result is whether the same agent discovers the necessary earlier tasks and decisions with less total effort. A helper that saves initial context but causes more corrective searching or misses contrary evidence loses. Use the fixture contract and standalone prototype already landed; preserve docs/research/program-caching.md's distinctions between actual cash, subscription usage and cached prefixes.

Read https://www.entagl.com/blog/typesafe-jev-benchmark-ai-decision-models for the gap between synthetic and replay performance, including a worse gated combination; https://arxiv.org/html/2610.03935v1 for local-decision versus agent-outcome limits; https://arxiv.org/abs/2610.06625 for the challenge to universal cost savings. These published outcomes must not be imported as Orbit's own accuracy. Include a small comparison with a currently available inexpensive model if it fits the same fixed budget and existing access; otherwise disclose its absence rather than inventing a price advantage.

Do not install experimental behavior or run any lifecycle update. Results belong in the dev implementation checkout, never in the installed copy or cross-session memory.

Coordinate findings with RS-MUY1I3NC2TOF (delivery evaluation), RS-MUY1I3VASYM1 (cache attribution) and RS-MUY1I3Z7S8JQ (bounded factual-model routing). Those tasks are broader documentation research and do not authorize paid experiments; this task's distinct scope is the capped Jev retrieval comparison. Reuse their results if available, keeping this independent protocol and its limits explicit.

## Agent decisions

- Agent decision (2026-10-08, yolo): run the inexpensive-model comparison with Claude Haiku 4.5 through the existing Claude Code subscription (subagents), listwise, one call per family. Why: it is existing access with no cash charge and fits the fixed budget (0 paid requests, 66 model turns at most); no TypeSafe or paid API credential exists on this machine. Alternatives: no comparison (disclose absence); a paid API key (none available).
- Agent decision (2026-10-08, yolo): do not run the downstream A/B/C workflow comparison. Why: arm C (Jev) cannot run, so no paired three-arm comparison is possible; A and B alone would spend usage without deciding the question. Labelled inconclusive (0 of 20 required held-out requests). Alternatives: run A and B only.
- Agent decision (2026-10-08, yolo): Decision section chooses continue observation. Why: Jev unmeasured, so rejection would be a claim without data, and every downstream and workload-value gate is unmeasured, so no integration can be proposed. Alternatives: reject; propose an opt-in integration.
- Agent decision (2026-10-08, yolo): AC2 and AC3 stay open. Why: their empirical content is the Jev arm and the downstream workflow, which need a TypeSafe credential (access). Their checks pass on the replay, and the replay, fault replays and listwise comparison are delivered. AC4 says to report the blocker and not mark empirical criteria complete. Found work minted: EN-MUZ4ALB2RK16 (prototype weaknesses the fault replays exposed).
- Agent decision (2026-10-08, yolo): after the operator created a TypeSafe key (stored in the macOS Keychain, read per command only), run the live Jev arm under the existing ceilings: a 20-pair pilot, the development partition, a freeze commit, then held-out. Why: the access blocker was the only reason AC2/AC3 stayed open. Alternatives: leave the task routed.
- Agent decision (2026-10-08, yolo): downstream comparison on 20 held-out cases predeclared by tag (each family's -1 and -4, both no-match, two adversarial), reader Sonnet 5.5 via subscription subagents, mechanical scoring. Why: the minimum the task sets, within the 2,000-request ceiling (1,651 used). Alternatives: all 40 held-out cases (over the ceiling).
- Agent decision (2026-10-08, yolo): abandon downstream briefs /1 (named Grep/Glob, unavailable to subagents) and /2 (readers cited file lines) before scoring; keep their spend in the budget. Why: both broke arm equivalence or scoring for every arm alike. Alternatives: score them anyway.
- Agent decision (2026-10-08, yolo): the Decision is now reject (superseding continue observation). Why: on the frozen held-out gates Jev fails economics against agent search (38% more reading, 5% lower cost), while passing errors and critical decisions; gold recall is inconclusive by its interval. Alternatives: continue observation (would ignore a failed predeclared gate).
