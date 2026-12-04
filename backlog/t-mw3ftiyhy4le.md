---
id: T-MW3FTIYHY4LE
title: Socrates and design-map repair Codex launches rely on --disable multi_agent alone, which leaves sub-agents on
type: BF
kind: bugfix
status: TODO
owner: operator
stream: needs_operator
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The Socrates reviewer's and design-map repair's Codex words carry CODEX_CONTRACT, so a model the catalog gives multi_agent_version v2 is offered no sub-agent tool. A test asserts both word lists and fails on the code before the fix; where the CLI is installed, the test runs those words against tests/helpers/codex-loopback.mjs in a scratch home with no login and subAgentProblem returns null."
    check:
      command: "grep -q CODEX_CONTRACT ops/socrates.mjs && grep -q CODEX_CONTRACT ops/design_map_repair.mjs && node --test tests/socrates-profile.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: ops/design_map_repair.mjs }
    - { kind: fixture, ref: tests/helpers/codex-loopback.mjs }
  outputs:
    - { kind: path, ref: tests/design-map-repair.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/socrates-profile.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/design-map-repair.test.mjs, tests/socrates-profile.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: AC1 fails on HEAD because ops/design_map_repair.mjs was retired in b4842f170b8c31557fd51732a1d2a15db82791c7 (2026-11-29). The requested verified-DONE closure needs revised acceptance or an operator waiver." }
---

## Review note (2026-11-27): close candidate, the fix has landed

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

The code this task asks for landed in #1208 (merged 2026-11-09): both launches now carry `CODEX_CONTRACT`
(ops/socrates.mjs line 59, which covers the study review too, and ops/design_map_repair.mjs). The check passes
today (exit 0). T-MW30UAD8KCRF, which capped child agents on every launch path, is a different change and did not
close this.

What does not exist is a test that pins the repair turn's words, or a probe against the real Codex client like the
seedling's. If those are wanted, this is a tests-only task of 2 points; the spec block above describes it, and its
title and the "fails on the code before the fix" clause would need correcting, since that code is gone. Otherwise
it can be closed as done by #1208.

`codexReviewConfig` (ops/socrates.mjs) and `codexWords` (ops/design_map_repair.mjs) stop sub-agents with
`CODEX_DISABLE` alone, whose `--disable multi_agent` BF-MW3EW1UU6KYR showed does not govern them: the model catalog's
`multi_agent_version` offers the `collaboration.*` tools whatever that flag says. That task proved it for a seedling's
words and fixed them with the router's `CODEX_CONTRACT`; these two launches were out of its scope and were not probed.

Both run read-only, so a child probably cannot write anything, and the stakes are lower than a seedling's: expect a
review or repair turn that can start agents it was not meant to have. Verify that against the real client first and say
in the pull request if it does not hold. Find out as well whether a study review, which uses a deny profile rather than
`-s read-only`, keeps it in a child.

Tests: tests/socrates-profile.test.mjs pins the reviewer's words (its word list needs the contract). Add the smallest
failing case there for each launch, and a failure mode: a real-client run whose words lack the contract reports the route
through `subAgentProblem`, as the control in tests/brainstorm-codex-walls.test.mjs does.

Found by BF-MW3EW1UU6KYR, searching for siblings. Related: BF-MW2WV1RCCLZQ, RS-MVZSKHQ8INAX.

## Practical-routing amendment (2026-11-09)

Apply the Codex delegation-removal contract to Socrates and design-map maintenance as well as workers. Verify the full launch configuration; the practical policy does not enable native Codex delegation.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.
