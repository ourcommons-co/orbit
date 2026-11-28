---
id: EN-MV934L92FOGL
title: Program status view refreshes only when the program or its runs changed, not every three seconds
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, program: 2026-10-15-1, run: 2026-10-15-1-survive-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`_wt_program_status` and `_wt_batch_status` (ops/agents.zsh) no longer bind `every(3):reload-sync(...)+refresh-preview`. The tick runs a change probe, `node program_watch.mjs --changed --programs <dir> --runs <dir> --stamp <file>` (chain_watch.mjs for the run browser): a fingerprint of the programs' `program.json` and `log.jsonl` and the member runs' `log.jsonl` by mtime and size, compared with the stamp file and written back, that prints the fzf action `reload-sync(<draw> --rows)+refresh-preview` only when the fingerprint changed and nothing otherwise, bound through fzf's `transform` on the tick; `ctrl-r` still reloads and refreshes unconditionally. The probe takes under 50 ms on the fixture (measured in the test) and writes only its stamp file. Named tests: 'program status change probe prints a reload only when the program or a run log changed' in tests/ops-program-watch.test.mjs (the same fixture twice: nothing; an event appended to the program log, then to a member run log: the action each time; the fixture tree's digest unchanged but for the stamp) and, in tests/ops-tooling.test.mjs, the view argv pin at 'program status opens the browser even before the first program' (:942, `every(3):reload-sync`) replaced by the transform binding; each fails on the parent commit."
    check:
      command: node --test tests/ops-program-watch.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "The dashboard's summary block says when it was last rebuilt and why: an `Updated HH:MM:SS` line (local time) with the last event's name and age (`· last event unit-end 2m ago`), so a view that has not changed for a while is read as current, not stale. Named test 'program status names its last update' in tests/ops-program-watch.test.mjs over the program fixture with an injected clock."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status paragraph (PROGRAMS: plan and track work) and the Run history paragraph say the views reload when the program or its runs changed (the probe on the tick) and on ctrl-r, not on a timer, and that fzf's loading label appears only during a real reload; the 'Behaviour the tests pin' list names the new tests."
    check:
      command: grep -q -- '--changed' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
---

Found by program 2026-10-15-1's planning session on 2026-10-15 from the operator's screenshot of Ops → PROGRAMS →
Program status, under program mint slot 3. The operator: the view "pulls me back up to the top of the window on
refresh (which seems to happen every few seconds... probably also quite wasteful)", and a `loading ..` label over
the title "always been there".

The code as it is. `_wt_program_status` (ops/agents.zsh:623-630) opens the view with
`--bind="every(3):reload-sync($draw --rows)+refresh-preview,ctrl-r:..."`, and `_wt_batch_status` (:645-647) the
same for Run history. Every three seconds fzf re-runs `node program_watch.mjs --rows` and, through
`refresh-preview`, `node program_watch.mjs --detail <id>`, which runs the whole program status query
(`queryProgram`: every log, every member run, liveness). Measured on 2026-10-15 against program 2026-10-15-1 (one
live run, 12 program events): `--rows` 0.24 s, `--detail` 1.47 s, about 1.7 s of CPU per three-second tick, half a
core for as long as the view is open, whether or not anything changed. Two visible effects follow: fzf draws its
own `loading ..` indicator over the preview's top-right corner while the preview command runs, so with a 1.5 s
render every 3 s the label covers the title about half the time (the screenshot: `pipelines its l[loading ..]t,
acceptance`, ten characters of the title under it); and a refreshed preview is drawn from its top, which is
BF-MV5WC82KXAMK's scroll reset (that task keeps the offset across the reloads that remain; this one removes the
reloads that mean nothing). The Ops menu already has the pattern: its chain pane reloads once per new rows
generation, not per tick (tests/ops-backlog.test.mjs 'reloading once per new rows generation';
`_ops_chain_put`, docs/OPS-MENU.md "Live refresh").

