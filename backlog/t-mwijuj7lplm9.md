---
id: T-MWIJUJ7LPLM9
title: "BATCH brief: tell a routed unit it may delegate read-only sub-work to Router children"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on:
  - T-MWIJUJ0841W7
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md §1 'Subagents and model headroom' gains guidance that, when `$ORBIT_ROUTER_PARENT` is set, the unit may hand read-only sub-work to Router children with the same commands and limits as the headless section (T-MWIJUJ0841W7), and must not otherwise. This PR changes that one section and nothing else in chain/briefs/, so `orbit chain briefs-report` can attribute outcomes to it. The brief tests that pin section text pass with the new wording."
    check: { command: "grep -q 'ORBIT_ROUTER_PARENT' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md notes that BATCH units learn about delegation from chain/briefs/AGENT.md §1."
    check: { command: "grep -q 'AGENT.md' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: chain/briefs/AGENT.md }
  outputs:
    - { kind: path, ref: chain/briefs/AGENT.md, ac: [AC1] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC2] }
  effects:
    writes: [chain/briefs/AGENT.md, docs/ROUTER.md, tests/batch-briefs.test.mjs]
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 43.006776, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 800, cache_creation: 1261242, cache_read: 138380302, output: 261879 }, context_pct: 62.1 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

A routed BATCH unit becomes a Router parent (lib/router/launch-site.mjs:141-151 with chain/launch-agent.sh:278-279)
but, like headless parents, is never told it can delegate. Its brief is chain/briefs/AGENT.md, and AGENTS.md requires
one brief section per pull request so `orbit chain briefs-report` can attribute outcomes; this is that one section.

tests/batch-briefs.test.mjs is the test that reads chain/briefs/AGENT.md; tests/operator-docs.test.mjs and
tests/ops-tooling.test.mjs also read it and must stay green.

Agent decision (2026-11-16, yolo): write the BATCH guidance as prose in the existing section rather than reuse `delegationBrief`'s generated text. Why: chain briefs are static files attributed per section by `orbit chain briefs-report`, and BATCH sets ORBIT_ROUTER_PARENT at launch, so the unit reads the condition itself. Alternatives: inject delegationBrief into a BATCH unit's prompt at launch (rejected: an untracked brief change outside the per-section attribution); a new brief section (rejected: AGENTS.md asks for one section per pull request, and this guidance belongs with subagent headroom)
