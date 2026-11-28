# Design map PR checks implementation plan

> **For agentic workers:** Use superpowers:executing-plans. This plan executes inline in the dispatched worktree.

**Goal:** Deliver C1 format lint and C2 local code resolution for EN-MVNHYCNTKWAA.
**Architecture:** One pure record parser and resolver, a CLI with file/stdin and GitHub-event inputs, and CI adapters. The existing consultation study supplies a PR comment with its frozen arm and required domains; no independent assignment switch is introduced.
**Tech Stack:** Node ESM, existing YAML parser, GitHub Actions.
**Spec:** docs/research/design-map-consultation.md, checks C1 and C2; backlog/archive/en-mvnhycntkwaa.md.

## Constraints and decisions

- Keep map contents outside CI. Use CODE_PATTERN and the existing routing table.
- Preserve the brief's Domains/Queries metadata and bullet format; optional docs may record bare `not applicable`.
- Study metadata is reported evidence, not cryptographic proof of enrolment. Absent metadata means ordinary work; present records are always linted.
- Resolve configured maps locally; explicit snapshot directory overrides support study isolation.
- The required ci-ok path runs format lint at publication; a lightweight workflow also lints body edits without a full-suite republication.
- Full suite evidence comes only from CI. Do not edit templates or chain briefs.

## Review focus

Malformed/duplicate metadata; fenced examples posing as records; missing configured maps; duplicate codes across maps; arm A/optional class behavior.

### Task 1: Record checks, CLI and CI integration

**Files:** lib/design-map-pr.mjs (pure parser/resolver), ops/design_map_check_pr.mjs (CLI), ops/design_map_maps.mjs (dispatch), ops/design_map_study.mjs (frozen metadata), .github/workflows/test.yml and design-map-pr.yml (CI), tests/design-map-check-pr.test.mjs, docs/DESIGN-MAP.md.
**Interfaces:** lintDesignMapRecord(body, {arm, requiredDomains}) returns {ok, errors, entries}; resolveDesignMapRecord(record, maps, requiredDomains) returns a result with resolved entries. PR comment carries arm and required_domains. CLI returns 0 on pass and 1 on diagnostics.

- [x] Write named pure and subprocess tests: valid record, required missing/empty section, malformed verdict/code/metadata, none found, optional and control cases, unknown code, applied domain mismatch, both maps, missing file/map, workflow event path and study comment.
- [x] Run `node --test tests/design-map-check-pr.test.mjs`; expect failure before implementation.
- [x] Implement shared checks and adapters, document usage and format-only limits.
- [ ] Run targeted tests and `orbit test affected`, then all listed test files; expect exit 0. Run AC2 grep.
- [ ] Mark AC1/AC2, stage conditional task closure, commit explicit paths. Keep AC3 unset.
- [x] Fresh reviewer checks branch; fix significant findings with regression tests.
- [ ] Push/open PR, queue merge under YOLO, watch CI and record every run and final head evidence in the body.
