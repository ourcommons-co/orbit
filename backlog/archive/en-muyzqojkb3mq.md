---
id: EN-MUYZQOJKB3MQ
title: Choose and record each plan's provider from headroom when a program or batch is planned
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/briefs/PROGRAM.md and the brief built by chain/batch_plan_brief.mjs tell the planner to read `orbit chain headroom --json` and write an explicit `engine: { provider, model }` into every plan. Each candidate in the one AskUserQuestion names its provider, that provider's usage window and why it was chosen. tests/program-brief.test.mjs and tests/batch-briefs.test.mjs assert the new instructions, and fail on the briefs before the change."
    check:
      command: "node --test tests/program-brief.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "In yolo, where the ask guard refuses the planner's question, the planner follows `models.prefer` from headroom (Claude when it is null) and records the choice as an agent decision naming the provider and the readings, so it can be seen afterwards. tests/yolo-briefs.test.mjs or tests/program-brief.test.mjs asserts it."
    check:
      command: "node --test tests/program-brief.test.mjs tests/yolo-briefs.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "An optional default provider (documented in docs/CONFIG.md, e.g. `chain.defaultProvider` in a project's .orbit/config.json) is used when a plan names none and the planner was not asked. Without it, behaviour is unchanged (claude). plan-check tests cover set, unset and an invalid value."
    check:
      command: "node --test tests/plan-check.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Decide, as an agent decision recorded here, whether a stage's provider is fixed when the stage starts rather than in the program snapshot taken at setup (docs/PROGRAM.md, snapshot section). If yes, a stage that has not started follows `models.prefer` without a full re-plan, tested in tests/program.test.mjs. If no, docs/PROGRAM.md says why."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md and docs/BATCH.md say that planning chooses the provider from headroom, how yolo records it, and the default-provider setting."
    check:
      command: "grep -q 'headroom --json' docs/PROGRAM.md && grep -q 'headroom --json' docs/BATCH.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 in a project repository. Neither lane plan had an `engine` block, so both took the
default `claude` and the snapshot recorded `claude-opus-5-5[1m]`. When the program was set up, Codex's weekly usage
was at 20% against Claude's much higher figure, so headroom would have pointed to Codex. The operator was never
shown the choice, and in yolo the planner's one question is refused anyway.

Cause: chain/briefs/PROGRAM.md's single question lists tasks, stages, lanes, surfaces, limits and cost, but not the
provider. The batch planning brief's candidate question doesn't mention it either. Neither brief tells the planner
to read headroom and set `engine.provider` (added by EN-MUYTT40FFTAW). The only steering is in AGENT.md and
SUPERVISOR.md: "propose engine.provider: codex in the next plan or re-plan". That comes after the provider is
already fixed in the snapshot, which covers every stage, including ones that haven't started.

Agent decision (2026-10-08, yolo): Keep each lane's provider and model fixed in the program snapshot at setup,
including unstarted stages. Why: provider changes affect model compatibility, recovery behavior and dollar
allowances (Codex units use token-only accounting); the reviewed plan and grant baseline must stay reproducible.
Planning now selects the provider before snapshotting. Alternatives: choose again at stage start without a
re-plan; declined because it would silently change reviewed execution and accounting. Use the existing bounded
re-plan and rebase for a later provider change in unstarted stages (AC4).

Agent decision (2026-10-08, yolo): Add optional chain.defaultProvider as a fallback only for plans that omit
engine.provider; explicit plan choices take precedence, and an unset default stays Claude. Why: unattended
callers need a project preference without overriding planning's recorded headroom decision. Alternatives:
override headroom with the config setting, or infer the provider from a model name; both hide the actual choice.

Validation: all focused AC checks passed. The new planning-brief assertions failed before the changes.
The complete npm test list passed with `node --test --test-concurrency=2 tests/*.test.mjs`: 1,247 tests,
zero failures or skips. Local CPU contention tripped the backlog-map timing assertion with the default
concurrency, so the full run limited concurrent files without changing tests or thresholds. The config
fallback fix also passed the headroom, LOAD and live-run tile regressions (84 tests with plan-check).
