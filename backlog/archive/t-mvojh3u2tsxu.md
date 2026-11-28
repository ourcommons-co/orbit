---
id: T-MVOJH3U2TSXU
title: Support Codex for project-map refresh without weakening quota or budget gates
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The real project refresh command accepts an explicit Codex provider, distils and merges a fixture delta, publishes valid entries and current embeddings, and resumes without re-distilling unchanged sources. The default Claude path retains its current behavior. Named Codex project refresh cases fail without the new provider support."
    check:
      command: "grep -q 'Codex project refresh:' tests/design-map-project.test.mjs && node --test --test-name-pattern='Codex project refresh:' tests/design-map-project.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Codex refresh uses its own fresh quota reading, a documented bounded execution budget and isolated structured-output turns. Missing quota, exhausted quota, malformed output and timeout fail or skip with explicit diagnostics before publication; the prior served map and source catalog remain usable. Codex's unreported dollar cost stays unknown, never zero or a fabricated Claude cost. Existing Claude quota and dollar caps remain enforced."
    check:
      command: "node --test tests/design-map-project.test.mjs tests/design-map-dev.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents provider selection for project refresh, provider-specific quota and budget limits, cost-reporting differences and resume provenance. docs/PROVIDERS.md identifies the Codex launch and its isolation. Documentation checks pair those claims with the implementation."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a175d3-09ce-77b3-92ac-9f31784635b4, usage: { input: 163007, cache_read: 9341952, output: 45129 } }
---

Found while deploying the reviewed RFC label repair and reconnecting the project map
on 2026-10-26. The operator authorized Codex for refresh when Claude is constrained.
The served project map contains 6,053 valid entries, but its latest refresh was skipped
at 81% Claude weekly usage. The fresh reading during recovery was Claude 92% and Codex
90%; no provider turn was launched and no quota threshold was raised.

`ops/design_map_refresh.mjs:34-49` always requests Claude headroom and requires its
7d/5h windows; `refreshProject` defaults to Haiku and passes Claude-only options to
distillation and merge. `ops/design_map_distill.mjs:237-280` launches `claude -p`,
assumes Claude-style dollar metering and reads Claude headroom (missing
`total_cost_usd` currently defaults to zero). Passing a Codex
model name alone therefore cannot switch providers. The project map is already
populated and connected; this is incremental refresh provider support, not a new
history intake or an RFC corpus repair.

Reuse the repository's Codex isolation and quota conventions where they fit:
`ops/design_map_repair.mjs` already launches isolated schema-constrained Codex turns
and gates its weekly usage; `chain/codex.mjs` preserves unknown dollar cost. Do not
impersonate Claude with a wrapper or replace unknown cost with zero to get through
the existing dollar cap. Bound Codex work explicitly, keep provider/model provenance
in resumable records, and prevent an interrupted provider switch from mixing an
incomplete source catalog into the served map. Preserve the current Claude default.

Tests that prove it: add named `Codex project refresh:` cases beside the real refresh
fixtures in tests/design-map-project.test.mjs. Run the command as a child process
against a scratch repository, temporary HOME and stub provider executables using
withoutOrbitEnv; inspect published entries, source identities, embeddings and ledger
diagnostics. Cover a successful incremental refresh, changed-source replacement,
resume, no-change, missing/exhausted quota, malformed structured output and bounded
timeout. Stubs replace only process boundaries. Add focused pure cases for any
provider-specific metering policy, using the shapes its caller actually passes.
No live provider spending is needed for regression evidence.

Agent decision (2026-10-26, yolo): capture provider support as a separate feature while restoring the existing maps immediately. Why: refresh currently assumes Claude dollar metering, and both accounts were already near their weekly limits. Alternatives: pass a Codex model to the Claude launcher (rejected: does not change provider); raise the refresh quota gate (rejected: consumes the reserved allowance and does not implement provider support).

Agent decision (2026-10-26, yolo): use explicit provider selection with Codex limited to 24 serial turns, 120000 ms per turn and 600000 ms per invocation, requiring quota evidence no older than 15 minutes. Why: Codex cannot enforce a dollar cap, and rereading old quota cannot authorize new spending. Alternatives: infer the provider from the model name (rejected: launch and metering would remain ambiguous); raise the Claude quota threshold or price Codex tokens as Claude dollars (rejected: weakens the reserved allowance and invents metering).

Agent decision (2026-10-26, yolo): merge and embed a complete catalog-selected generation before promotion, and re-distil unpublished records when provider or model changes. Why: interrupted attempts must not mix partial histories into the served map. Alternatives: merge every raw record left on disk (rejected: includes abandoned deltas); reuse unpublished records across providers without matching provenance (rejected: hides the selected provider/model and incomplete repair state).
