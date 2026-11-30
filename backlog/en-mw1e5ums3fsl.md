---
id: EN-MW1E5UMS3FSL
title: Replay each Einstein proposal's falsifier under explicit limits into OUTCOMES.md readings, and start the join when a drain ends
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MW1D2UF82KQW
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-the-prompt-is-written-to-tmp-claude-0-home-user.md", session: 21bd9313-c9b0-4970-9a11-ccd8234f42ef }
acceptance_criteria:
  - id: AC1
    done: false
    covers: behaviour-test
    text: "`orbit einstein outcomes --replay` re-runs each proposal's recorded `falsifier.command` and appends one dated entry to that record's `readings:` list in `<run>/OUTCOMES.md` (command, baseline, reading, exit code, date, HEAD, days since the task closed or `unknown`); a failing command is recorded with its exit and output, never retried; a `none — <reason>` falsifier gets no reading; earlier readings are kept, so the list is a history. Without `--replay` the command behaves as EN-MW1D2UF82KQW left it."
    check:
      command: "grep -qF 'replay appends a dated reading per falsifier and keeps earlier readings' tests/einstein-outcomes.test.mjs && node --test tests/einstein-outcomes.test.mjs"
      expected_exit: 0
  - id: AC2
    done: false
    covers: behaviour-test
    text: "A replayed command runs only from a PROPOSALS.md the strict parser accepted, under Einstein's own containment (the seedling sandbox profile ops/einstein.mjs already uses, with only that run's folder writable) with network denied (the seedling profile allows it, ops/brainstorm.mjs:22: replay must not), a per-command timeout and an output cap from `einstein.replay` config with safe defaults, and one replay at a time under Einstein's `live.lock`; when containment is unavailable or a limit is hit the entry says `not run — <reason>` and the command still exits 0 with the file written. Tests prove a command that writes outside the run folder is recorded as failed and leaves no file behind, one that exceeds the timeout is recorded `not run — timeout`, one that reaches the network is recorded as failed, and a second replay while the lock is held is refused."
    check:
      command: "grep -qF 'a replayed command cannot write outside its run folder or reach the network' tests/einstein-outcomes.test.mjs && node --test tests/einstein-outcomes.test.mjs"
      expected_exit: 0
  - id: AC3
    done: false
    covers: behaviour-test
    text: "The drain-end hook, `drainEnded` (ops/drain.mjs), also starts `einstein outcomes --replay` detached, gated independently of retired project-map refresh: only when `<state>/einstein/schedule.json` records a cadence and the end is not a signal, logging to `<state>/einstein/drain-end.log`, never holding the end up; with the schedule off nothing starts. The trigger is a convenience, not the semantics: a drain also ends on STOP and on a hard limit, and tasks close outside drains, so every record's landing state still comes from the task file. The spawn is injectable and the test asserts the argv and the gate."
    check:
      command: "grep -qF 'a drain that ends with the Einstein schedule on starts einstein outcomes --replay' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC4
    done: false
    covers: docs-updated
    text: "docs/EINSTEIN.md documents `--replay`, the `readings:` history, the `einstein.replay` limits with their defaults and the drain-end trigger with its schedule gate; docs/CONFIG.md lists the new keys; changelog.d/en-mw1e5ums3fsl.md says the next `orbit update` adds the drain-end step and that `orbit einstein schedule off` opts a project out of it."
    check:
      command: grep -q -- '--replay' docs/EINSTEIN.md && grep -q 'einstein.replay' docs/CONFIG.md && grep -q 'replay' changelog.d/en-mw1e5ums3fsl.md
      expected_exit: 0
  - id: AC5
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit einstein outcomes and OUTCOMES.md's readings list", from: EN-MW1D2UF82KQW }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/einstein.mjs }
  outputs:
    - { kind: interface, ref: "orbit einstein outcomes --replay", ac: [AC1, AC2] }
    - { kind: path, ref: tests/einstein-outcomes.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/EINSTEIN.md, ac: [AC4] }
  effects:
    writes: [ops/einstein_outcomes.mjs, ops/einstein_replay.mjs, ops/drain.mjs, plugin/lib/config.mjs, lib/operator-help.mjs, tests/einstein-outcomes.test.mjs, tests/drain.test.mjs, tests/config.test.mjs, docs/EINSTEIN.md, docs/CONFIG.md, docs/DRAIN.md, changelog.d/en-mw1e5ums3fsl.md]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted, and it still waits on EN-MW1D2UF82KQW, which creates the command and the `readings:` list this task
fills (neither ops/einstein_outcomes.mjs nor its test file exists yet). EN-MW3FCCLJ9KX4 is DONE and moved this
task's trigger from a program's end to a drain's end, as the title already says: use `drainEnded` (ops/drain.mjs,
about line 1026), which today starts only the project-map refresh. Do not use `programEnded`; programs are retired.

Two corrections to the criteria's wording, their intent unchanged:

- AC2 says to run a replayed command "under Einstein's own containment (the seedling sandbox profile
  ops/einstein.mjs already uses)". There is no such profile a host command can run under: Einstein's containment is
  its agent's own sandbox settings. The replay needs its own `sandbox-exec` profile, with only that run's folder
  writable and the network denied; `prepareConfinedLaunch` in ops/design_map_confined.mjs is the model. The seedling's
  open network is at ops/brainstorm.mjs lines 25-26, not line 22.
