# Brief gate measurement implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline.

**Goal:** Measure a Jev inclusion gate without injecting anything into production briefs.

**Architecture:** Reuse the retrieval study's fixed candidates, task snapshots and sparse records. Reuse the
Jev adapter and replay format, with a new hashed question. Calibrate on the first 12 seeded tasks only;
evaluate on the remaining 12 and preserve unknown labels.

**Tech Stack:** Node.js, existing OpenRouter Decisions adapter, node:test.

**Spec:** backlog/archive/t-mvqbnm05yqek.md.

## Global constraints

- Work in the dispatched branch; no production retrieval or brief changes.
- At most 500 provider requests including retries and USD 1; named environment credential only.
- Commit question/hash, split and decision rule before any measured request.
- Never relabel unrecorded entries; report undefined precision or rejection as null, not zero or success.
- No local full suite; final PR head's ci-ok supplies AC3 evidence.

## Review focus

Check sparse labels, development leakage, frozen input integrity, retry accounting, and measured fan-out timing.
These are covered by the runner tests and offline replay checks; review their integration against the report.

### Task 1: Register and implement the measurement

**Files:** docs/research/design-map-brief-gate.md, experiments/jev/design-map-brief-gate.mjs,
tests/jev-design-map-brief-gate.test.mjs.

- [x] Write behavior tests for unknown labels, development-only threshold choice and the strict decision bounds.
- [x] Run the new file, observe missing behavior, implement the pure metric functions and rerun.
- [x] Freeze task state and candidate passages from the host snapshots; check hashes before sending.
- [x] Register the sample, seeded halves, question/hash, concurrency six, budgets, threshold grid and null policy.
- [x] Implement live collection using createJevClient, retaining the shared replay schema and raw usage.
- [x] Implement offline recomputation with hash/model/label/split/ledger validation; mutation tests reject drift.
- [x] Commit the protocol and runner before live measurement. No paid probe is needed.

### Task 2: Measure, review and land

**Files:** experiments/jev/replay/design-map-brief-gate.json, experiments/jev/results/design-map-brief-gate.json,
docs/research/design-map-brief-gate.md, docs/README.md, backlog/archive/t-mvqbnm05yqek.md.

- [x] Run the registered study once; stop on shared adapter failure/budget rules and retain evidence.
- [x] Recompute without network and fill per-arm tables, costs, latency, limits and verdict.
- [x] Run orbit test affected and its listed files; scan/operator-docs/operator-help plus non-suite AC checks.
- [x] Fresh branch review; fix material findings with targeted tests.
- [x] Mark passing local ACs and propose task closure, conditional on CI.
- Final integration: commit explicit paths, push, open PR and queue auto-merge under yolo; CI attempts and final evidence are recorded in the PR body, not an evidence-only commit.

Expected: the default runner recomputes every reported figure without a key or maps; targeted tests and AC1/AC2
exit zero; final ci-ok succeeds before AC3 is claimed. Negative or inconclusive research is reported honestly.
