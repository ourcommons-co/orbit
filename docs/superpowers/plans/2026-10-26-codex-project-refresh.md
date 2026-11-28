# Codex project refresh implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. The dispatched task and repository YOLO grant authorize implementation and landing.

**Goal:** Refresh an existing project map with explicit Codex selection while preserving Claude defaults and all quota/budget gates.

**Architecture:** Keep provider execution behind the distillation boundary. Use the harness registry's metering policy, fresh provider-specific headroom, and a shared bounded execution budget. Merge only complete records from the next catalog, then embed and promote the staged generation.

**Tech Stack:** Node.js ESM, existing YAML dependency, child-process fixtures.

**Spec:** `backlog/archive/t-mvojh3u2tsxu.md`.

## Global constraints

- Claude/Haiku remains the default; no live provider turns or raised quota thresholds.
- Codex cost remains unknown; explicit dollar caps cannot be represented as enforced for Codex.
- Codex defaults and hard ceilings: 24 serial turns, 120000 ms per turn, 600000 ms per invocation. Flags may lower these bounds.
- Read fresh Codex weekly quota before every turn, including repairs; reject missing or invalid readings and blocks. Default maximum weekly usage is 80%, optional 5h reading may not exceed 90%.
- Resume completed incoming records only for the same provider/model; retain already published records from their original providers.
- Local targeted checks only; full-suite evidence comes from the final PR's ci-ok.

## Review focus

- A provider switch after partial distillation must not admit stale or incomplete records.
- Unreported dollar cost must not become zero through aggregation, repair, or ledger arithmetic.
- A quota change between turns must halt publication with the prior generation intact.
- Failed embedding must not advance the catalog or served entries.
- Changed HEAD after partial work must exclude abandoned delta records from merge.

### Task 1: Provider execution and transactional refresh

**Files:** `ops/design_map_distill.mjs`, `ops/design_map_refresh.mjs`, a focused provider budget module, `tests/design-map-project.test.mjs`, `tests/design-map-dev.test.mjs`.

**Interfaces:** Distillation consumes provider/model and a shared budget; records expose provider, model, nullable cost, attempts and diagnostics. Refresh consumes only completed records belonging to its full next manifest.

- [x] Add named `Codex project refresh:` child-process fixtures for incremental publication, replacement, resume/provider switch, no-change, quota failures, malformed output, timeout, budget exhaustion, and embedding failure.
- [x] Run the named cases and observe failure at unsupported provider selection.
- [x] Add pure metering cases using real turn result/attempt shapes; observe failure before implementing the policy.
- [x] Implement isolated Codex structured turns, explicit bounded execution and provider-aware resume/cost accounting.
- [x] Stage a complete catalog-selected merge and embeddings before publication; preserve previous generation on failure.
- [x] Run `node --test tests/design-map-project.test.mjs tests/design-map-dev.test.mjs`; expected exit 0.

### Task 2: Documentation and landing

**Files:** `docs/DESIGN-MAP.md`, `docs/PROVIDERS.md`, `tests/operator-docs.test.mjs`, assigned backlog task.

**Interfaces:** Documentation describes the CLI and limits from Task 1, and checks pair claims with implementation.

- [x] Document provider selection, quotas, hard bounds, unknown cost and resume provenance; add paired documentation checks.
- [ ] Run AC1–AC3 checks and affected tests; expected exit 0. Mark local criteria, stage task closure conditional on CI, and commit explicit paths.
- [ ] Land the independently reviewed branch: push/open PR under YOLO, queue merge and watch CI at one-minute intervals.
- [ ] Record every CI attempt and final ci-ok run/head/result in the PR body without an evidence-only commit.

## Design map

Domains: architecture-and-boundaries, interfaces-and-apis, testing-and-verification
Queries: "What broke when project-map refresh changed provider metering or source catalog resume?"; "Prefer isolated provider adapters with explicit cost semantics over treating providers as interchangeable models"; "Prefer resumable provider provenance and complete source catalogs before atomic publication"; "Prefer real command fixtures with process boundary stubs to verify quota failures and publication preservation".
- PH30DE816294D2972DFF9A-S1-CODEX_LITERAL_STANDS_FOR_MANY_FACTS: applied: use metering policy instead of assuming the provider name means dollar accounting.
- AAPW-01B-AVOID_AI_VENDOR_LOCK_IN: applied: shared distillation boundary with explicit provider selection.
- AAEG-02-NORMALIZE_DONT_FLATTEN_CLIENT: applied: normalize output while retaining unknown Codex cost and its own execution limits.
- AAC-S006-STUB_SHOULD_ECHO_INPUT: applied: provider stub derives unit identity from the requested segment.
