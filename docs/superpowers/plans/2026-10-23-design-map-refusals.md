# Design-map refusal recovery implementation plan

[Documentation index](../../README.md)

> **For agentic workers:** Use superpowers:executing-plans to implement this plan in this worktree. Steps use checkbox syntax for tracking.

**Goal:** Publish valid units from mixed intakes and recover refused text through a bounded shortening pass.

**Architecture:** Partition publication candidates with the existing source checks plus entry text gates. Persist refusals before publication. Shortening consumes that report, edits only named text fields in a fresh raw copy, and validates each correction before accepting it.

**Tech Stack:** Existing Node ES modules, filesystem JSON, isolated Claude provider turns, node:test.

**Spec:** Backlog task EN-MV8S57DIMHFW (in backlog/, moving to backlog/archive/ at closure).

## Global constraints

- Keep the twelve-word quotation gate and 40-word directive limit.
- Preserve RFC requirement strength and negation; PROCEDURE directives have neither a keyword nor a label.
- One provider turn per shortening batch; keep identity, citations and non-refused fields unchanged.
- Work only in the dispatched worktree; tests use scratch repositories and temporary HOME.
- Run affected tests locally; final PR ci-ok provides suite-green evidence.

## Review focus

- Strict/all-refused runs retain an existing published map and still write the refusal report.
- Source-invalid units never reach a merge provider; valid peers still publish.
- Shortening cannot edit a citation or unrelated field, even with an overbroad provider reply.
- Invalid, omitted or duplicate corrections remain visible and cannot poison the raw copy.
- Raw output paths cannot overwrite inputs or follow symlinks; stopped batches remain accounted for.

### Task 1: Merge refusal report and shortening recovery

**Files:** Modify ops/design_map_merge.mjs, ops/design_map_sources.mjs, ops/design_map_rfc.mjs, ops/design_map_build.mjs, ops/design_map.mjs, tests/design-map.test.mjs, tests/fixtures/review-coverage.json and docs/DESIGN-MAP.md. Create ops/design_map_shorten.mjs.

**Interfaces:** `publicationReport(entries, check)` returns `{entries, refused}`; refusal rows carry `code`, `messages`, and editable `fields`. `runShorten(options, deps)` consumes the versioned merge report and returns rewritten/refused counts; it uses the existing runTurn/headroom dependency boundary.

- [x] Write tests for each gate, mixed publication, strict and empty publication, report replacement, and quotation fallback.
- [x] Run `node --test tests/design-map.test.mjs`; expect new refusal tests to fail against whole-batch rejection.
- [x] Implement partitioning and report persistence, retaining structural input errors and strict behavior.
- [x] Write tests for shortening field limits, exact RFC strength, PROCEDURE labels, provider errors, input preservation and citation-only refusals.
- [x] Run `node --test tests/design-map.test.mjs`; expect shortening tests to fail before the command exists.
- [x] Implement fresh-copy shortening with one isolated turn per batch, field allowlists, and validation before writes.
- [x] Document commands, report format, limits and recovery; add runtime coverage mapping.
- [x] Run `orbit test affected`, its listed tests and the non-suite AC checks; expect exit 0.
- [x] Mark local ACs, stage conditional closure and commit explicit paths.
- [x] Obtain a fresh branch review and address material findings with regression tests.

Landing follows YOLO rules. Final-head CI evidence belongs in the PR body; suite-green remains conditional until that run passes.
