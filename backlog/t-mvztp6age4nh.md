---
id: T-MVZTP6AGE4NH
title: Label Codex daemon and headless worktrees by their provider, not as Claude Agent View
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md", session: 34e87158-bc49-442e-ac9a-0cca7c7de2d5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression 'codex daemon task is not Agent View' feeds agent_holds fixture rows for a Codex app-server daemon task (the `kind:'bg'` row agent_holds.mjs:618 emits) through the three renderers (clean_view.mjs WORKTREES rows, backlog_view.mjs's in-flight tag, and the `_wt_agent_go` / fallback messages in ops/agents.zsh) and asserts each names Codex and `codex agents`, never 'Agent View' or 'claude agents'; a Claude background row still says 'Agent View (claude agents)'. It fails on the parent commit."
    check:
      command: "rg -qF 'codex daemon task is not Agent View' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='codex daemon task is not Agent View' tests/ops-worktrees.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The ⌘3 worktree picker's origin column distinguishes a headless Codex or Mirror worktree from a background Claude one (today `_wt_origin` decides by path and `_task_headless` puts every provider under .claude/worktrees, so all show as 'bg = background Claude session'); a fixture test over `_wt_origin`'s inputs (the headless run record's provider) proves it, and the picker header no longer equates bg with Claude."
    check:
      command: "! rg -qF 'bg = background Claude session' ops/agents.zsh && node --test --test-name-pattern='origin' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head has a passing required ci-ok run, recorded with run id and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a095-5cf0-7243-8148-c5b529d19a7c, usage: { input: 74484, cache_read: 1215488, output: 7528 } }
---

## What is wrong

The operator reports a "Codex agents command centre" that "seems a bit buggy" and asked whether Orbit built it.
Verified 2026-11-03: Orbit has no Codex agent list. The deck's third tab is titled "🟣 Codex"
(`ops/tab_status.mjs:62`) but runs Orbit's `wt` worktree picker (`ops/agent-deck.applescript:170-177`;
docs/OPS-MENU.md:47-48, docs/PROVIDERS.md:92 "The WORKTREES role is not itself a Codex task"). Codex itself has
`codex agents` ("Browse all agent sessions on the shared local app-server daemon", codex-cli 0.166.0 `--help`),
which Orbit mentions once in docs (docs/OPS-MENU.md:2991-2992) and never calls.

