---
id: T-MW1GF0FHUC94
title: Open a yolo Beam (Mirror) tab in auto approval without changing the operator's saved default
type: EN
kind: feature
status: WONTFIX
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-mirror-dispatch-not-in-yolo-equivalent.md", session: 3aac0691-2626-43f5-8c5a-b1642ad34928 }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "With yolo on, a Beam dispatch's interactive view after its first turn, and a resume of the recorded conversation, both launch `mirror` with `--approval-mode auto`; the existing test `AC1: yolo passes --approval-mode auto to the exec turn only` is replaced by one asserting this, and the new test fails on the code before the change."
    check: { command: "grep -qF 'AC1: yolo gives the interactive view and its resume --approval-mode auto' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC2
    covers: behaviour-test
    text: "With yolo off, the same two launches pass `--approval-mode approve` explicitly, so a saved `auto` default never gives a non-yolo repository's tab auto approval."
    check: { command: "grep -qF 'AC2: without yolo the interactive view and its resume pass --approval-mode approve' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC3
    covers: behaviour-test
    text: "After an interactive launch, `approval_mode` in Mirror's config.json is what it was before: absent stays absent, and a saved `auto` or `approve` stays that value, in yolo and out of it. Every other key in the file survives, including a `trusted_directories` entry added while the launch ran. Tests use a fixture executable that writes the mode to config.json the way Mirror does (main.py:391-392)."
    check: { command: "grep -qF 'AC3: an interactive launch restores approval_mode as it was, keeping other keys' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC4
    covers: behaviour-test
    text: "Failure modes: two launches overlapping do not leave the first launch's mode as the saved default; a config.json that is missing or not a JSON object, or a Mirror that never writes the mode within the bound, leaves the launch running, changes nothing it cannot read, and says in the tab what happened and how to fix the default."
    check: { command: "grep -qF 'AC4: overlapping launches and an unreadable config leave the saved default alone' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC5
    covers: behaviour-test
    text: "Restoring the saved default does not change the mode of the running tab. Establish this against real Mirror 0.1.1: launch it with `--approval-mode auto` in a throwaway folder, restore config.json, and confirm the status bar stays auto and a tool call does not prompt. If the session cannot drive the TUI, establish it from Mirror's source with file:line citations, say it was not run, and ask the operator in the PR body to confirm on their next dispatch. Record the result and how it was obtained, with the version, in docs/PROVIDERS.md's Mirror table under the words `Approval mode restore`. If it does not hold, stop and route to the operator rather than choosing another shape."
    check: { command: "grep -q 'Approval mode restore' docs/PROVIDERS.md", expected_exit: 0 }
  - id: AC6
    covers: docs-updated
    text: "The dispatch brief no longer tells a yolo session that the operator answers approvals in the tab, and outside yolo it still does. docs/OPS-MENU.md (Beam (Mirror) dispatch, step 3), docs/PROVIDERS.md (the launch tables, including the site line numbers the operator-docs test pairs), the comments at plugin/lib/autonomy.mjs and ops/agents.zsh `_mirror_run`, and CHANGELOG.md [Unreleased] say the new behaviour; the changelog line says what the next `orbit update` changes and how to opt out."
    check: { command: "grep -q 'yolo Beam tab opens in auto approval' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC7
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: path, ref: ops/mirror_dispatch.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: doc, ref: docs/PROVIDERS.md }
  outputs:
    - { kind: path, ref: ops/mirror_dispatch.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: tests/mirror-dispatch.test.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC5] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC6] }
  effects:
    writes: [lib/mirror-adapter.mjs, ops/mirror_dispatch.mjs, ops/task_brief.mjs, ops/agents.zsh, plugin/lib/autonomy.mjs, tests/mirror-dispatch.test.mjs, docs/OPS-MENU.md, docs/PROVIDERS.md, changelog.d/t-mw1gf0fhuc94.md]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted; nothing has landed for it. The line references below are stale: `resumePlan` is now at
lib/mirror-adapter.mjs line 700, and its call sites are ops/mirror_dispatch.mjs lines 221 and 278. The interactive
argv carries no approval mode (lib/mirror-adapter.mjs, about line 723), and the resume path never asks for one.
With no flag Mirror's default is `approve`. The brief wording AC6 changes is in ops/task_brief.mjs (about lines
121-122), which the text below does not name.

Five checks used to pass with nothing done: AC1 to AC4 each ran the whole existing test file, and AC6 ran the docs
test. Each now greps for a named test (AC1 to AC4, named in the checks) or for a docs phrase (AC6) first, so all
fail today. Use the test file's stand-in `mirror` and its call log; for AC3, a stand-in that writes the mode into
the fixture's `$HOME/.mirror/config.json`.

AC5 needs a real Mirror tab, which a headless worker cannot drive; its own text gives the fallback (establish it
from Mirror's source and ask the operator to confirm in the pull request). Read from the installed Mirror 0.1.1:
only its start-up reads the saved mode, which supports AC5, and changing reasoning effort saves a mode per worktree
in Mirror's own database, a gap to mention in docs/PROVIDERS.md.

Auto approval means every tool call is approved with no sandbox, hence `consequence: high` although no write is on
a severity list. Points: 5. Files this task creates: changelog.d/t-mw1gf0fhuc94.md. T-MW30UA9DTRKH writes four of
the same files: no prerequisite either way; whichever lands later merges `origin/main` first.

In a yolo repository a Beam (Mirror) dispatch stops being yolo after its first turn. The unattended `exec` turn gets
`--approval-mode auto`, but the interactive tab that follows gets no mode, opens in `manual`, and prompts for every
command. The agent has read the yolo rules and says it may land, while Mirror's own approval gate keeps asking, and
an agent cannot grant itself approval. Found on the operator's first manual dispatch (t-mw1d751ytnau, PR #1068).

Operator decision (2026-11-04): a yolo Beam tab opens in auto approval and non-yolo tabs explicitly in approve; Orbit restores the operator's saved Mirror default right after launch, so a plain `mirror` never changes. Why: this matches Claude and Codex in yolo without side effects outside Orbit's tabs. Alternatives: let Mirror save the flag (rejected: plain `mirror` could inherit full access with no sandbox from the last tab); keep manual and document F2 (rejected: F2 saves globally, so plain launches and non-yolo tabs inherit auto); wait for an upstream non-persisting flag (rejected as the fix: the prompts stay until then, on a timeline Orbit does not control).

This reverses part of an agent decision in EN-MVOJ0ANQA7FO (`backlog/archive/en-mvoj0anqa7fo.md:99`), "yolo's `--approval-mode auto` goes only to the exec turn". Its fact stands; only the conclusion changes, because restoring removes the side effect it was avoiding.

## Verified facts (Mirror 0.1.1 installed source; Orbit at 25c8f8f8)

- `mirror/cli/main.py:386-392`: an explicit flag on any command other than `exec` or `acp` calls `save_approval_mode`; with no flag, the launch inherits the saved value, else `approve`.
- `mirror/config.py:31-41`: the save goes to `~/.mirror/config.json`; there is no environment override of that path.
- `mirror/config.py:241-258`: Mirror updates that file under `flock` on `config.lock` and replaces it atomically. Node has no built-in `flock`, and `trustDirectory` (`ops/mirror_dispatch.mjs`) already re-reads and writes atomically without it. Follow that, and keep the read-to-write window as small as possible.
- `mirror/cli/workspace_controller.py:424-430`: an explicit flag beats a stored per-workspace preference on the launch, so a tab where the operator pressed F2 earlier still opens in the mode Orbit passes.
- F2 and `/approvals` still save globally (`mirror/cli/cli.py:749-750`). That is the operator's own act: leave it alone, and treat a value already saved as theirs to keep.
- `lib/mirror-adapter.mjs:502` `resumePlan` builds the interactive argv, used at `ops/mirror_dispatch.mjs:215` (resume) and `:259` (after the first turn). `_mirror_run` already passes yolo's flags to `run` in both cases, and `permissionModeFrom` parses them.
- `~/.mirror/config.json` `approval_mode` is unset on the reporting machine.

## Sketch (the implementer may choose better)

Add the mode to `resumePlan`'s argv from `permissionModeFrom(flags)`. Around the spawn in `interactive`: read the current value, launch, wait a short bound for Mirror's save to land, then restore that value (or delete the key if it was absent) with a fresh read and an atomic write. Overlapping launches must not snapshot each other's mode, so serialize the snapshot-to-restore window across launches, for example with a lock under Orbit's state.

## Out of scope

- Headless and BATCH Mirror: they are `exec`, which never saves.
- Writing Mirror's private `~/.mirror/cli.db` to set a per-workspace preference.
- ACP as a launch surface.
- Asking Mirror upstream for a non-persisting flag. Worth raising separately; if one ships, this restore step can go.

Operator decision (2026-12-04): close WONTFIX; Beam/Mirror is unused in the active setup and runs no Orbit hooks, so auto-approval on a Mirror tab runs counter to the workspace-limits goal.
