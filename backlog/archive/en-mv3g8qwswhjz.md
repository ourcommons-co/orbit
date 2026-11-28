---
id: EN-MV3G8QWSWHJZ
title: Gate memory capture at inbox-add and tell agents when a memory is the right tool
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit memory inbox-add` refuses (exit 2, naming the rule) a topic file missing `name`, `description` or `metadata.type`, a description over 200 bytes, or a hook with a date, SHA, PR number or status word. It warns (exit 0) when an existing topic's name or description matches closely. No `--force` is added."
    check:
      command: "node --test tests/memory-inbox-add.test.mjs tests/memory-workflow-contract.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The briefs that mention memory (ops/task_brief.mjs, ops/backlog_mint_brief.mjs) carry the four-way test in one line: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory."
    check:
      command: "node --test tests/yolo-briefs.test.mjs tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MEMORY.md step 2 lists the refusals and the four-way test."
    check:
      command: "grep -q '200 bytes' docs/MEMORY.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-2, unit: 5, model: gpt-6.1-sol, pr: 204, cycle_minutes: 38, ci_attempts: 1, first_pass: true }
---

There is no create-memory hook: memory writes are Claude's native auto-memory at the model's discretion, and quality
is checked monthly at consolidation, not at capture. `inbox-add` validates the row and nothing about the topic file
(plugin/scripts/memory-inbox-add.mjs). The operator asked for "the first place to ensure cruft doesn't creep in".

Agent decision (2026-10-11, yolo): gate at `inbox-add`. Why: cheap and deterministic, and it moves the gate from
monthly to immediate without a model pass. Alternatives: a PreToolUse hook on every Write into the memory folder
(rejected: blocks the native write path and fires on every topic edit); a model-judged capture review (rejected: the
usage-tracking option RS-MUXPZF58WVB2 declined). Dream, usefulness scoring and a memory database stay parked per
RS-MUXPZF58WVB2.

Source: draft D17 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): compare other top-level topic files' names and descriptions after Unicode,
case, punctuation and whitespace normalisation; warn for edit distance at most 20% of the longer field and skip
the topic being updated. Why: cheap deterministic duplicate guidance, including topics not indexed yet, without
blocking useful capture or changing old-topic lint. Alternatives: exact-only matches miss small spelling changes;
a model review adds cost and was declined. Malformed or unreadable old topics are skipped, not rewritten.
Required fields must be nonblank strings; malformed YAML is a capture refusal. Existing row/usage errors remain
exit 1, capture refusals and existing lock failures use exit 2, write failures remain exit 3.
The marketplace caches only plugin/, so the parser resolves the existing YAML dependency locally or from an
installed copy recorded by Orbit. A plugin-only fixture proves this path without provisioning plugin packages.
