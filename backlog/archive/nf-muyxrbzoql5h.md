---
id: NF-MUYXRBZOQL5H
title: Record cache-write TTL split, first-request counters and the session tail in unit-end usage
type: NF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A unit's `unit-end.usage` carries the cache-write split by TTL (five-minute and one-hour tokens, from the transcript's `cache_creation` breakdown when present) and the first request's usage counters, alongside today's input, cache_creation, cache_read and output totals; a transcript without the breakdown still yields today's fields and leaves the new ones null. Named tests in tests/chain-usage.test.mjs cover both."
    check:
      command: "node --test tests/chain-usage.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Usage written after the unit-end snapshot (the session's tail: the agent's last turns after it logs unit-end) is counted: the run's settled usage and cost include it, and a named test shows a tail turn changing the run total."
    check:
      command: "node --test tests/chain-usage.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's description of `unit-end` usage names the new fields and when they are null."
    check:
      command: "grep -n 'one-hour' docs/BATCH.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 (run 2026-10-08-1-research-0-1, unit 2, the prefix-caching report): "unit-end.usage
lacks the five-minute/one-hour split and first-request counters; unit-end snapshots miss the session tail". The
caching experiment designed in docs/research/prefix-stability-follow-up.md needs these to measure a baseline, and
the missing tail understates each unit's cost.

Agent decision (2026-10-08, yolo): Extend the existing cumulative `usage` object with optional
`cache_creation_5m`, `cache_creation_1h` and `first_request` fields. Report unknown TTL evidence as null, and
leave `first_request` null when the first main-chain request lacks the breakdown. Why: preserves old log
compatibility and the acceptance criteria's null semantics without guessing measured TTL counts from prices.
Alternatives: flatten every first-request counter into the event, or infer five-minute counts from total writes.

Agent decision (2026-10-08, yolo): Add a Claude launcher monitor that publishes the existing `agent-usage`
event after CLI exit, and refresh persisted summaries under the run lock. Program settlement uses that final
reading too. Why: captures the tail without changing historical unit snapshots or counting cumulative usage twice,
and follows the existing Codex monitor pattern. Alternatives: reread transcripts on every status request, or
rewrite the last `unit-end` record after exit.

Validation: `node --test tests/chain-usage.test.mjs` passed all 18 tests; the AC3 grep and shellcheck passed.
The full suite passed all 1,185 tests with `npm test -- --test-concurrency=2`. A default-concurrency run hit
the unchanged backlog-map timing assertion on the shared machine; its isolated check passed. Runtime review
coverage, static/secret scans and the updated research-document assertions also passed.
