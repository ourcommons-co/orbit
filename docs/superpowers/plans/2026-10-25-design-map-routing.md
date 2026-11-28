# Design-map routing implementation plan

> Execute inline with superpowers:executing-plans; use a fresh whole-branch review before publication.

**Goal:** Route task kinds, types and flows to useful search domains and expose applicability in CLI results.
**Architecture:** A pure routing table merges kind, type and flow matches. Config replaces individual entries. Briefs name the selected domains; CLI searches filter the complete ranked corpus before limiting results.
**Tech stack:** Existing Node ESM and node:test; no new dependencies.
**Spec:** backlog/archive/en-mvnhycnsgo4k.md and docs/research/design-map-consultation.md, “Kind to domain routing”.

## Constraints and review focus

- Keep defaults out of Orbit's config; retain strict nested validation and plugin self-containment.
- Do not change study exposure, kind templates or add mandatory consultation.
- Preserve complete-corpus ranking; test late-ranked matches, repeat flags, empty/unknown domains and row previews.
- Preserve optional map failure behavior and the pointer's 1,200-code-point budget.
- T-MVNF9L6UL7WG must land before this branch: #695 minted it; research digest checks still pin the module.
- AC3 is CI-only. Record final-head ci-ok evidence in the PR; never run npm test locally.

## Task 1: Routing and briefs

Files: lib/design-map-routing.mjs, lib/design-map-brief.mjs, plugin/lib/design-map-domains.mjs,
plugin/lib/config.mjs, task/mint/brainstorm/Einstein/program brief callers, tests/design-map-brief.test.mjs,
tests/config.test.mjs, docs/CONFIG.md, docs/DESIGN-MAP.md.

Interface: routeDomains({kind,type,flow}, overrides) returns {required, onTag}; taskDomains(task, overrides)
returns required domains followed by explicit canonical tags. Per-key overrides use qualified keys such as
kind:feature, each holding required and/or onTag arrays; omitted arrays are empty, not inherited.
Research and Einstein have no fixed required domains and allow all domains on topic; planning and brainstorm
use the research defaults. Unknown work classes have no implicit route. Explicit tags remain usable.

- [x] Add named tests for each default, merging, overriding/clearing one key, canonical tags and task/flow pointers.
- [x] Add config acceptance, resolution and malformed/unknown-domain rejection tests; observe failures.
- [x] Implement table, shared taxonomy, validation and brief callers, preserving study pointers.
- [x] Run node --test tests/design-map-brief.test.mjs tests/config.test.mjs; expect exit 0.

## Task 2: Search rows and filtering

Files: ops/design_map.mjs, ops/design_map_maps.mjs, ops/design_map_mcp.mjs, lib/design-map-search-row.mjs,
tests/design-map.test.mjs and docs/DESIGN-MAP.md.

Interface: searchMap's domain accepts a string or list; empty list means no filter. CLI permits repeated
--domain only for search. A shared row formatter preserves existing CLI columns/scores and adds directive,
applies_when (MCP's first-clause, 160-code-point preview), kind and confidence. Multi-map output retains map labels.

- [x] Add child-process tests for repeatable filtering before max, full-fusion scores, single/multi-map row parity and failures.
- [x] Run the new tests and observe failures; implement search filtering and shared row projection.
- [ ] Run AC1 and AC2 checks plus orbit test affected and its listed files; expect exit 0 except the known prerequisite digest checks.
- [ ] Review the whole branch, mark local criteria, and propose closure conditional on prerequisite and CI.
- [ ] Commit explicit paths and open a PR; hold merge until the prerequisite lands and record CI attempts.

## Execution evidence

- Routing RED: 18 failures exposed missing routes, unsupported config and unnamed pointer domains; GREEN: 19/19.
- CLI RED: four failures exposed missing flags and row fields; GREEN: 6/6, plus four single/multi-map checks.
- AC1: 252/252 tests pass; AC2 grep checks exit 0.
- Whole-branch review found missing taxonomy-module copies in four CI fixture lists. Reproduced two failures,
  then updated all four lists and added affected-test coverage for the dependency.
- Review rulings: existing map interleaving, explicit tags beyond optional suggestions, optional research/docs
  routes and existing pointer-overflow suppression remain intentional. No new consultation requirement.
- Four research artifact digest checks fail at the expected module-hash assertions; T-MVNF9L6UL7WG is the blocker.
- CI fixture checks pass 62/62 after the review fix. Program routing exposed the existing prompt budget;
  compacted the generated planning Entry facts sentence, preserving the shared survey instructions and cap.
