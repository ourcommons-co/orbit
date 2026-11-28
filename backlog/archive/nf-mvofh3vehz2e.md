---
id: NF-MVOFH3VEHZ2E
title: Show what waits on the operator as FOR YOU rows at the top of the Ops menu
type: NF
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - EN-MVOFGMJD9TBA
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: "ops/for_you.mjs exports pure aggregation/rendering over supplied snapshots: waiting root-agent sessions from the existing agent-holds/status path, MERGE QUEUE only at fix or stop, MEMORY at pending >= a positive trigger. It deduplicates sessions, scopes them to the project, and ignores malformed/unavailable counts. Reuse existing collectors under the current menu cache worker; add no separate FOR YOU probe implementation or polling loop."
    covers: view-test
    check:
      command: test -f tests/for-you.test.mjs && node --test tests/for-you.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: The background cache builder atomically publishes for_you.json and for_you.rows from the same snapshot. Empty or cleared facts remove the relevant row and omit an empty section; failed reads are represented as unavailable, never invented zero/healthy data. ops_view.sh remains a cache reader. The rows task retains BACKLOG ledger.json/live.json under <cache>/backlog for the menu lifetime and owns local refresh in the existing background worker, including agents, criterion marks and memory counts. Remote cadence is unchanged; only one local collection may be active.
    check:
      command: test -f tests/for-you.test.mjs && node --test tests/for-you.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: "Agent rows show '✋  Claude · <ID> waiting on you' or Codex, warn #ff9e64 for Claude and spinner #bb9af7 for Codex, and 'enter → ⌘N' only with a verified usable shortcut: ⌘1–⌘8 for those positions and ⌘9 only for the actual last tab; other positions say enter → tab. Enter focuses the recorded Ghostty terminal by ID via the WORKTREES path; missing/stale identity reports unavailable without focusing another terminal. Queue and memory attention rows open their existing views without taking a merge or memory-swap action."
    check:
      command: test -f tests/for-you.test.mjs && node --test tests/for-you.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: A fresh menu selects the first FOR YOU row, otherwise WORK's first row. Refresh preserves an existing focused action; if it disappears, focus falls back to an actionable row. Waiting-to-working, session exit, queue recovery and memory below trigger all clear attention.
    check:
      command: test -f tests/for-you.test.mjs && node --test tests/for-you.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    text: docs/OPS-MENU.md has '## FOR YOU attention rows', documents data sources, unavailable terminal behaviour and refresh/selection, and lists the new fixture/PTY tests.
    covers: docs-updated
    check:
      command: rg -Fq '## FOR YOU attention rows' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC6
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: ops-view
unblock:
  kind: build
  effort: hard
actuals: { model: gpt-6-astra, harness: codex, session: 01a175ec-74bc-7872-a621-951e7e6383cf, usage: { input: 197093, cache_read: 12425088, output: 61809 } }
---

Show actionable waiting states at the top without adding probes to the foreground menu.

Design target: [Ops menu v2 handoff](../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: create `ops/for_you.mjs` and `tests/for-you.test.mjs`; modify `ops/ops_menu.zsh`, `ops/ops_view.sh`, and docs. Consume `ops/agent_holds.mjs` AGENT/HOLD records and the existing terminal mapping from `ops/agents.zsh` / WORKTREES. AGENT records themselves do not contain terminal IDs: join via the existing shell/terminal mapping, never infer identity from a mutable title. Reuse status semantics from `ops/tab_status.mjs`, without changing them.

Interface for EN-MVOFH45QHRNO: `for_you.json` is `{version:1, items:[...]}`. Each item has `id`, `kind` (agent|merge-queue|memory) and its relevant supplied facts. Agent items carry `tool`, `agentKey`, `taskId` (nullable), `title`, `worktree`, `terminalId` (nullable), `tabIndex` (nullable), `status`. Queue items carry `level`, `summary`; memory items carry `pending`, `trigger`, `proposal`. IDs are stable and tab/newline-free: `__for_you_agent_<encoded-agent-key>__`, `__for_you_mq__`, `__for_you_memory__`. Publish rows before incrementing the existing cache generation. Readers tolerate missing snapshots and unknown optional fields.

Tests: two providers; root vs child threads; duplicate holds; unrelated project; unknown task/terminal; stale terminal; fix/stop vs other queue levels; memory boundary and malformed count; clear-on-refresh; hostile label text; plain output. Until EN-MVOFH45QHRNO, attention rows may use the corresponding existing pane or a small honest cached detail fallback.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Snapshot ownership: change _backlog_pane in ops/backlog.zsh to retain ledger.json and live.json under <cache>/backlog instead of discarding its temporary directory. Reuse _backlog_live_records/_backlog_live and their agent/worktree/criterion semantics; share the collection with FOR YOU and WORKTREES. The existing _ops_cache_build worker schedules local refresh every 10 seconds, one collection at a time, while retaining its existing 60-second remote/fetch schedule. Refresh memory counts from their existing local source at the same local cadence. A failed fetch cannot prevent local refresh. Publish the completed local generation before incrementing the menu generation; remove its cache on menu exit. No additional FOR YOU watcher/poller or new process/remote probe implementation.

for_you.json also carries capturedAt and freshness metadata for each source. A snapshot older than 30 seconds or a failed collection is unavailable, never silently healthy or indefinitely waiting. Key agent records by session/start identity in addition to PID and verify it when joining terminal mappings. Existing watchers do not cover every external/background session; reuse agent_holds for those too. Extend tests for external sessions, missing/expired watcher data, PID reuse, failed fetch with local refresh continuing, slow/failed collectors, and 9th/non-last/10th tab hints. Use an injected clock.

Agent decision (2026-10-26, yolo): retain BACKLOG snapshots and schedule reuse of existing local collectors in the current menu cache worker. Why: one-shot collection discards criterion data and cannot clear waiting rows while the menu stays open. Alternatives: add an independent FOR YOU polling service (rejected: duplicates probes and lifecycle ownership); keep one-shot snapshots forever (rejected: attention and acceptance marks become stale).

Agent decision (2026-10-26, yolo): publish paired snapshots through atomic directory pointers, retain legacy HOLD keys with additive session/process identity, and withhold ambiguous terminal shortcuts. Why: readers need complete generations and Enter must identify the same live session. Alternatives: replace all legacy keys (rejected: unrelated cleanup/dispatch consumers rely on them); trust PID-only or same-folder terminal ownership (rejected: reused PIDs and multiple external sessions can focus the wrong terminal).
