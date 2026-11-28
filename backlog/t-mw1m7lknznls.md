---
id: T-MW1M7LKNZNLS
title: Record the context reading and per-run usage evidence for headless dispatches
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 3
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: easy }
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-investigate-adapting-programs-or-retiring-in-fav.md", session: bf035935-94f4-4ba5-b7d8-e20a5800b28d }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When a headless dispatch's monitor (ops/dispatch_headless.mjs) finishes, it writes `evidence.json` beside `exit.json` in the run folder: provider, model, `usage` (input, cache_creation, cache_read, output) and `cost_usd` for Claude, `tokens` for Codex, `context_pct` (the last context reading the harness transcript yields, through chain/context-pct.mjs), and `ended`. A measurement the transcript does not supply is absent, never 0 or null; a transcript that cannot be read leaves the file with the identity fields only. tests/dispatch-evidence.test.mjs drives the monitor over fixture transcripts for Claude and Codex (a stub stands in for the provider process, never for the module) and asserts the file's fields and absences."
    check:
      command: "node --test tests/dispatch-evidence.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/task_actuals.mjs` reads `context_pct` into a task's actuals at close for Claude and Codex sessions, absent when unmeasured, and `backlog_cli.mjs actuals --json` carries it per task; existing fields (model, cost_usd, usage, tokens) and the rule that unknowns stay absent are unchanged. The same test file covers the actuals path over the fixture transcripts and a transcript with no context reading."
    check:
      command: "node --test tests/dispatch-evidence.test.mjs && grep -q 'context_pct' ops/task_actuals.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Headless dispatch' Logs paragraph names `evidence.json` and its fields, and backlog/README.md's actuals description names `context_pct`."
    check:
      command: "grep -q 'evidence.json' docs/OPS-MENU.md && grep -q 'context_pct' backlog/README.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a510-8781-7851-a366-ad2be49ad9df, usage: { input: 226543, cache_read: 25601536, output: 61016 }, context_pct: 13.7 }
---

A chain run logs each unit's `agent-usage` (tokens and cost) and `context` (pct at handover) in its run folder, and
the program settles metrics from them (chain/program-model.mjs `metrics`). A headless dispatch (`orbit dispatch
--headless`) records only `brief.md`, `run.json`, `events.jsonl`, `stderr.log`, `final.md` and `exit.json`
(ops/dispatch_headless.mjs:9-10; structured usage only for Mirror). `ops/task_actuals.mjs` already reads Claude cost
and usage and Codex tokens from the harness transcript when a task closes, so cost is not the gap: the context
reading and a per-run evidence record in the dispatch folder are. The drain loop (T-MW1M7LR0RHTS) runs every task
through headless dispatch and its end report, Einstein (ops/einstein_brief.mjs reads "run actuals") and the ledger
need the same evidence a program unit left behind.

Keep the change inside the existing readers: extend `sessionActuals` and the monitor's exit path rather than adding a
parallel reader; keep the rule that a missing measurement is absent (ops/task_actuals.mjs's comment: "missing
measurements stay absent"). Mirror keeps its own adapter record; `evidence.json` for Mirror carries what
`mirrorSessionUsage` already gives.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work. Keep the evidence; do not assume hard caps survive: "Often the caps are arbitrary and disrupt work for no good reason."
- Operator decision (2026-11-04): replace programs with a drain loop over the backlog.

Tests that prove it: tests/dispatch-evidence.test.mjs, built on tests/helpers/ops-fixture.mjs with a temporary HOME
and `withoutOrbitEnv`, fixture transcripts in the shapes chain/usage.mjs and chain/context-pct.mjs read (one Claude
stream-json with usage and a context line, one Codex event stream, one with no context reading, one unreadable),
asserting the written `evidence.json` and the `actuals --json` output, exit codes included; a failure case for the
unreadable transcript.

Agent decision (2026-11-04, yolo): reuse dispatchedActuals for the monitor's final cumulative snapshot and keep closure's earlier snapshot. Why: both paths retain the same session identity checks, transcript lookup and unknown-field rules. Alternatives: add a separate evidence parser (rejected: duplicates the existing readers); make closure read evidence.json (rejected: the monitor writes it only after the provider exits).

CI handoff (2026-11-04): AC1-AC3 pass and the final affected run passed 1567/1567. Run 41784655058 on head 72f037bde3050a9bcea28d9fd258d528d229ff00 failed only the existing Mirror progress fixture's SQLite writer (`database is locked`), tracked as BF-MW1R0NT9OOY4. The two authorized CI recovery rounds were used, so the task was reopened/routed and auto-merge disabled. The operator subsequently instructed this session to resolve the fixture contention and get CI green, authorizing continued repair and publication in this PR.