Expected: the tick costs a stat of a handful of files and reloads only on a change; the operator's scroll and
the title stay put while nothing happens; ctrl-r is the manual refresh; the view says when it was last rebuilt.

Surfaces: ops/agents.zsh, ops/program_watch.mjs, ops/chain_watch.mjs, docs/OPS-MENU.md,
tests/ops-program-watch.test.mjs, tests/ops-tooling.test.mjs, tests/ops-chain-watch.test.mjs. Not admitted into
program 2026-10-15-1 (operator-fixed scope); it lands beside it through the same pull-request flow or in the next
program.

## Tests that prove it

- The probe as a pure function over a fixture directory (fingerprint in, action or nothing out), then through the
  CLI with a stamp file in a temporary directory, timed in the test under 50 ms; the fixture tree digested before
  and after, as the ops view tests do.
- The zsh wiring at source level in tests/ops-tooling.test.mjs (the view's argv), and the real zsh view behind
  `{ skip: NO_ZSH }`.
- The `Updated` line as a pure render over the fixture with an injected `at`.

## Decisions

Agent decision (2026-10-15, yolo): a change probe on the tick, not a longer timer. Why: a longer timer still resets the scroll and still shows the loading label at each tick, and it makes the view stale between ticks; a probe under 50 ms makes every reload mean a change, which is also what the Ops menu's chain pane does. Alternatives: `every(10)` (rejected: the same resets and label, a third as often, and a view ten seconds stale); a filesystem watcher pushing into fzf (rejected: fzf's binding model has no push channel, and a 3-second stat is already cheap).

Agent decision (2026-10-15, yolo): the 50 ms bound is the probe's own cost, measured in process and, through the CLI, beyond node's bare start; the watchers answer `--changed` before their view modules load (top-level dynamic imports, `ops/change_probe.mjs` holding node-only code). Why: node alone takes about 60 ms to start here, so no `node …` command can finish in 50 ms, and the views' module graph adds about 110 ms that the probe does not need. Alternatives: time the whole CLI under 50 ms (rejected: impossible with node's start); keep the static imports and accept a ~170 ms tick (rejected: the task's aim is a tick that costs a stat of a handful of files).
Agent decision (2026-10-15, yolo): the tick binds `every(3):bg-transform:<probe>`, fzf's background form of transform. Why: it is the pattern the Ops menu's own tick and the BACKLOG view already use, and a probe run never blocks a keystroke. Alternatives: plain `transform` (rejected: runs in the foreground, so a slow disk would stall input for the probe's length); the probe exiting 0/1 with zsh printing the action (rejected: the criterion has the probe print the action, and the run browser would need its own wrapper).
Agent decision (2026-10-15, yolo): the probe builds the reload action from its own path and arguments, single-quoted for sh (`reload-sync('<node>' '<watcher>' … --rows)+refresh-preview`), and Run history's fingerprint covers each run's `run.json` as well as its `log.jsonl`. Why: no action string has to survive two layers of zsh and fzf quoting, and a run that has written only run.json is already a row. Alternatives: pass the action in with `--action` (rejected: nested quoting through zsh, fzf and sh); log.jsonl only for runs (rejected: a new run's first row would wait for its first event).

Agent decision (2026-10-15, yolo): the operator's coordinating session finished and landed this task after its dispatched session ended with AC1-AC3 done and the commit unpushed: merged origin/main (resolving docs/OPS-MENU.md and ops/program_watch.mjs to keep both the boundary line and the Updated line), added `ops/change_probe.mjs` to tests/fixtures/review-coverage.json, which the full suite's R16 required, and ran the full suite (2117/2118 before that fix, the one failure R16). Why: the operator asked this session to control the merge sequence of the program status work. Alternatives: re-dispatch the task to a fresh session (rejected: the work was complete bar the merge and one inventory line, and a fresh session would redo verification); leave it unlanded (rejected: EN-MV934L4P5YYA is sequenced after it and touches the same files).
