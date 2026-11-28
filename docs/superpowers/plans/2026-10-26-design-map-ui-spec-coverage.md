# UI and spec coverage research plan

> **For agentic workers:** Use superpowers:executing-plans for this research task.

**Goal:** Count existing UI/spec coverage, measure closed-book headroom before proposing intake, and design authenticated UI-tool use.

**Architecture:** Read the live corpus without changing it. Publish a reproducible inventory and a separately frozen, tool-free pilot; use that evidence to choose tags or domains and mint bounded follow-up work.

**Tech Stack:** Existing Node research utilities, JSON evidence, Markdown.

**Spec:** `backlog/archive/rs-mvnhycnwb8m8.md`, plus the operator's request to integrate Claude Design and Refero (skill and MCP) into UI brainstorming, implementation and checks.

## Global constraints

- Work only in the dispatched worktree; no installed-copy or live-map writes.
- No paid source acquisition or intake in this task. Freeze questions/rubrics before model answers.
- Use current primary documentation for external-tool capability claims; proposed Orbit interfaces are labeled proposed.
- Whole-suite evidence is final-head CI, not a local full-suite run.

## Review focus

- Keyword coverage is a declared operational count, not exhaustive semantic recall; publish membership and exclusions.
- Multi-source entries count once per topic and once per distinct source; tags are nonexclusive.
- Pilot prompts exclude references/rubrics; preserve raw answers and distinguish incomplete runs from failure scores.
- Accessibility standards retain exceptions and conformance levels; heuristic advice is not normative.
- Unauthenticated or unavailable tools must be visible in the proposed workflow, with no invented API or successful-check claim.

## Tasks

- [x] Inventory: implement `inventory.mjs`, publish `inventory.json`, and test topic boundaries, deduplication and hash-bound totals in `tests/design-map-ui-spec-coverage.test.mjs`.
- [x] Pilot: freeze fifteen scenario questions (five interaction, five accessibility, five specification), rubrics and per-stratum 80% stop rule in `pilot.json`; commit before answers. Reuse the RFC pilot's isolated CLI arguments/parser, preserving events and input hashes in `results.json`.
- [x] Decision: write `docs/research/design-map-ui-spec-coverage.md`, with domain/tag/source tables, taxonomy cost, headroom limits and source kinds. Add the proposed Claude Design/Refero workflow and mint its implementation and the gated intake tasks using the docs/feature templates as appropriate.
- [ ] Verify: bind report claims to current code/evidence; run affected and criterion checks, lint tasks, mark AC1 and propose closure. Commit, push, open/queue PR, record final-head CI and every attempt. Lesson only if warranted.

Ruling: execute inline under the repository's YOLO grant; the operator supplied the scope and asked for independent completion. A fresh final review checks evidence and task scope.

Review: fresh reviewer audited all fifteen answers and caught a2 applying AA exceptions to AAA. Corrected grading to 14/15 (5/5, 4/5, 5/5); the preregistered intake stop is unchanged. Original raw evidence remains intact. Local verification and final-head CI are recorded in the PR.
