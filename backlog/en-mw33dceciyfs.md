---
id: EN-MW33DCECIYFS
title: "Router: observe what the harness applied at every launch site"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW1QPL50NFJN
  - T-MW30UAD8KCRF
  - T-MW1EB25ZHDKA
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "After a routed launch at each of the interactive, BATCH and headless sites, that launch's end line (`{ v, kind: 'end', launch, ... }`, `launchEnd` in lib/router/launch-log.mjs, which `readLaunches` folds into its launch) carries `receipt: confirmed` when a fixture transcript or rollout shows the requested model and effort, `mismatch` when it shows another, and `unknown` when there is none. BATCH and headless write that line today; the interactive site, which writes none, appends one when the launch returns, with the end fields it cannot know left null. No second row kind is added (no `kind: \"receipt\"` line), and the end line a site already writes for a launch the Router did not route stays as it is."
    check: { command: "node --test tests/router-receipts.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A routed headless launch's durable-plan receipt (`stageReceipt`, called from ops/dispatch_headless.mjs) carries the same observation instead of always `unknown`, and `orbit router report --json` counts `receipts` from each launch's folded end line, as lib/router/report.mjs does today, the interactive site's included."
    check: { command: "node --test tests/router-receipts.test.mjs tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Launch adapters', 'Launch sites', 'Launch telemetry and report') says where each site observes, that the observation is the end line's `receipt`, and what `unknown` means; it no longer says an interactive launch has no end line."
    check: { command: "! grep -q 'An interactive launch has no monitor and no end line' docs/ROUTER.md && grep -q -i 'interactive launch.*end line' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: lib/router/launch-log.mjs }
    - { kind: path, ref: lib/durable-plan-dispatch.mjs }
    - { kind: interface, ref: "orbit router report", from: T-MW1QPL50NFJN }
  outputs:
    - { kind: path, ref: .orbit/router/launches.jsonl, ac: [AC1] }
    - { kind: interface, ref: "lib/durable-plan-dispatch.mjs stageReceipt", ac: [AC2] }
    - { kind: interface, ref: "orbit router report --json", ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/launch-log.mjs, lib/router/launch.mjs, lib/router/launch-site.mjs, lib/router/unattended.mjs, lib/router/report.mjs, lib/durable-plan-dispatch.mjs, ops/dispatch_headless.mjs, ops/agents.zsh, chain/claude-agent.mjs, chain/codex-agent.mjs, chain/mirror-agent.mjs, chain/run.mjs, docs/ROUTER.md, tests/router-receipts.test.mjs, tests/router-report.test.mjs, tests/router-launch-log.test.mjs, tests/router-launch-sites.test.mjs, tests/dispatch-headless.test.mjs]
    changes: [run-log, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a201a9-b654-7090-922f-1ab89d6e11f1, usage: { input: 189780, cache_read: 7479936, output: 28208 }, context_pct: 77.7 }
---

`observedClaude` and `observedCodex` in lib/router/launch.mjs read what a harness applied, and `launchReceipt` compares it with
what was asked. They have no production caller: `stageReceipt` is called from ops/dispatch_headless.mjs with `observed` left
null, so every receipt is `unknown`, and interactive and BATCH launches write none. T-MW1M6DF4ALAQ checked this on 2026-11-05.
So the operator's "harness misfires" (their vision for the Router pane, docs/plans/router-ops-pane.md) can never show: the
launch log's `receipt` would read `unknown` forever, and the pane's `applied` and `mismatch` would stay empty.

This task observes after a launch, from what the harness already wrote (its transcript or rollout), for routed launches at each
site. It calls no model. It appends `{v, kind: "receipt", id, receipt}` to `.orbit/router/launches.jsonl`, leaving the launch's own
line as it is; the reader takes the latest for each `id`, and T-MW1QPL50NFJN's report counts it. Headless also passes `observed`
to `stageReceipt`, so the durable plan's receipt stops being always `unknown`.

Boundaries: a `mismatch` is reported, as a problem on the pane; it stops nothing at a root launch. S14 (EN-MW2S3KTM8J06) owns what a
child's mismatch stops. A fixed launch gets no receipt: nothing was requested. No observation stays `unknown`, never `confirmed`.
Where in each site the observation runs (a foreground wrapper's return, a run's end, the dispatch monitor) is this task's to choose.

Tests that prove it: each site's observation over a fixture transcript or rollout with a stub harness: a match, a different model,
a requested effort not applied, and no transcript at all, asserting the line appended and the report's counts.

## Practical-routing amendment (2026-11-09)

Extend observed-versus-requested receipts to exact provider, native effort and policy version at every unattended site. Missing native observations remain unknown; do not infer effort from launch arguments.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building: BATCH and headless launches already record what was observed, but as `kind: 'end'` rows (lib/router/launch-log.mjs:138-143, folded at :224-226), not the `{kind: "receipt", id, receipt}` lines AC1 describes, and a fixed launch also writes an end row (lib/router/unattended.mjs:77), against "a fixed launch appends none". The report already counts receipts (lib/router/report.mjs:66). Open: the interactive site writes nothing (ops/agents.zsh:2452), and `stageReceipt` is called without `observed` (ops/dispatch_headless.mjs:361). Decide first whether the criteria follow the shipped row shape, and amend them before building.

Agent decision (2026-11-21, yolo): the criteria follow the shipped row shape; AC1 to AC3 are amended to it. The observation is the `receipt` on each launch's `kind: 'end'` line, not a separate `{v, kind: "receipt", id, receipt}` line, so the paragraph above that describes one is superseded; what remains to build is the interactive site's end line and `observed` passed to `stageReceipt`. Why: BATCH and headless already record the observation on that line, `readLaunches` folds it and the report already counts it, so a second row kind would record one fact twice and need a second fold. Alternatives: keep the `receipt` line (rejected: it duplicates the end line's field and the reader would have to reconcile the two); drop the end line's `receipt` for an unrouted launch to meet "a fixed launch appends none" (rejected: that is shipped behaviour the criteria did not need changed, and an unrouted launch's observation still shows a harness misfire).

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MW30UAD8KCRF for ordering only (both write ops/agents.zsh, ops/dispatch_headless.mjs, lib/router/unattended.mjs and tests/dispatch-headless.test.mjs); depends on T-MW1EB25ZHDKA for ordering only (both write tests/router-launch-sites.test.mjs; lib/router/launch.mjs (EN-MW2S3LG99DUC), lib/router/report.mjs and tests/router-report.test.mjs (T-MWINU9DKL4C8) are ordered through it). It needs none of those tasks' behaviour.

Agent decision (2026-11-22, yolo): use a launch-scoped native session ID for interactive receipts and append the durable stage receipt at monitor exit. Why: the native transcript can identify the applied tuple and the plan stores one immutable receipt per attempt. Alternatives: select the newest transcript in the worktree (rejected: overlapping sessions can supply another launch's evidence); write an unknown plan receipt at startup and replace it at exit (rejected: it would rewrite an immutable attempt).
