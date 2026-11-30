---
id: T-MVZRQ5EPDPF5
title: Warn in machine hygiene when a worktree folder inside a main checkout is not ignored by its .watchmanconfig
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [T-MVZRQ59XKBV2]
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-cpu-save-efforts-confirm-landed-in-orbit.md", session: 2ede5369-6510-46ad-9b08-0dd1226cb3cf }
type: T
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "hygieneStep (lib/hygiene.mjs), with watchman on PATH (the ORBIT_WATCHMAN stand-in), prints one note line per main checkout whose <main>/.claude/worktrees, or a paths.worktrees inside the main checkout, holds at least one git worktree (an entry with a .git file; the hygiene step's own folder and .metadata_never_index marker do not count) that the checkout's root .watchmanconfig ignore_dirs does not cover, itself or through an ancestor such as .claude. The line names the folder, the ignore_dirs fix, and recommends running the project's test clients with watchman off, since a watchman client run from a nested worktree can see no files once the ignore exists, and says to re-add the watch after editing (watchman watch-del <main>), because watchman reads .watchmanconfig only when a watch starts. Tests cover a missing .watchmanconfig, one that lists other folders, and a folder holding only the marker file (no line)."
    check:
      command: "grep -qF 'hygiene: an unignored worktree folder inside the main checkout gets one watchman note' tests/machine-hygiene.test.mjs && node --test tests/machine-hygiene.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "No watchman line is printed when the folder or an ancestor of it is in ignore_dirs, when it is empty, missing or holds only non-worktree entries, when paths.worktrees lies outside the main checkout (the default <main>-wt), or when watchman is not installed; an unreadable or malformed .watchmanconfig gives a line saying so, never a thrown error, and the step's exit code is unchanged in every case."
    check:
      command: "grep -qF 'hygiene: no watchman note when ignored, empty, outside the checkout or watchman absent' tests/machine-hygiene.test.mjs && node --test tests/machine-hygiene.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The step writes no .watchmanconfig and never runs a watchman command that changes state (watch, watch-project, watch-del): a test asserts the file is still absent after a run, with and without --check, and that the stand-in received no such call."
    check:
      command: "grep -qF 'hygiene: the watchman check writes no .watchmanconfig and runs no watchman command' tests/machine-hygiene.test.mjs && node --test tests/machine-hygiene.test.mjs tests/adopt.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's machine hygiene section ('orbit update runs the machine hygiene step') describes the watchman line and its fix, and changelog.d/t-mvzrq5epdpf5.md says the next orbit update may print it and how to clear it (add the folders to ignore_dirs) or skip it (--no-hygiene)."
    check:
      command: "awk '/runs the machine hygiene step/,/WORKTREES says why the step exists/' docs/OPS-MENU.md | grep -q watchman && grep -qi watchman changelog.d/t-mvzrq5epdpf5.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/hygiene.mjs }
    - { kind: path, ref: lib/adopt.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: lib/hygiene.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/machine-hygiene.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [lib/hygiene.mjs, tests/machine-hygiene.test.mjs, docs/OPS-MENU.md, changelog.d/t-mvzrq5epdpf5.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22d49-c15f-7d03-9ade-178b29478201, usage: { input: 61475, cache_read: 603392, output: 1972 }, context_pct: 14.4 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted. `hygieneStep` (lib/hygiene.mjs, about lines 68-130) prints only its Time Machine, Spotlight and git
lines, and no code in lib/, ops/ or plugin/ mentions watchman. The prerequisite T-MVZRQ59XKBV2 is DONE, and
docs/OPS-MENU.md already describes the `ignore_dirs` fix this line points to. The ops/agents.zsh line numbers
below are stale; the functions are unchanged.

AC1, AC2 and AC3 used to pass with nothing done: each ran the existing test file. Each now greps for one named
test first (the names are in the checks), so all three fail today. AC4's changelog half is now the fragment,
changelog.d/t-mvzrq5epdpf5.md, which this task creates; CI refuses a direct edit to CHANGELOG.md.

Agent decision (2026-11-27, yolo): the step finds watchman by looking the command up on PATH, through the `ORBIT_WATCHMAN` stand-in in tests, and never runs it. Why: AC3 forbids any watchman command that changes state, and running none at all is the simplest way to guarantee that; presence on PATH is enough to decide whether the note applies. Alternatives: run `watchman version` (rejected: it starts the watchman service on some machines); read watchman's state directory (rejected: its layout is not a contract).

This machine has watchman installed, so every test sets `ORBIT_WATCHMAN` and none depends on the real one.
Points: 3, for about ten cases. Only docs/OPS-MENU.md is shared with other open tasks.

Ops task dispatch cuts worktrees inside the main checkout, under `<main>/.claude/worktrees/<branch>`
(ops/agents.zsh:1712-1719, 1895, 1956), because Claude Code asks for approval to enter a worktree anywhere else.
Watchman reuses any watched root that encloses a path. So once any watchman client (Jest, for one) runs from a
project's main checkout, that root covers every dispatched worktree and its node_modules. On an adopting project on
2026-10-04 that was 2.5 GB of watchman memory, about 3.3M files and repeated recrawls on a 16 GB laptop (the adopting project,
T-GVG9PYHG8HKV, its GOTCHAS #45). That project fixed it in its own repo with a root `.watchmanconfig`; Orbit has no
watchman handling, so every other adopter that runs a watchman client from its main checkout is exposed. The
enclosing-root reuse was reproduced in that project's configuration (Jest 29.7, watchman 2026.06.15); watchman's own
root resolution (https://github.com/facebook/watchman/blob/main/website/docs/cmd/watch-project.md) depends on root
markers and which roots are already watched, so the line says "can", not "will". `~/orbit-dev/.claude/worktrees` held 9 worktrees on 2026-11-03.

`lib/hygiene.mjs` already lists exactly these folders for Time Machine and Spotlight (`projectFolders`:
`paths.worktrees` and `<main>/.claude/worktrees`) and runs from `orbit adopt`, `adopt --all`, `update` and
install.sh's projects step. Add the watchman check there. It is an advisory configuration check, not a resource guard: no line means the config covers the folder, not that the running daemon has reloaded it. It warns only, so the project decides its own
`.watchmanconfig` and its watchman clients' settings.

Operator decision (2026-11-03): mint the docs fix for docs/OPS-MENU.md's clean-up paragraph and a guard for the watchman gap; considered options were the docs fix alone, docs plus a guard, or nothing to mint.

Operator decision (2026-11-03): the guard warns in the machine hygiene step and writes no tracked file into the project, when watchman is installed and a worktree folder inside a main checkout (`<main>/.claude/worktrees`, or `paths.worktrees` when it lies inside) holds worktrees that the root `.watchmanconfig` does not ignore; rejected: Orbit writing the project's `.watchmanconfig` (a tracked project file, and a watchman client such as Jest run from a nested worktree then finds no files until the project turns watchman off for it), and docs only.

Agent decision (2026-11-03, yolo): the guard only reads `.watchmanconfig` and checks whether watchman is on PATH (an `ORBIT_WATCHMAN` stand-in for tests, like `ORBIT_TMUTIL`); it never starts, deletes or lists watches, and its line is a `note`, so the exit code is unchanged. Alternatives: run `watchman watch-list` to warn only for watched roots (rejected: a run leaves state and a root watched later would go unwarned); a `FAIL` line (rejected: a missing ignore is advice, not a failed hygiene action, and must not change the exit code).

Agent decision (2026-11-03, yolo): the watchman line recommends running the project's test clients with watchman off (the hermetic choice, as CI already does) and adding the folders to ignore_dirs, following SEAG-23-HERMETIC_TESTS_DETERMINISM_ISOLATION. Alternatives: name watchman-off only as a caveat of the ignore (rejected: it leaves a non-hermetic test runner as the default advice); recommend the ignore alone (rejected: a watchman client run from a nested worktree then finds no files).

Agent decision (2026-11-03, yolo): after Socrates, the guard counts only real git worktrees (entries with a `.git` file), never bare entries, because the hygiene step itself makes the folder and writes its `.metadata_never_index` marker; it treats an ancestor in ignore_dirs (such as `.claude`) as covering the folder; its line tells the operator to re-add the watch after editing (`watchman watch-del <main>`, as watchman reads `.watchmanconfig` only when a watch starts); and neither the line nor the docs present silence as verified protection. Alternatives: keep "at least one entry" (rejected: always true once hygiene has run, so it would warn on every project); run `watchman watch-del` for the operator (rejected: it changes daemon state that running sessions depend on, and the operator decision is warn only).

Agent decision (2026-11-03, yolo): the guard task depends on the docs task, so the rewritten clean-up paragraph exists for the hygiene line and docs to point to. Alternatives: no dependency (rejected: both edit docs/OPS-MENU.md and the guard's docs point at the rewritten paragraph); fold both into one task (rejected: different kinds, docs and feature, with separate checks).

## Design map
Consulted 2026-11-03 in the seedling (queries and results in the idea note). Watchman and Jest: none found in either
map. process-and-delivery: SEAG-16A-ACTIONABLE_RELEVANT_WARNINGS (make every warning actionable, naming concrete
next steps, and show it when it is relevant, or warnings pile up into alert fatigue) is the rule for AC1-AC2: the line
names the folder, the `ignore_dirs` fix and the watchman-off caveat, and it appears only when watchman is installed
and the folder holds worktrees. Record a project-map-ready decision in the PR body (watchman reuses an enclosing
watched root; Orbit warns, never writes `.watchmanconfig`), since no entry records it yet.
Design source, by concept: SEAG-23-HERMETIC_TESTS_DETERMINISM_ISOLATION and SEAG-11-HERMETIC_OBVIOUS_TESTS (a test
runner tied to a shared watchman daemon is non-hermetic: recommend watchman off for test clients);
PP-02A-ORTHOGONALITY_ISOLATE_TOOLKITS by analogy (a toolkit does not impose files on its adopters: warn, never write).
POSD-03-REACTIVE_DESIGN_FIXES was weighed: the root cause, dispatch worktrees nested in the main checkout, is
deliberate (ops/agents.zsh:1709-1714, Claude Code's approval prompt and workspace trust), so this warning is the fix
at the right size; do not move the dispatch layout in this task.

Tests that prove it: extend tests/machine-hygiene.test.mjs with hand-built main checkouts in a temporary HOME (a
`.claude/worktrees/<x>` git worktree, and a marker-only folder; `.watchmanconfig` absent, listing it, listing an ancestor (`.claude`), listing others, malformed; `paths.worktrees`
inside and outside the checkout) and an ORBIT_WATCHMAN stand-in script that records its calls (present and absent).
Assert the printed lines and exit code, and that no `.watchmanconfig` is created. tests/adopt.test.mjs runs the step
through `orbit adopt --check`. Strip inherited ORBIT_* variables; never the operator's real HOME.

Agent decision (2026-11-30, yolo): combine all uncovered occupied folders in one advisory per checkout and report invalid ignore_dirs types as malformed config. Why: AC1 requires one line per checkout and invalid config must not suppress the warning. Alternatives: one note per folder (rejected: duplicates advice and violates AC1); accept invalid ignore_dirs as coverage (rejected: hides the configuration failure).

Local closure is conditional on final-head ci-ok; AC5 remains pending until CI evidence is recorded in the pull request.
