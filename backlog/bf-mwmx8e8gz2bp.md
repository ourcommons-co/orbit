---
id: BF-MWMX8E8GZ2BP
title: "A shell's Orbit variables stay stale after orbit update"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`_orbit_stale` (ops/agents.zsh) also reports stale when the installed Orbit changed since the ORBIT_* variables were loaded: `_orbit_load` records the checkout's HEAD (or its version) beside ORBIT_CONFIG_STAMP, and `_orbit_here` reloads when it differs, so the next `ops` loop after `orbit update` exports what the new code exports (ORBIT_MORSE_ENABLED, for one) with no restart. Reading the stamp spawns no node and costs at most one git call per loop. A test 'a shell reloads its Orbit variables after orbit update' in tests/ops-ui.test.mjs loads a fixture project, moves the fixture Orbit checkout's HEAD, and shows `_orbit_here` reloads and the new export appears; with HEAD unchanged it does not reload. docs/OPS-MENU.md says the Ops pane picks up an update on its next loop, and that the Morse split, which opens when `ops` starts, needs `ops` restarted (esc, then `ops`) to appear after an update."
    check:
      command: "grep -q 'a shell reloads its Orbit variables after orbit update' tests/ops-ui.test.mjs && grep -q 'picks up an update' docs/OPS-MENU.md && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f1f0-5cc2-73e3-aaf5-b9f885a2168a, usage: { input: 94468, cache_read: 5161472, output: 11636 }, context_pct: 38.9 }
---

Seen on 2026-11-19 after `orbit update` to 2026.11.18-3, run from the Ops menu: the menu kept running in the same Ops pane, and the MORSE row vanished although `~/orbit-dev/.orbit/config.json` has `morse.enabled: true` and `orbit config get morse.enabled` says true. The pane's shell had loaded its ORBIT_* variables before the update. `_orbit_here` reloads only when the shell moves to another project or the project's config file changes (`_orbit_stale` compares ORBIT_CONFIG_STAMP, the config's mtime), so the variables the new code exports (ORBIT_MORSE_ENABLED, read by `_ops_menu_unavailable` and `_ops_morse_split` in ops/ops_menu.zsh) never arrived, and the menu filed MORSE as unavailable. The workaround is `unset ORBIT_MAIN; _orbit_here; ops` in the Ops pane's shell. A full `exec zsh` is worse: it drops the pane's Agent Deck role, which the split needs.

## Agent decisions

Agent decision (2026-11-19, yolo): mint this as a bugfix rather than ask the operator whether to. Why: the operator hit it, the cause is confirmed (_orbit_stale compares only the config's mtime), and yolo mints found work without asking. Alternatives: only tell the operator the workaround (rejected: every update would hide new exports again); fix it now outside a task (rejected: no task or tests, and the programme is finished).

## Reproduction and hypothesis

On parent `309545011020b8cdc12183c7c2004ca8bc997f4b`, `node --test --test-name-pattern='a shell reloads its Orbit variables after orbit update' tests/ops-ui.test.mjs` failed with `after=` where `after=1` was expected. The fixture switched the installed checkout to an exporter that includes Morse while the adopted project's config stayed untouched.

Hypothesis before the fix: `ops/agents.zsh:79` tests only the config mtime, so the same-project branch at line 87 skips the exporter after a checkout update. A single new export load when HEAD moves, followed by no loads while it stays put, would confirm this. If loading the new exporter still leaves Morse unset, investigate config resolution instead.

## Cause and verification

The checkout change alone left both the project path and config mtime unchanged, so the shell skipped the new exporter. The focused test now observes exactly two exporter calls, one at initial load and one after checkout, with Morse enabled after the second. The companion test confirms that a shell inherited without a checkout stamp reports an exporter failure and retries on its next check.

Agent decision (2026-11-19, yolo): identify the installed exporter by its Git HEAD and stamp it after a successful load. Why: this covers release tags, rollbacks and branch-following installs with one local revision lookup per menu loop. Alternatives: use the release tag (rejected: a branch-following checkout can advance without a tag); reload config on every loop (rejected: this starts Node even when both inputs are unchanged).
