---
id: EN-MUZ4ALB2RK16
title: Harden the Jev prototype against uninformative scores and persistent provider errors
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - RS-MUY1K1B03Y5Y
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: A separately versioned retrieval recipe preserves lexical rank for tied scores, keeps lexical shortlists with an explicit no-information reason for identical relevance scores, and preserves partial/empty fallback and advisory evidence. Offline tests exercise the real retrieval entry point.
    check:
      command: node --test experiments/jev/hardening.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: The new recipe stops after four consecutive failed request attempts across pairs and queries, resets only on a validated response, and never resumes after stopping. Offline transports prove retry, timeout, concurrency, accounting and lexical fallback behavior.
    check:
      command: node --test experiments/jev/hardening.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: A committed offline comparison reproduces both recipes on the frozen development and held-out cases; identical scores retain held-out lexical recall 34/40 and persistent failures use at most five requests with two workers. The original result bundle still reproduces. New live retrieval requires the hardened recipe; no live calls are made for this task.
    check:
      command: node experiments/jev/compare-recipes.mjs --check
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: Experiment documentation describes the versioned policy, failure threshold, offline checks and new evaluation command, distinguishing hardening evidence from live model quality.
    check:
      command: rg -n 'prior-work-rerank/2|consecutive|compare-recipes|evaluation-v2' experiments/jev/README.md
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole repository suite passes, including the unchanged historical Jev reproduction and citation tests.
    check:
      command: npm test
      expected_exit: 0
---

RS-MUY1K1B03Y5Y fault replays: valid but identical Jev scores reorder every list by section ID (held-out recall 34/40 -> 3/40), and persistent 5xx/timeouts retry every pair (1,550 of the 2,000-request ceiling on held-out). Version the recipe (lexical-rank tie break, a no-information check, a consecutive-failure stop) as a new comparison before any live Jev run; experiments/jev only.

Agent decision (2026-10-09, yolo): define AC1-AC5 above and keep implementation, new tests, documentation and comparison artifacts in experiments/jev (apart from this required task record). Why: the task has no criteria and authorizes prototype hardening only. Alternatives: ask for criteria; change production integration.

Agent decision (2026-10-09, yolo): preserve the frozen v1 comparison; introduce prior-work-rerank/2 with exact relevance equality as the no-information check and four consecutive failed attempts as the run-wide stop. Count all unusable provider responses and transport errors; reset on validated success, latch the stop, and account for already in-flight work. Make CLI retrieval default to v2 and require the new contract for live evaluation. Why: this fixes the demonstrated failures without tuning a confidence threshold on held-out data or rewriting historical results; four failures allow two exhausted pairs in serial. Alternatives: epsilon-based score gating; stopping on the first failure; silently changing the old recipe.

Validation (2026-10-09): all 12 experiment-local regression tests passed; the new comparison and historical bundle reproduced offline; the documentation check passed; npm test passed all 1,349 tests. No shell files changed. In the held-out identical-score fault, v2 preserves lexical recall 34/40 (v1: 3/40); persistent 5xx/timeouts take four serial requests (v1: 1,550), with a tested bound of five under two workers. Recorded-response recall remains 40/40 for both versions; this is reused historical evidence, not new model inference. No provider calls, production integration or lifecycle update were performed.

Agent decision (2026-10-09, yolo): merge current origin/main (09f8ea8) into the task branch after PR #144's initial Linux job failed only the pre-existing launcher exit assertion in chain-isolation. Why: the independently landed fix for BF-MUZGL5UNO17J is available in PR #143, so validation can use that correction without expanding this task's implementation scope. Alternatives: rerun the unchanged failing revision; leave the PR waiting for the separate fix. Initial CI: macOS passed; Linux run 37842519614, job 113535215989, failed at tests/run.test.mjs:880 with "unit monitor exits with its child"; the Jev checks passed.

Landed in PR #144, merge 973b156. Final Linux and macOS CI passed in run 37844103322, and all 12 Jev regressions passed again. The post-refresh local suite passed 1,349 of 1,352 tests but hit three unchanged Ops UI timing/input assertions; all four selected completion-toast/input-drain tests passed in isolation. Found work BF-MV01GUS3CILT records that intermittent behavior separately. No assertions were weakened or skipped.
