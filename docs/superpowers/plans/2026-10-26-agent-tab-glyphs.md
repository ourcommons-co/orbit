# Agent tab glyphs implementation plan

[Documentation index](../../README.md)

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline.

**Goal:** Give explicitly persistent role tabs suffix state glyphs while preserving task outcomes.

**Architecture:** Extend the existing formatter and watcher with optional `role` context
(`claude`, `codex`, `ops`). Keep task defaults and cues. Shell helpers take explicit optional
role arguments; the later deck task supplies them. Capture terminal identity once and never
fall back from an unavailable supplied identity to current focus.

**Tech stack:** Node ES modules, zsh, Ghostty's existing `set_tab_title` action.

**Spec:** `design/ops-menu-v2/README.md`, reviewed decisions; `backlog/archive/en-mvofh50mv0le.md`.

## Task 1: Role title contract and terminal identity

**Files:** `ops/tab_status.mjs`, `ops/agents.zsh`, `tests/agent-tab-glyphs.test.mjs`,
`tests/ops-ui.test.mjs`, `docs/OPS-MENU.md`, review coverage fragment, task record.

**Interfaces:** `titleFor({role, badge, label, state, note})`; `watch({...options, role})`;
CLI `title --role ROLE [--state STATE]`, `watch ... [--role ROLE]`;
`_agent_retitle [tool] [tab-role] [state]`, `_tab_watch tool cwd exit-file [tab-role]`.
No role means task formatting. Role watchers require a supplied terminal ID.

- [x] Add public formatter cases for idle, working, waiting, exited, failed, interrupted,
  fixed Ops, and legacy task states; fake-session child process cases for both providers,
  changed focus, missing/stale IDs and vanished processes; preserve existing mint fixtures.
- [x] Run new tests before implementation. Expected: fail on missing role behavior.
- [x] Implement optional context, role-only presentation and shell forwarding. Keep speech
  and task landing behavior. Use synchronous launch identity capture before async retitles.
- [x] Document optional context, role/task semantics and subsequent deck integration.
- [x] Run criterion checks and `bin/orbit test affected`, then its listed tests;
  `zsh -n ops/agents.zsh`. Expected: exit 0. Full suite is final-head CI only.
- [ ] Mark local AC1–AC4, propose closure with AC5 unset, commit explicit paths, review,
  push/open PR and queue merge under YOLO; record final-head CI evidence in the PR body.

## Design map

Project query: why were Ghostty tab titles pinned to terminal IDs and task exit and mint
landing states kept distinct.
Applied PHDE391E17FBC34F7534C7-S1-NO_DONE_FROM_PROCESS_EVENTS: neutral exits, task landing retained.
Domain queries: prefer explicit role context at the existing formatter/watcher boundary;
prefer optional context with legacy defaults; prefer public APIs and isolated session fixtures.
No fitting results in architecture-and-boundaries or interfaces-and-apis.
Applied SEAG-13B-REALISM_OVER_ISOLATION: real formatter and watcher, external process doubles only.

## Review focus

Check missing handoff IDs never select another tab; task calls cannot implicitly opt into
role formatting from AGENT_ROLE; failures never become normal exit arrows; no extra polling.