- The changelog entry is a fragment, changelog.d/en-mw1e5ums3fsl.md.

AC3 used to pass with nothing done: Node skips a test file that does not exist, so the check ran only
tests/drain.test.mjs. Each behaviour check now greps for a named test first. All four fail today. `einstein.replay`
is a new config key (plugin/lib/config.mjs, on the medium severity list), and the task sets a sandbox boundary:
`consequence: high`. `macos-only`, for `sandbox-exec`. Points: 5 (4 is not on the scale). Files this task creates:
ops/einstein_replay.mjs (or the replay inside ops/einstein_outcomes.mjs) and the fragment.

One thing for the operator, which does not hold this task: the drain-end trigger is the operator's decision of
2026-11-05, and it stands. But Morse launches each task with `orbit dispatch --headless` and never reaches a
drain's end, so with most work now launched by Morse the replay will rarely start by itself; it can always be run
by hand. Whether to add another trigger is a separate decision.

ops/drain.mjs and tests/drain.test.mjs are also written by EN-MWEN512Z6MB7, EN-MWEN51ZEEU2R and BF-MWUB8O0GFVBJ:
no prerequisite among them; whichever lands later merges `origin/main` first.

EN-MW1D2UF82KQW writes `<run>/OUTCOMES.md`: the operator's verdicts and each graduated task's landing state, with
the proposal's `falsifier` carried verbatim and an empty `readings:` list. This task fills that list by re-running
the falsifier, and starts the join when a drain ends so it happens without anyone remembering (Orbit's own
history: a re-read left as a passive instruction never fires, project map PH7D7A39C89FB873BFD56B).

Replaying an investigator-written command on the host is the risky half, which is why it is its own task.
Socrates' critique of the seedling (2026-11-04) put it plainly: parser acceptance plus a writable-folder limit does
not make an arbitrary command read-only, bounded or free, and the seedling sandbox Einstein reuses permits network.
The limits in AC2 are the answer: no network, a timeout, an output cap, one at a time, and `not run` over any
guess. The first real run on the dev machine (`2026-11-04-signal-scan-8cde3701`) showed what that excludes: `gh`
cannot run under Einstein's containment (its config is denied) and the Actions API is unauthenticated there, so a
falsifier built on either is recorded `not run — <reason>`, and the brief should steer investigators toward
ledger, git and transcript reads for the command form. Drain end is a convenience trigger only; it fires on STOP and hard limits too, and tasks close outside drains.

A history of dated readings, not a replaced value, is what lets a reader judge whether a fix held: the consultation
A/B uses a 14-day defect window (docs/research/design-map-consultation-ab.md) and the reader of OUTCOMES.md needs the
elapsed days to apply any such window.

## Decisions carried from the seedling note

- Operator decision (2026-11-04): area A takes option 1 with the program-end trigger: a `falsifier` field in
  PROPOSALS.md; `orbit einstein outcomes` joins qualified.json, verdicts.json and task actuals, re-runs falsifiers
  read-only and writes `<run>/OUTCOMES.md` in the pool; `programEnded` also starts it, schedule-gated like the map
  refresh; the brief names OUTCOMES.md. No run-produced file lands in the repository from a hook.
- Operator decision (2026-11-04): after Socrates, split A: EN-MW1D2UF82KQW is the join (A1); the falsifier replay
  under explicit limits and the program-end trigger are this task (A2), which depends on it.
- Operator decision (2026-11-05, docs/research/drain-vs-program.md): programs retire, so the trigger moves from `programEnded` to the drain's end, keeping the schedule gate. EN-MW3FCCLJ9KX4 built the hook (`drainEnded`, ops/drain.mjs) with the project-map refresh in it; this task adds the replay there. The two decisions here that name `programEnded` record why a trigger at the end of a set of landed tasks was chosen, and that reasoning stands.
- Agent decision (2026-11-04, yolo): falsifiers run only under Einstein's existing containment with network denied, a timeout, an output cap and the live lock, and only from a parser-accepted PROPOSALS.md. Why: an investigator-written command must never run unconfined or unbounded on the host. Alternatives: run them unconfined as the host's own command (rejected: the investigator would gain the host's write access at program end); an allowlist of read-only verbs instead of containment (rejected: a second parser to maintain, and shell composition defeats it).
- Agent decision (2026-11-04, yolo): the trigger is `programEnded`, schedule-gated, with the operator command as the manual path. Why: a program's end is when a batch of units has landed, and a passive re-read instruction never fires. Alternatives: the REFRESH Ops row (rejected: it refreshes the backlog, not the map, `ops/ops_menu.zsh:959-963`); the Einstein schedule's own tick (rejected: gated by cadence and backpressure, so the evaluation would wait on the next investigation instead of preceding it).

## Tests that prove it

- tests/einstein-outcomes.test.mjs: `--replay` over a fixture pool with a passing falsifier (reading appended, earlier
  readings kept), a failing one, a `none`, an escaping write, a timeout, a network attempt, a held lock.
- tests/drain.test.mjs (`p.recording`, the injected spawn): a drain's end starts both the map refresh and the replay,
  neither holding the end; the replay with its schedule on and off, and not on a signal.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Replay uses Einstein containment, and its schedule gate must be implemented directly at drain end; refreshAfterDrain no longer exists.
