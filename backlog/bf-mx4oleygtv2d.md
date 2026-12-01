---
id: BF-MX4OLEYGTV2D
title: Revalidate current launch authority before reusing a stored Router stage assignment
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Record a stage assignment with a valid launch authority, then revoke that authority while the tuple
      stays qualified and available. Revalidation holds with no predictor call and no executable assignment;
      only a fallback independently authorized by current authority can be used. Missing or stale authority
      cannot become an implicit renewal. Use the current authority store and existing record shapes.
    check:
      command: grep -qF 'D5 stage reuse checks current launch authority' tests/router-assignments.test.mjs && node
        --test tests/router-assignments.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: lib/router/assignments.mjs
  outputs:
    - kind: path
      ref: lib/router/assignments.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/assignments.mjs
      - lib/durable-plan-dispatch.mjs
      - changelog.d/bf-mx4oleygtv2d.md
      - tests/router-assignments.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a231a5-f9b1-77c0-b844-2a4797304732, usage: { input: 97439, cache_read: 2026880, output: 9154 }, context_pct: 43.9 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:59 revalidates only the chosen tuple through route; the merged controller/eligibility have no grant input. A still-qualified tuple can be reused after the launch grant is revoked when the old authorized caller flag remains true.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:59 revalidates only the chosen tuple through route; the merged controller/eligibility have no grant input. A still-qualified tuple can be reused after the launch grant is revoked when the old authorized caller flag remains true. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 stage reuse checks current launch authority" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

Investigation before runtime edits: `resolveStage` calls `route` with the recorded tuple at
lib/router/assignments.mjs:59; `boundaryCheck` at lib/router/eligibility.mjs:78 reads only
`caller.authorized`. The current automatic launch authority is the machine-local activation
read by `readActivation`, with its project, expiry and permitted profiles. The hypothesis is
confirmed if withdrawing a profile from that activation, while retaining the old context's
qualification and caller flag, still returns `reused`; a hold would refute it.

Agent decision (2026-12-01, yolo): Re-read the existing activation for policy-backed stage decisions and validate recorded fallbacks against current grant records. Why: this uses the deployed authority stores without adding a parallel grant schema and preserves the legacy explicit-caller routing contract. Alternatives: trust the serialized activation/context (rejected: restoration can retain revoked authority); require activation for legacy manual routing (rejected: that changes the explicit-caller contract beyond this repair).

Reproduction on parent f93219030d65b57fa22872f0e795367b749ebfae, before runtime edits:
`node --test --test-name-pattern='D5 stage reuse checks current launch authority' tests/router-assignments.test.mjs`
failed with `'reused' !== 'held'` at the first revoked-profile assertion. The initial
selection and valid-authority reuse passed; only activation.profiles changed. This confirms
the hypothesis independently of qualification and availability. An initial fixture attempt
was corrected to use the profile's permission contract before obtaining this reproduction.

The fix reads current activation profiles and expiry at stage resolution, keeping the policy
reference from the stored assignment authoritative even when a restored request omits it.
A refused authority returns no executable assignment or decision choice. A recorded fallback
must match a current grant by tuple and id/operator reference, role, consequence and expiry;
its old authorized_by flag alone cannot grant launch. The dispatch adapter forwards its
existing home option to this read (one required integration line outside the original path list).
No store or assignment schema changes, writes, model calls or authority renewal are introduced.

Sibling search: `childRequest`/`beginChild` in lib/router/children.mjs already re-read their
parent and activation, including revocation and expiry. The controller remains a pure
explicit-caller decision API. Deleted-stage assignment withholding and child requirements
scope are independently tracked by BF-MX4OLGPW8CFH and BF-MX4OLNPCXZ3K; they are not
expanded into this repair. No additional initiative defect was established.

Local AC1 passed: all 9 tests in tests/router-assignments.test.mjs, including the
parent-failing D5 case. AC2 remains pending final-head ci-ok; closure is conditional
on CI and merge. Authority expiry uses current time, never the serialized request clock.
