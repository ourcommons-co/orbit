---
id: T-MVKEMZVU3KWT
title: Isolate ACTIVITY's streaming rows from fzf terminal modes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-ops-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: ACTIVITY keeps real fzf in raw mode when its initial Node row producer starts before raw initialization and exits afterwards. A controlled PTY regression fails before the caller fix and passes afterwards; Escape returns without starting work, diagnostics remain visible on producer failure, and project/all/refresh row bindings and selection still work.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 2, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 825, cost_usd: 5.81, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

ACTIVITY's initial activity.mjs row producer inherits terminal stdin/stderr and
restores canonical/echo beneath real fzf on exit. This can leave the viewer unable
to handle Escape normally. Isolate that caller using the established sibling
pattern; preserve its row filtering, refresh, selection and preview behavior.

Found by unit 4 of run 2026-10-23-1-bf-ops-0-1, program mint slot 2. Separate
scope from BF-MVGBTJ7MX432's named UNBLOCK/TOKENS/LOAD/PROGRAMS/MERGE QUEUE callers.

Evidence on base daec0e6: `ops/ops_menu.zsh:691` streams
`eval "$rows ${(q)ORBIT_MAIN}"` into ops_fzf without descriptor isolation.
The existing `tests/helpers/sibling-producer-fixture.mjs` reproduces it with
`producer: 'activity.mjs'`, `command: '_ops_activity'`, and an `_ops_log_path`
stub printing an empty JSONL file under `openViewFixture`'s scratch HOME.
The controlled driver reports `producer restored canonical/echo mode beneath fzf`
before sending Escape. No live logs, accounts, agents or project writes are needed.

Tests that prove it: add a named `remaining producer: ACTIVITY` case beside the
other caller timing tests in tests/ops-ui.test.mjs. Use the real activity producer,
real style and fzf with scratch log data; assert normal Escape, an injected producer
error's diagnostic, the project/all/refresh bindings, retained selection, and no
agent/viewer launch on cancellation. Run the timing regression before changing
only this caller; retain the shared fzf helper and other callers unchanged.

Cause (2026-10-28, run 2026-10-27-1-ops-fixes-0-1 unit 2): confirmed. Hypothesis: `_ops_activity`'s initial
`eval "$rows ${(q)ORBIT_MAIN}"` (ops/ops_menu.zsh:877 on 6f7c8180) is the only ACTIVITY Node process that keeps
the terminal as stdin and stderr; Node saves those descriptors' termios at startup and restores them at exit, so a
producer that starts before fzf's raw initialization and exits after it puts canonical/echo back beneath fzf.
The three `remaining producer: ACTIVITY` PTY cases failed on 6f7c8180 at the driver's post-exit check (`producer
restored canonical/echo mode beneath fzf`), with the producer released only after raw mode was reported. The fix
gives that one producer `</dev/null 2> >(cat >&2)`, as UNBLOCK, TOKENS, LOAD and MERGE QUEUE have; the cases then
pass. fzf starts its reloads and previews only after its raw initialization, so whatever they save and restore is
raw mode (the bindings case finds raw mode before every key, each after a reload or preview); `ops_fzf`, the
bindings, `--track` and the other callers are unchanged.