The bug behind the "buggy" feeling: `ops/agent_holds.mjs:618` gives the Codex app-server daemon (which hosts
Codex's "Run in background" tasks) `kind:'bg'`, and three renderers then treat any `bg` as Claude's Agent View:

- `ops/agents.zsh` ~:1469 (`"$key runs in background: Agent View (claude agents), $dir"`) and the fallback ~:1484
  ("No live agent tab is known for $dir. Check Agent View (claude agents) for background jobs.");
- `ops/clean_view.mjs:252` ("background · Agent View (claude agents)");
- `ops/backlog_view.mjs:324` ("a background Claude session … in claude agents (⌘2)").

So a Codex task that was sent to the background is reported as a Claude session and the operator is sent to ⌘2,
where it is not. Separately, the ⌘3 picker header says "bg = background Claude session" (~:466) while `_wt_origin`
(~:383-388) decides by path and `_task_headless` (~:1895) creates headless worktrees for Claude, Codex and Mirror
alike under `.claude/worktrees`, so headless Codex and Mirror worktrees are shown as background Claude.

## Root-cause hypothesis

`kind:'bg'` conflates "hosted by a background daemon" with "Claude Agent View". The row already knows its tool
(agent_holds emits `tool` per row; check the column layout at agent_holds.mjs `format`). Fix: renderers branch on the
tool for `bg` rows: Claude → "Agent View (claude agents, ⌘2)", Codex → "Codex background (codex agents)", and for
headless worktrees read the provider from the headless run record (`ops/dispatch_headless.mjs` writes `run.json`
with the provider; `orbit dispatch status` reads it) instead of the path. Confirming evidence: the fixture rows
render the provider's name; refuting evidence would be a `bg` row with no tool, in which case extend agent_holds to
carry it and say so in the PR.

## How

Follow templates/kinds/bugfix.md. This is a labelling fix, not a Codex agent list: do not add `codex agents`
parsing here (that is T-MVZTP6F5SCN1's scope). Keep T-MVPWSPLKQS3X's infrastructure layer (Agent View, spares and
helpers) intact. The deck's "🟣 Codex" tab title is misleading but is also T-MVZTP6F5SCN1's decision; here, change
only the picker header text and docs so they stop saying bg = Claude.

Docs: docs/OPS-MENU.md WORKTREES and BACKLOG wording for background rows; docs/PROVIDERS.md if it describes the bg
label.

## Design map and project map

Routed domains: architecture-and-boundaries, interfaces-and-apis, process-and-delivery. Read in the seedling:

- DAI-06A-MULTIAGENT_ABSTRACT_UNTIL_FAILURE (trade-off): on failure or when the operator must act, expose which
  component (which provider) it is; "Generic failure messages that hide which agent in a pipeline broke" is the
  anti-pattern this fixes.
- BVC-11-CENTRAL_AGENT_VISIBILITY: the check is that the operator can see which agent awaits them from one place;
  a wrong pointer fails it.
- PHD7D1A7C6D22CCC756A9B-S1-DECK_RESULT_SOURCES_PER_SURFACE (gotcha): each deck surface reads results from a
  different source; "sending readers to the wrong tab" is exactly this bug.
- PHEE4B25B9FAAFC0DED841-S1-HARNESS_NAME_HARDCODED_EIGHT_PLACES: a provider name hard-coded in several renderers
  drifts; factor the label once (a small helper in agent_holds.mjs or a shared ops module) rather than fix three
  strings.
- T-MVPWSPLKQS3X (archived): the infrastructure layer the `bg` kind came from.

## Tests that prove it

- tests/ops-worktrees.test.mjs: 'codex daemon task is not Agent View' over fixture agent_holds rows for a Codex
  daemon task and a Claude bg session, through clean_view.mjs and a source-level pin on the zsh messages.
- tests/ops-backlog.test.mjs: the in-flight tag for a Codex background task names Codex.
- An origin case: headless run records for claude, codex and mirror under `.claude/worktrees` render three
  different origins in the picker.

## Related

Seedling: ~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md. Archived:
T-MVPWSPLKQS3X, T-MVUD3KAWIMP3 (launch inventory: Codex has no Orbit background mode; "Run in background" hands the
task to Codex's daemon), NF-MV8S57RUSFLF (headless dispatch run record). Companions: T-MVZTP5WF8AWN, T-MVZTP613F46M,
T-MVZTP65OSH7B, T-MVZTP6F5SCN1 (the one view, which builds on these labels).

## Reproduction and confirmed cause

Before changing implementation, ran `node --test --test-name-pattern='codex daemon task is not Agent View|origin: headless' tests/ops-worktrees.test.mjs tests/ops-backlog.test.mjs` against the dispatched parent: five failures. WORKTREES, BACKLOG and shell navigation all directed Codex fixture rows to Claude; `_wt_origin` returned `bg` for a recorded headless provider. The source pin also failed.

Hypothesis before the fix: `bg` is a hosting mode, but three renderers treat it as provider identity; the picker similarly treats a shared storage path as identity. `agent_holds.mjs:618,648` already emits Codex in column 3, and `dispatch_headless.mjs:206` records each headless provider. These observations confirm the hypothesis; missing tool/provider evidence would refute a label-only fix. Centralize background destinations and use recorded headless providers, retaining a provider-unknown fallback when records are absent or malformed.

## Implementation and decisions

The shared `ops/agent_labels.mjs` supplies background destinations to clean_view, backlog_view and shell navigation. It reads headless `run.json` records without invoking providers, using the newest exact-worktree match and configured state root. The picker leaves unrecorded `.claude/worktrees` origins as neutral `bg`; unreadable records never imply Claude. No agent_holds schema extension was needed. The infrastructure layer and deck tab title stay intact.

Agent decision (2026-11-03, yolo): use one shared label helper and the newest exact-worktree headless record, with neutral unknown fallbacks. Why: provider identity already exists and path inference caused the bug. Alternatives: relabel every bg row as Claude (rejected: misroutes Codex); parse codex agents and build a new list (rejected: companion T-MVZTP6F5SCN1 owns that scope).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations (bugfix route; no config override).
Queries, project first:
- project: "what broke when provider names and deck result sources changed in agent_holds agents.zsh clean_view backlog_view"
- testing-and-verification: "Prefer regression fixtures through each renderer when provider identity is mislabeled"
- code-design-and-refactoring: "Prefer one shared provider label helper over hard-coded harness names in multiple renderers"
- reliability-and-operations: "Prefer recorded provider identity and unknown fallbacks over inferring background providers from directory names"
- PHD7D1A7C6D22CCC756A9B-S1-DECK_RESULT_SOURCES_PER_SURFACE: applied: provider-specific destinations in navigation and OPS-MENU documentation.
- PH434CC6E8227FF24B5DF8-S1-READ_ONLY_STATUS_VIEW: applied: local record reads only; origin fixture verifies unchanged run.json.
- TF-12-EXTRACT_HELPER_BY_PURPOSE: applied: shared backgroundLabel and headlessOrigin helpers.
- none found (design testing-and-verification and reliability-and-operations): no additional fitting directive from their queries.

## Validation and found work

AC1 and AC2 commands pass; `zsh -n ops/agents.zsh` passes. The pre-fix parent was `2d775f29a3a9e4a67caae4edf85addeadffe352a`. Final affected-test and CI results are recorded in the PR body; suite-green remains pending until final-head ci-ok succeeds.

Sibling search: the chain branch in `_wt_agent_go` shared the incorrect Agent View pointer and now uses `orbit status`. Remaining Agent View job labels consume Claude-only job records. FOR YOU excludes bg rows. The misleading deck title and agent-list work remain covered by T-MVZTP6F5SCN1; no new task minted.

Lesson: none; the invariant is captured by regression tests and stable behavior by documentation.
