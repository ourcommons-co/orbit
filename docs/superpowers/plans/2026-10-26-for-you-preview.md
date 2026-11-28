# FOR YOU detail preview implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline implementation and final independent review.

**Goal:** Make waiting items actionable while retaining a bottom overview inside the visible preview.

**Architecture:** Extend the version-1 snapshot consumer in `ops/for_you.mjs` with a pure `renderPreview(snapshot, id, data, options)` function. The `pane` entry point reads retained BACKLOG and menu caches only. Keep collection and publication in the existing menu worker.

**Tech stack:** Existing Node, plain sh, zsh, shared terminal styles and cell fitting; no dependencies added.

**Spec:** `design/ops-menu-v2/README.md`, reviewed decisions, and `backlog/archive/en-mvofh45qhrno.md`.

## Global constraints

- Use version-1 freshness/capturedAt; no collection, CLI fallback or repository writes in previews.
- Reuse `previewText` with retained ledger/live criterion marks; never guess terminal shortcuts.
- Respect both FZF dimensions, NO_COLOR and shared palette; other previews retain behavior.
- Local checks are focused suites, affected tests and shell syntax/lint; full-suite evidence is final-head CI.
- Reference lock: compact monospaced detail/overview split, role badges, supplied palette and ten-cell info labels from the reviewed handoff.

## Review focus

- Stale terminal mapping while the agent remains fresh must not advertise a shortcut.
- Missing and partial snapshots must not invent healthy counts or invoke CLI fallback.
- Tiny panes and wide Unicode must not wrap the overview below the viewport.
- Retained worktree criteria must override main's marks through BACKLOG's existing semantics.
- Ordinary queue/memory/backlog/program previews must keep their existing behavior.

### Task 1: Bounded cache-only preview

**Files:** Modify `ops/for_you.mjs`, `ops/ops_menu.zsh`, `ops/ops_view.sh`, `docs/OPS-MENU.md`; create `tests/for-you-preview.test.mjs` and its review coverage registration.

**Interfaces:** Consume the existing version-1 `for_you.json`, `backlog/ledger.json`, `backlog/live.json`, `backlog.count`, `batch.count`, `mq.row`, `tokens.row`, `load.row`, `base`. Add `project` and `main.state` cache adapters for existing project/ref facts. Export pure `renderPreview(snapshot, id, data, {width, height, now})`; route all three attention kinds through `pane`.

- [x] Write regression fixtures covering task/criteria states, queue/memory next steps, freshness, adapters, widths/heights, real shell entry points, color, resize, no probes and repository digests.
- [x] Run the new file and observe missing-renderer/wiring failures.
- [x] Implement pure detail, overview adapters and bounded layout, then wire the cache reader and existing menu worker.
- [x] Document sources, short-pane order, unavailable behavior and tests; register coverage.
- [x] Run new/existing focused suites, affected suites, ShellCheck and zsh syntax checks; mark local criteria and propose task closure conditional on CI. Final affected run: 839/839; focused preview: 15/15; independent review findings fixed with failing-then-passing regressions.
- [ ] Review, commit explicit paths, publish PR under YOLO, record final-head CI evidence and queue merge.

## Decisions and consultation

Short panes reserve up to eight rows for overview while retaining at least four detail rows. Drop overview facts from the bottom (main, machine, budgets, merge q, programs, backlog, agents); below six rows retain only the rule, and at one row use the rule alone. Detail truncation gets an omission indication and preserves the action hint when space permits.

Design map domain query: “Prefer pure bounded preview rendering over live probes when cached snapshots supply selection detail”. Applied SAHP-13-RESOURCE_BASED_CONTRACTS_ADDITIVE: consume the existing aggregate without changing the version-1 schema. Project query: “what decisions govern FOR YOU preview cached backlog criteria and terminal routing”; applied PH8F96B317760A7804B37A-S1-LIVE_FIXTURES_ISOLATED_STUBBED (isolated HOME/project fixtures and blocked probe tools) and PHC89AEDAE85289AE7BBC2-S1-PREVIEW_LINES_WITHIN_WIDTH (cell-width assertions including 50/80/120 columns).
