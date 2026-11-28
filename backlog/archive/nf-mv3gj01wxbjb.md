---
id: NF-MV3GJ01WXBJB
title: "Einstein: add the EINSTEIN Ops row, run now, and qualify a run's proposals into the backlog with an einstein origin"
type: NF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on:
  - NF-MV3GIZXE2PNQ
  - EN-MV3G8P9YASX6
  - EN-MV3G8Q15H3WU
  - NF-MV3G8ORUXYLF
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "ops/einstein_view.mjs builds the EINSTEIN row's preview from runs.jsonl and the pool's PROPOSALS.md files (parsed with parseProposals): the last run's time, lenses and outcome, the open (unqualified) proposals with their runs, and the graduation rate per lens, graduated / (graduated + parked + rejected). Tested over fixture runs and notes."
    check:
      command: "node --test tests/ops-einstein.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "Qualify opens a seedling on a chosen run's PROPOSALS.md with a qualification brief. It walks the operator through one open proposal at a time, asks the spec questions it needs, and records each verdict in PROPOSALS.md: graduated with its task id, parked, or rejected with a reason. Each problem shows its evidence, test result, impact and confidence first, and its solutions with their Executable by AI labels second. A problem can graduate as an implementation task or as an RS investigation when its solution is unknown or not executable by AI. It mints each graduated proposal in the seedling's backlog worktree with `origin: {by: agent, via: einstein, note, run}`. backlog_cli lint accepts that origin, and `list --json` can filter to via einstein. Run now starts NF-MV3GIZXE2PNQ's run with an optional lens."
    check:
      command: "node --test tests/ops-einstein.test.mjs tests/brainstorm-brief.test.mjs tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md has an EINSTEIN section: the row, Run now, Qualify, the preview, where verdicts are kept. Its 'Behaviour the tests pin' list names tests/ops-einstein.test.mjs."
    check:
      command: "grep -q 'EINSTEIN' docs/OPS-MENU.md && grep -q 'ops-einstein.test.mjs' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-3-0-2, unit: 3, model: gpt-6.1-sol, pr: 274, cycle_minutes: 51, ci_attempts: 1, first_pass: true }
---

The operator's qualification step for Einstein (2026-10-11 Einstein brainstorm, idea note
`2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). Einstein's ideas go into
their own pool, not the backlog. The operator is walked through each one, clarifies it and answers its spec questions
before it graduates. Graduated tasks are marked as Einstein-sourced, so their progress through the pipeline can be
tracked and analysed apart from operator-created tasks and implementation agents' found work (EN-MV3G8QEMXMRP's
`backlog_cli actuals` filters by origin). A rejection is recorded with its reason, so later runs' repeat check does
not propose the idea again.

Agent decision (2026-10-11, yolo): qualification is a seedling on the run's PROPOSALS.md, not a new interview flow.
Why: the seedling already ends in minting into a locked backlog worktree (BF-MV3B56KUB30J). Alternatives: a new
qualification tool (rejected: duplicates the seedling); MINT per proposal (rejected: loses the run's context).

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): unblocked. EN-MV3G8P9YASX6, EN-MV3G8Q15H3WU and NF-MV3G8ORUXYLF go in depends_on and the row is TODO. Why: the block was only an ordering wait. Alternatives: keep it BLOCKED (rejected, as for EN-MV3GIZSVRK3O).

Agent decision (2026-10-13, yolo): route undone, back to owner agent, by the program session. Why: program 2026-10-11-3 routed units 5-8 of socrates-einstein-2 ops (#258) when both of unit 5's agents hit the Codex vendor error "Selected model is at capacity"; a probe of gpt-6.1-sol at 08:15Z answered, so the capacity condition has passed and the lane hold 5674f289 is released. Alternatives: wait for the operator (rejected: a transient vendor condition, not a decision); switch the lane to Claude (rejected: the operator asked for Codex, and a started stage's plan is not edited).

Agent decision (2026-10-14, yolo): import qualification verdicts on the host after the seedling exits, using a private receipt of the initial verdicts and validating graduated task provenance in its locked mint worktree. Why: investigator-writable Markdown cannot qualify proposals, and parked/rejected verdicts must stop scheduled backpressure too. Alternatives: trust verdict text directly (rejected: an investigator could qualify its own suggestions); grant the seedling JSON state writes (rejected: weakens the existing Markdown-only sandbox).
