---
id: BF-MWSO8T52KAJ7
title: The Morse console opened from Ops gets the discovered sessions file, not /backlog/live.json
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: [BF-MWSJTA6Z1CKD]
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Enter on the MORSE row, and the `m` key where there is no split, open the console with an ORBIT_MORSE_DISCOVERY that names a readable session-discovery file of the menu that was open, and never a path that begins at /backlog. After the menu's cache is stopped and emptied as the loop does before its case (`_ops_cache_stop`), the console opened by the row still reads the sessions that menu had found; and from the `m` key's own shell, which does not inherit `_OPS_CACHE`, the same holds. With no discovery to give, the variable is unset or empty, so the panel says nothing rather than 'Session discovery is unavailable'. The case 'the console opened from Ops gets a discovery file that exists' in tests/ops-morse.test.mjs drives the real zsh functions with a stub morse.mjs that prints the variable and whether the file can be read, without setting `_OPS_CACHE` by hand at the call, and fails on the code before the fix, where it is /backlog/live.json."
    check:
      command: "grep -q 'the console opened from Ops gets a discovery file that exists' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/ops_menu.zsh" }
    - { kind: path, ref: "ops/morse_panel.mjs" }
    - { kind: path, ref: "tests/ops-morse.test.mjs" }
    - { kind: path, ref: "tests/helpers/ops-menu-pty.mjs" }
  outputs:
    - { kind: interface, ref: "_ops_morse_open: the console's ORBIT_MORSE_DISCOVERY", ac: [AC1] }
  effects:
    writes: ["ops/ops_menu.zsh", "tests/ops-morse.test.mjs", "tests/ops-ui.test.mjs", "backlog/bf-mwso8t52kaj7.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2077d-702a-7312-9a94-9d3d934e0329, usage: { input: 76355, cache_read: 1503360, output: 6910 }, context_pct: 19.1 }
---

The Morse console opened from Ops is told to read its discovered sessions from /backlog/live.json, which does not
exist, so its `,` panel lists none of the sessions Ops has found. Found while minting BF-MWSJTA6Z1CKD.

## What is wrong

Verified on origin/main 520756af.

- The loop runs `_ops_cache_stop` (ops/ops_menu.zsh:1585) before its `case`, which removes the cache folder and empties
  `_OPS_CACHE`. The `__morse__` arm (:1608) then calls `_ops_morse_open` (:679), which builds
  `ORBIT_MORSE_DISCOVERY="$_OPS_CACHE/backlog/live.json"`: `/backlog/live.json`.
- The `m` binding (:1547) runs `_ops_morse_open` in a shell fzf starts, which sources agents.zsh afresh. `_OPS_CACHE` is a
  global of the menu's shell and is not exported, so that shell has none, and the path is the same wrong one although
  the cache is still there.
- `discoveredSessions` (ops/morse_panel.mjs) reads a missing file as 'Session discovery is unavailable', and one older
  than 120 seconds as stale.
- The case 'enter on the MORSE row opens the console from the main checkout' sets `_OPS_CACHE` by hand just before the
  call, so it does not see it.

## Root-cause hypothesis

`_ops_morse_open` was written for a moment when the menu's cache exists, and neither caller has it. Confirming evidence:
the named case on the parent commit, through the loop's own order.

## How

Follow templates/kinds/bugfix.md. The implementer picks where the file lives: kept for the console before the cache is
stopped (`attention_target` is read before that line for the same reason), passed to the `m` binding's shell as it
passes its other paths, or read from the project's own store. Whatever it is must not leave a cache folder behind, and
must not put a Node start on the menu's opening (docs/OPS-MENU.md, the process budget).

Depends on BF-MWSJTA6Z1CKD because it rewrites the same function and the same test file: it adds the pause after a
failed console to `_ops_morse_open` and the respond arm. Start from what it leaves. Nothing depends on this task.

## Edge cases

- The console left open longer than two minutes: the panel says discovery is stale, as it does today for an old file.
- The split console (`_ops_morse_split`) is started with no ORBIT_MORSE_DISCOVERY at all; leave it, and note it under
  Found work if the panel there should have it.

## Tests that prove it

The named case in tests/ops-morse.test.mjs, with the real functions, a temporary HOME and ORBIT_MAIN, and a fixture
live.json. Cover the row path (cache stopped first) and the key path (a fresh shell).

## Investigation

Regression before the runtime fix (parent 1f87c90c):
`node --test --test-name-pattern='the console opened from Ops gets a discovery file that exists' tests/ops-morse.test.mjs`
fails because the console reports `/backlog/live.json`. The test drives the real `ops` loop and `_ops_cache_stop`,
with only the cache producer and terminal UI replaced by fixtures.

Hypothesis: `_ops_morse_open` implicitly reads a menu-shell global whose lifetime does not include either caller.
The row runs after teardown (ops/ops_menu.zsh:1596); fzf's key shell never inherits the global (:1558).
The console's actual `/backlog/live.json` output confirms the row failure at :680. A readable file in the console
on the unchanged code would refute this hypothesis. Preserve a row snapshot before teardown, explicitly pass the
key's source path, and clear discovery when no readable source exists; preserve the source mtime for staleness.

The completed four-case regression was also rerun against the parent runtime: both row and fresh-shell key,
with and without discovery, fail with `/backlog/live.json`. All four pass with the fix, including source timestamp
preservation and removal of cache folders and the temporary row snapshot after return. No Node startup was added.
The pre-existing source contract in tests/ops-ui.test.mjs also needed its two caller assertions updated.

Agent decision (2026-11-23, yolo): pass discovery explicitly and snapshot only the accepted MORSE row before teardown. Why: the console retains its menu's sessions without retaining the cache or adding menu startup work. Alternatives: export _OPS_CACHE (rejected: teardown still removes the row's source); use a project-wide persistent discovery file (rejected: concurrent menus could replace each other's session snapshots).

## Found work

The split console has no discovery input; left unchanged as requested. This is outside this initiative's required fix,
so no new task was minted. The nearby attention target already reads its cache input before teardown; no other
caller of _ops_morse_open or consumer of ORBIT_MORSE_DISCOVERY was found.

Lesson: none. The violated lifetime invariant is captured by the regression.
