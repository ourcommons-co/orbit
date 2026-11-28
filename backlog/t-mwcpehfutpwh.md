---
id: T-MWCPEHFUTPWH
title: Publish the agent brief's pull request body from a file, so the design-map check runs first
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: [EN-MWBGD0IN4P79]
blocked_reason: null
created: 2026-11-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md step 5 opens the pull request with `--body-file <file>` after `orbit design-map check-pr --body-file <file> --format-only` passes, not with an inline `--body`. A test in tests/batch-briefs.test.mjs asserts step 5 names both and no longer shows `gh pr create ... --body \"`."
    check:
      command: "node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's 'Checking the PR consultation record' says the chain brief publishes from a file too."
    check:
      command: "grep -q 'chain/briefs/AGENT.md' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 4.526579, session: 2e6649a2-6e33-42de-b6bf-6b622031596c, usage: { input: 52, cache_creation: 84081, cache_read: 2357639, output: 9736 }, context_pct: 11.5 }
---

Found while doing EN-MWBGD0IN4P79. That task makes the design-map record instructions (`consultationSteps`) say to write
the pull request body to a file, check it with `orbit design-map check-pr --body-file <file> --format-only` and
publish with `--body-file`. chain/briefs/AGENT.md step 5 still publishes with an inline `--body "<what changed ...>"`,
so a BATCH unit's agent reads two instructions that disagree, and the guard's check cannot read an inline body that
holds a shell expansion. Change that one brief section, and only it (AGENTS.md: one brief section per pull request, so
`orbit chain briefs-report` can attribute the outcome).

## Tests that prove it

- The suite that reads chain/briefs/AGENT.md asserts step 5 names `--body-file` and the check command.

## Agent decisions

- Agent decision (2026-11-12, yolo): Add a second test that runs step 5's check command, as the brief words it, against a malformed, a well-formed and a missing body file, and route `ops/design_map_check_pr.mjs` to tests/batch-briefs.test.mjs in a review-coverage row. Why: the feature template pins a failure mode through the real entry point, and a brief naming a flag the checker lacks would otherwise pass a presence-only test. Alternatives: presence-only assertions alone (rejected: they cannot fail when the named command stops working); a stubbed checker (rejected: a stub may not stand in for the thing the instruction names).
- Agent decision (2026-11-12, yolo): Add changelog.d/t-mwcpehfutpwh.md. Why: the default agent brief reaches adopters' BATCH units on the next `orbit update`. Alternatives: no fragment (rejected: a changed default instruction is adopter-visible); a docs/BATCH.md note instead (rejected: the fragment is the channel `orbit update` reads).
