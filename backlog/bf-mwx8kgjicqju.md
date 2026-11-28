---
id: BF-MWX8KGJICQJU
title: "Router: validate child and dispatch metadata before the durable handoff"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A child contract with a tab in requirements_ref, or a harness version probe returning 4200 characters, is refused consistently by childRouteInput and the CLI with a field-specific diagnostic; neither returns a route input that plainData rejects later. A named regression fails before the fix and passes afterward."
    check:
      command: "grep -q 'child metadata obeys durable text bounds' tests/router-request.test.mjs && node --test --test-name-pattern='child metadata obeys durable text bounds' tests/router-request.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Dispatch reason/references and copied request identity fields obey the durable text contract at their input boundary. Invalid values produce a named-field refusal and no route output; valid references and authority identifiers remain byte-for-byte unchanged. Named regression covers a 4200-character dispatch reason, a tab in a reference, and an overlong task owner."
    check:
      command: "grep -q 'route metadata is validated before assembly' tests/router-request.test.mjs && node --test --test-name-pattern='route metadata is validated before assembly' tests/router-request.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/request.mjs }
    - { kind: path, ref: ops/router.mjs }
  outputs:
    - { kind: interface, ref: "Child metadata is validated before routing", ac: [AC1] }
    - { kind: interface, ref: "Dispatch and identity text validation preserves authority", ac: [AC2] }
  effects:
    writes: [lib/router/children.mjs, lib/router/request.mjs, ops/router.mjs, tests/router-request.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a21c4b-4a05-7c93-bea9-ebf725617a3f, usage: { input: 91657, cache_read: 1168128, output: 8232 }, context_pct: 37.4 }
---

Found during BF-MWX7RXAUEJK1's sibling audit. Free characterization and diagnostic text is normalized there;
metadata that carries identity or authority must retain its exact value or be refused, rather than silently rewritten.

## Evidence

`validateChildSpec` in lib/router/children.mjs permits control characters in requirements_ref (only type, whitespace
and length are checked). `childRouteInput` copies it into request.requirements_ref. The same producer copies trimmed
harness --version stdout into ctx.builds and sources.builds.build without a text bound (the probe buffer is 8192 bytes).
Using practicalFixture, childSpec and a stub version probe reproduced both: plainData(childRouteInput(...)) refuses
`request.requirements_ref` for `ref\tbad` and `ctx.builds.claude` for a 4200-character version, although the producer returns normally.

ops/router.mjs dispatchFields copies reason, refs, writer and fallback metadata after a byte-bounded JSON read;
lib/router/request.mjs copies task id/status/owner/kind/dependencies, caller session, role, tools and permissions.
They receive the durable validator only after assembly. tests/router-dispatch-choice.test.mjs now confirms that an
overlong owner is refused equally by preview and launch. Do not normalize these authority-bearing identifiers.

## How and tests that prove it

Follow templates/kinds/bugfix.md: write the named child and dispatch regressions and run them before the fix; record
one hypothesis, consult the routed design map, and use the smallest shared validation at those producers. Verify
valid metadata is unchanged, invalid metadata names its field, and the CLI writes no output file. Search callers
for remaining copies; record found work without expanding scope. Keep durable-plan's character and size rules.

## Reproduction and hypothesis

Before changing runtime code, ran `node --test --test-name-pattern='child metadata obeys durable text bounds|route metadata is validated before assembly' tests/router-request.test.mjs` against the dispatched parent with only the new regressions added. Exit 1: the child producer returned invalid references/builds without throwing; request identity cases returned normally (or failed later on unsafe object keys); dispatch metadata was refused only after the task/context readers had run. CLI no-output assertions already passed under the final durable validator.

Hypothesis: the producers enforce shape or byte bounds but omit the shared durable text validation at the metadata input boundary. `validateChildSpec` (lib/router/children.mjs:194) admits reference controls, its build probe (line 214) admits oversized identifiers, `routeInput` (lib/router/request.mjs:47) copies unchecked identity fields, and `dispatchFields` (ops/router.mjs:106) returns unchecked text. Reusing `plainData` on these metadata subsets before further assembly should refuse the same inputs with named fields while preserving every valid value. The hypothesis is refuted if these calls still return invalid metadata or change valid identifiers.

## Cause and validation

Confirmed on parent fc338d3790198b31143de8e73bd66934826c1e02: the combined named regression run had 20 failures and 6 passes before the fix, and all 26 pass afterward. Validation now calls the existing `plainData` at child-reference/build, copied request/dependency and dispatch-file boundaries. It does not sanitize authority text or alter durable-plan's limits. Dispatch validation precedes task/context readers; failed CLI input produces no route file. The existing child-reference 1024-character constraint and version-probe trimming remain in place.

## Agent decisions

Agent decision (2026-11-27, yolo): Reuse plainData on the producer metadata subsets and validate dispatch before reading task context. Why: one strict contract gives field-specific refusals without changing valid authority values or treating invalid metadata as an unavailable source. Alternatives: normalize or truncate authority text (rejected: changes identity); rely only on final assembled-input validation (rejected: direct producers still return invalid metadata and dispatch reads context before refusal).

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "What broke when Router metadata crossed the durable plan handoff without text validation"; "Prefer regression tests at producer and CLI boundaries when invalid metadata must fail before side effects"; "Prefer reusing shared strict validation over duplicating text rules when metadata must preserve identity"; "Prefer refusing malformed authority metadata at input boundaries before durable handoff or side effects"
- none found (project map): "What broke when Router metadata crossed the durable plan handoff without text validation"
- REF-04-TEST_EXPECTED_EXCEPTIONS: applied: tests/router-request.test.mjs asserts named-field refusals for invalid child and request metadata.
- CLAG-02-INTEGRATION_TEST_BUILT_BINARY: applied: tests/router-request.test.mjs invokes the real bin/orbit CLI in temporary projects and checks exit status, diagnostics and absent output.
- PP-02A-DRY_SINGLE_AUTHORITATIVE_REPRESENTATION: applied: the three producers reuse durable-plan.mjs plainData without copying its text rules.
- LLMF-05B-DETERMINISTIC_VALIDATION_AND_NO_GUESSING: applied: metadata boundaries refuse invalid values before further assembly or output.

## Found work

BF-MWYRXBX9E8K6 — Router: preserve activation build identity and validate stored authority text. The caller search covered routeInput (the ops/router.mjs producer and tests), childRouteInput (request, initial child decision and beginChild revalidation), and nearby version/reference copies. Activation truncation and permissive grant text validation remain separate work; no changes to those modules are included here.

Lesson: none. The violated invariant is captured by the regressions.

Closure is proposed conditional on final-head ci-ok and merge; AC3 remains locally unset.
