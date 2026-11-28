---
id: T-MVZRQ59XKBV2
title: Rewrite the OPS-MENU clean-up paragraph to describe Orbit's own memory protections, not an adopting project's incident
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-cpu-save-efforts-confirm-landed-in-orbit.md", session: 2ede5369-6510-46ad-9b08-0dd1226cb3cf }
type: T
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/OPS-MENU.md's 'Nothing runs the clean-up for you' paragraph no longer tells another project's 2026-10-04 incident (13 merged worktrees, its activity-log times) as Orbit's, and no longer says a root .watchmanconfig stops watchman crawling nested worktrees, which Orbit does not ship."
    check:
      command: '! grep -q "13 worktrees on merged" docs/OPS-MENU.md && ! grep -q "watchmanconfig. stops watchman" docs/OPS-MENU.md'
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The paragraph says why sessions start no TypeScript server: install.sh's claude-settings step merges claude/settings.json, which installs typescript-lsp@claude-plugins-official: false as the user-scope default (a pending or failed claude-settings step leaves it unset, and an operator may turn it back on); the claim is paired with the setting it describes."
    check:
      command: 'grep -q "typescript-lsp" docs/OPS-MENU.md && grep -q "typescript-lsp@claude-plugins-official.: false" claude/settings.json && grep -q "typescript-lsp off" install.sh'
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "The paragraph says that dispatched task worktrees live inside the main checkout under <main>/.claude/worktrees, that Orbit ships no watchman ignore for them, and what a project running a watchman client from its main checkout does: list .claude/worktrees (and an inner paths.worktrees) in its root .watchmanconfig ignore_dirs, turn watchman off for any client run from a nested worktree, since that run can otherwise see no files, and re-add the watch after editing (watchman reads .watchmanconfig only when a watch starts). It says this applies only to projects running a watchman client from the main checkout."
    check:
      command: "awk '/Nothing runs the clean-up for you/,/One judge/' docs/OPS-MENU.md | grep -q ignore_dirs && grep -q '/.claude/worktrees/' ops/agents.zsh"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "No garbled '(a stale launch checkout)' parenthesis is left in docs/OPS-MENU.md (today at the clean-up paragraph and the 'Claude dispatch starts inside its worktree' bullet); each says its real reason or is dropped. The phrase at the PULL row ('..., a stale launch checkout)') reads as intended and may stay."
    check:
      command: '! grep -qF "(a stale launch checkout)" docs/OPS-MENU.md'
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: "docs/BATCH.md's language-server paragraph says install.sh turns typescript-lsp@claude-plugins-official off at user scope, so the per-session multi-gigabyte symptom appears only where an operator re-enables the plugin, and keeps saying no memory ceiling is set because Claude Code documents none."
    check:
      command: 'awk "/documents no memory/,/several gigabytes/" docs/BATCH.md | grep -q typescript-lsp && grep -q "typescript-lsp@claude-plugins-official.: false" claude/settings.json'
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1c3ff-66b6-7392-84e1-7c597fb8ed3c, usage: { input: 45089, cache_read: 248448, output: 3952 }, context_pct: 12.5 }
---

docs/OPS-MENU.md:1884-1896 ("Nothing runs the clean-up for you") came over from an adopting project's
docs/runbooks/OPS-MENU.md (its T-GVG9PYHG8HKV, 2026-10-04) in Orbit's stage 2 (607c1cd4) and was only partly
made general. It still tells that project's incident as Orbit's, says "the root `.watchmanconfig` stops watchman
crawling nested worktrees" (Orbit ships no .watchmanconfig, and `lib/hygiene.mjs` has no watchman handling), and
gives "(a stale launch checkout)" as the reason no TypeScript server starts, where the adopting project cited its Gotcha #45.
tests/scan.test.mjs did not catch it because the text names no project, person or home folder.

What is true in Orbit, verified at 6247b21f:
- typescript-lsp is off at user scope: claude/settings.json:14, merged by install.sh's claude-settings step
  (install.sh:28-29), overriding a user `true` (tests/install.test.mjs:232-247).
- `wt` puts worktrees beside the checkout (`paths.worktrees`, default `<main checkout>-wt`, docs/CONFIG.md:45), but
  Ops task dispatch cuts them inside it under `<main>/.claude/worktrees/<branch>` (ops/agents.zsh:1712-1719, 1895,
  1956), so a watchman client run from the main checkout makes a root that encloses every dispatched worktree.
- A batch run's supervisor runs `orbit wt clean` once at the run's end (chain/briefs/SUPERVISOR.md section 3); keep
  that sentence.

Rewrite the paragraph around those facts, keeping it short. Leave the project-specific Jest detail out beyond the
general rule (turn watchman off for a client run from a nested worktree). Also fix the same garbled parenthesis in
the "Claude dispatch starts inside its worktree" bullet (about docs/OPS-MENU.md:2421; the adopting project cited its
Gotcha #43 there: Claude Code asks for approval to enter a worktree outside `.claude/worktrees/`).

Operator decision (2026-11-03): mint the docs fix for docs/OPS-MENU.md's clean-up paragraph and a guard for the watchman gap; considered options were the docs fix alone, docs plus a guard, or nothing to mint.

Agent decision (2026-11-03, yolo): the docs task also fixes the second garbled "(a stale launch checkout)" at docs/OPS-MENU.md:2421, left by the same genericising pass (the adopting project's text there cited its Gotcha #43); the phrase at :303 reads as intended and stays. Alternatives: fix only the clean-up paragraph (rejected: leaves the same garble one section away); rewrite every mention including :303 (rejected: that one is not garbled).

Agent decision (2026-11-03, yolo): the docs task also makes docs/BATCH.md's language-server paragraph (about :907-909) say that install.sh turns typescript-lsp off at user scope, so the multi-gigabyte symptom appears only where an operator re-enables the plugin; it keeps the no-ceiling statement, as the project map's decisions PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED require. Alternatives: leave BATCH.md alone (rejected: it reads as if every agent session runs a TypeScript server); invent a memory cap for re-enabled plugins (rejected: the map's decision forbids an undocumented ceiling).

## Design map
Consulted 2026-11-03 in the seedling (queries and results in the idea note): project-map decisions
PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED
(no undocumented language-server ceiling; record the absence and the symptom in docs/BATCH.md) bound AC6. Watchman
and Jest: none found.

Tests that prove it: the greps above pair each claim with the code or setting it describes; tests/operator-docs.test.mjs
and tests/scan.test.mjs run in the suite. No code changes.
