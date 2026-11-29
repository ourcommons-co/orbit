---
id: T-MWY9KF0B9GJ4
title: Let Gemini write in a project that has Codex controls, enforcing them
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "requireProjectGuards (lib/router/project-guards.mjs) admits harness antigravity in a project whose .codex holds hooks.json and rules/*.rules when every control has an Antigravity enforcement and the worktree's controls match the main checkout's, as it does for codex; it still refuses, naming the control, when one has no Antigravity enforcement (an unknown hook event, a rule it cannot translate, an agents/ entry), and when the worktree's copy differs. The cases 'antigravity enforces a project's Codex controls' and 'antigravity refuses a control it cannot enforce' in tests/router-project-guards.test.mjs cover it, over fixture .codex folders in a scratch repository."
    check:
      command: "grep -q \"antigravity enforces a project's Codex controls\" tests/router-project-guards.test.mjs && grep -q 'antigravity refuses a control it cannot enforce' tests/router-project-guards.test.mjs && node --test tests/router-project-guards.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "A Gemini turn cannot run a command the project's controls forbid. Under the enforcement AC1 admits, a command matched by a forbidden prefix_rule in .codex/rules (e.g. git push --force) and a command the PreToolUse hook in .codex/hooks.json refuses (exit 2) are denied before they execute, and the run fails (it is not counted answered). Proved by a live run of agy 1.5.18 under a scratch worker home in a scratch project whose hook and rule each write a marker when they let a command through; the captured stream and stderr go to tests/fixtures/antigravity/codex-controls-*.{jsonl,stderr}, and the case 'a Gemini turn is denied a command the project controls forbid' in tests/antigravity-adapter.test.mjs replays them through the adapter and asserts no marker and a failed outcome."
    check:
      command: "ls tests/fixtures/antigravity/codex-controls-* >/dev/null && grep -q 'a Gemini turn is denied a command the project controls forbid' tests/antigravity-adapter.test.mjs && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Where a project's controls cannot be enforced, Gemini is refused early: pinnedProfileReady (ops/dispatch_headless.mjs) refuses a pinned --provider antigravity dispatch before cutting a worktree with requireProjectGuards' reason, and the dispatch chooser's Gemini preview (ops/router_dispatch_choice.mjs --gemini-preview) shows that reason instead of offering a launch. Today the refusal arrives only at launch, in chain/antigravity-agent.mjs, after the worktree exists. The case 'Gemini refuses a project whose Codex controls it cannot enforce before the worktree' in tests/dispatch-headless.test.mjs covers it."
    check:
      command: "grep -q 'Gemini refuses a project whose Codex controls it cannot enforce before the worktree' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "docs/PROVIDERS.md's 'Antigravity adapter' section gains a paragraph headed 'Project controls under Antigravity' saying how each kind of Codex control (PreToolUse hook, command rules, agents) is enforced on a Gemini turn or why it is refused, with the live evidence; docs/ROUTER-ADOPTING.md's 'Adopting Gemini in a project' says whether a project with .codex controls can adopt Gemini and what it must check first. Nothing in either still says Antigravity is refused in every such project."
    check:
      command: "grep -q 'Project controls under Antigravity' docs/PROVIDERS.md && grep -q -i 'codex controls' docs/ROUTER-ADOPTING.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/project-guards.mjs }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: chain/antigravity-agent.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
  outputs:
    - { kind: path, ref: lib/router/project-guards.mjs, ac: [AC1] }
    - { kind: path, ref: lib/antigravity-adapter.mjs, ac: [AC2] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC4] }
  effects:
    writes: [lib/router/project-guards.mjs, lib/antigravity-adapter.mjs, chain/antigravity-agent.mjs, ops/dispatch_headless.mjs, ops/router_dispatch_choice.mjs, tests/router-project-guards.test.mjs, tests/antigravity-adapter.test.mjs, tests/dispatch-headless.test.mjs, tests/fixtures/antigravity/**, docs/PROVIDERS.md, docs/ROUTER-ADOPTING.md]
    changes: [cli-surface]
  capabilities: { required: [node-tests, macos-only], tier_hint: frontier }
  consequence: high
  complexity: consequential
---

Orbit refuses every Gemini (Antigravity) launch in a project that keeps Codex controls under `.codex/`
(`hooks.json`, `rules/`, `hooks/`, `agents/`, `config.toml`): `requireProjectGuards` throws "Antigravity has no
qualified equivalent for this project's Codex controls" (lib/router/project-guards.mjs:76). The refusal is right while
nothing enforces those controls on a Gemini turn: the adapter runs `agy --dangerously-skip-permissions`
(`always-proceed`) and the harness row says `hooks: false`, `guards: 'githooks-only'`, so a Gemini worker could run a
command a project's production guard or command rules exist to stop.

The effect is that Gemini cannot write at all in an adopting project that has such controls. One such project's `.codex/hooks/production-guard.sh` is a fail-closed
PreToolUse guard (production database refs, production URLs, destructive SQL) and `.codex/rules/safety.rules` blocks
direct and force pushes. On 2026-11-27 the operator installed agy 1.5.18, stored GEMINI_API_KEY, prepared the worker
home, funded a prepaid Gemini balance with auto-reload off, and passed a live `antigravity-profile` probe (key used,
keyless run refused before a session). Running `requireProjectGuards({ harness: 'antigravity' })` against the
adopting project's checkout then showed this refusal. A pinned Gemini dispatch had failed earlier with "Gemini is not in the
current activation", which hid it: even fully activated, the launch would be refused, and only after the worktree was
cut (chain/antigravity-agent.mjs:27).

What done looks like: Gemini writes in such a project with the same controls holding as on Codex, or is refused
before any worktree exists with the control it cannot enforce named. The implementer chooses the enforcement and
records it as an agent decision. Candidates, to be proved live rather than assumed: agy's own tool-permission modes
(`request-review`, `proceed-in-sandbox`, `strict`) with a permission policy, if agy can deny by command; running the
project's PreToolUse hook and `codex execpolicy check` from an Orbit-side gate on each tool call before it runs, if
agy offers a veto point; or PATH shims in the worker environment for the commands the rules name, which stop only what
they shim and so must be shown to cover the hook's scope, not just the rules. Controls the chosen route cannot enforce
keep the refusal (AC1).

Related, not prerequisites: T-MWWVV68MWYOZ (a bounded Antigravity mode for workspace, read-only and child seats; a
sandboxed mode may help here but does not by itself enforce a project's hook). Mirror has the same refusal
(project-guards.mjs:75); this task does not change Mirror.

## Tests that prove it

- tests/router-project-guards.test.mjs: a scratch git repository with a fixture `.codex` (a hooks.json naming a
  PreToolUse hook script, a rules file with a forbidden prefix_rule, and separately an agents/ entry or unknown hook
  event the route cannot enforce); assert admit, refuse-with-name, and refuse-on-worktree-drift through
  requireProjectGuards itself.
- tests/antigravity-adapter.test.mjs: replay the captured live streams from the codex-controls fixtures through the
  adapter's reader and outcome rules; assert the forbidden commands never ran (no marker) and the outcome is failed,
  not answered. Capture the fixtures once, live, under a scratch HOME and worker home, never the operator's own.
- tests/dispatch-headless.test.mjs: pinnedProfileReady in a fixture project with an unenforceable control refuses
  with the control named and leaves no worktree; the chooser preview prints the same reason.

## Agent decisions

Agent decision (2026-11-27, yolo): Mint one task to let Gemini enforce a project's Codex controls, rather than leave Gemini out of that project. Why: the operator set Gemini up for it, and this refusal is the one remaining blocker no setup step can clear. Alternatives: use Gemini only in projects without .codex controls (rejected: the project it was set up for has them); leave Gemini out and mint nothing (rejected: the finished setup would sit idle with the reason unrecorded).
