---
id: RS-MUW7E1HTO828
title: Research cache-aware routing and prefix caching for multi-agent chains, with a measurement plan
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/research/program-caching.md exists with: "## Rules" (the vendors' documented caching rules: what a
      cache prefix is and in what order it is matched, the minimum cacheable length per current model, the write
      and read price multipliers and the five-minute and one-hour lifetimes, and what breaks a prefix, each with
      its URL); "## Orbit today" (what an agent launch puts in front of the model and in what order, read from
      chain/launch-agent.sh, run.mjs renderHandover and readingList, and the briefs: which parts are identical
      across launches and which change every unit, and where a timestamp or run id sits inside otherwise stable
      text); "## Changes" (the ordering and content changes that would raise hit rate, each as a concrete edit to a
      named file, and which message types in the program's protocol may use a cheaper model); and "## Measurement
      plan" (below). Every Orbit path it names exists.
    check: { command: "test -f docs/research/program-caching.md && grep -q '^## Measurement plan' docs/research/program-caching.md && grep -q '^## Orbit today' docs/research/program-caching.md", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The measurement plan computes, from the run-log fields EN-MUW7DO14XE9G lands on `unit-end` (`usage` with
      `cache_read` and `cache_creation`), the cache hit rate per launch and per unit and the dollar saving against
      an uncached baseline, gives the formula, names a baseline to take before any change (the next real run) and
      a target after it, and says where the number is shown (a line in `run.mjs status`, or the TOKENS view).
    check: { command: "grep -q 'cache_read' docs/research/program-caching.md && grep -q 'cache_creation' docs/research/program-caching.md", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included (the note names no person, project or home folder).
    check: { command: npm test, expected_exit: 0 }
---

Multi-agent chains generate vast volumes of text, and the operator's requirement is that the infrastructure uses
cache-aware routing, prefix caching and anything else available to cut end-to-end latency and operating cost. The
brainstorm note's concrete ideas: keep every brief, grant, plan and program file a stable prefix that changes
rarely and sits first; put volatile state (cursor, run-log tail) last; reuse sessions instead of re-reading; and
measure the hit rate per launch. This task turns those into verified rules and a plan with numbers.

A first pass (web, 2026-10-06) found, to verify: Anthropic's prompt caching (platform.claude.com, build-with-claude,
prompt-caching) matches a prefix in the order tools, system, messages; a change at one level invalidates
everything after it; the minimum cacheable block is 512 tokens on the current models and larger on older ones;
a five-minute cache write costs 1.25 times base input, a one-hour write twice, a read a tenth or less; a timestamp
inside a cached block defeats it every request; automatic mode moves the breakpoint forward each turn. OpenAI's
automatic caching needs a 1,024-token identical prefix and routes by a hash of the first tokens. The self-hosted
routers (the vLLM router's cache-aware policy, Ray Serve's prefix-affinity router) route to the worker holding the
warm prefix with a load-balance fallback. Claude Code's own caching page (code.claude.com/docs/en/prompt-caching)
says what the CLI does on the user's behalf; find what, if anything, the launcher can influence (model, order of
what the agent reads, session reuse), and what it cannot.

Orbit-specific questions: the handover prompt is the agent's first message and the briefs are read with the Read
tool afterwards, so they sit in the message history, not the system prompt; does the fixed reading order
(`readingList` in chain/run.mjs) already give an identical prefix across agents of one run, and what in the
handover header (run id, unit number) breaks it; would a boundary session resumed with `--resume` (RS-MUW7DP91NJDN)
keep its warm prefix across a run's units; and which protocol messages (NF-MUW7E3BY1O7Q) are bookkeeping a cheaper
model can answer. Keep the note general and every recommendation tied to a file.
