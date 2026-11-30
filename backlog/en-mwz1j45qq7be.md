---
id: EN-MWZ1J45QQ7BE
title: Let orbit drain run on a pinned Gemini profile and stop when its paid bound is spent
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit drain <EN-id> --provider antigravity --profile <id>` starts. `parseDrain` (ops/drain.mjs) returns `limits.provider` antigravity and `limits.profile` <id>; every dispatch the loop makes is `orbit dispatch <task> --headless --provider antigravity --profile <id> --note <file>`; drain.json's `limits`, each attempts.jsonl row and the `launched` row of log.jsonl record the profile. The ids it accepts are the list pinned dispatch validates, exported from ops/dispatch_headless.mjs and not written out a second time, so a profile added there is drainable with no change here. Refused when the arguments are parsed, exit 2, with nothing written and nothing dispatched: `--provider antigravity` without `--profile` (the message names `--profile` and the ids), an id pinned dispatch does not accept, and `--profile` beside any other provider. A claude, codex or mirror drain is unchanged and records no profile. The case 'a drain with --provider antigravity --profile carries the profile to each dispatch' in tests/drain.test.mjs covers it; 'drain refuses antigravity as its provider' there becomes the refusal without a profile."
    check:
      command: "grep -q 'a drain with --provider antigravity --profile carries the profile to each dispatch' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Before its first launch, at a start and at a resume, a Gemini drain asks `pinnedProfileReady` (ops/dispatch_headless.mjs, the read-only check behind `dispatch_headless.mjs profile-ready`) for its profile in the main checkout. When that refuses (yolo off, routing not automatic, no current activation, Google or the profile not in the activation, the worker home, the key, the build or the bound), the drain exits 2 printing that reason with its setup command, before any tick, worktree or dispatch, and a fresh start leaves no state folder. `orbit drain <EN-id> --check --provider antigravity --profile <id>` prints the same reason, launches nothing and writes nothing. The case 'a Gemini drain refuses to start, naming the reason, when its profile is not ready' in tests/drain-prelaunch.test.mjs covers ready, yolo off and a profile missing from the activation, over a fixture activation."
    check:
      command: "grep -q 'a Gemini drain refuses to start, naming the reason, when its profile is not ready' tests/drain-prelaunch.test.mjs && node --test tests/drain-prelaunch.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A Gemini drain never fails task by task on spent money. Before each launch it asks the same readiness check. Refused for paid capacity while one of this drain's own runs is live (its reservation holds the ceiling): the launch is held as a load hold is, `hold` logged once with the reason, rechecked each tick, `hold-cleared` when it clears, and no refusal is counted against the task. Refused for paid capacity with none of its runs live (the paid ceiling is spent or held by unresolved reservations, or the activation's Google bound has expired), or one of its runs ends on Google's own refusal for a depleted allowance (the captured HTTP 402 stream, tests/fixtures/antigravity/error-status.ndjson): the loop launches nothing more, logs one `stop` row with `by: 'paid-bound'`, lets live runs finish and ends with `ended_by: 'paid-bound'`, exit 1 with its report. Every member not started is reported blocked with the reason code `paid_bound`, whose detail names the Google bound (its `usd` and `reference` from the activation), the paid ledger's remaining and ceiling amounts, and the command that clears it (`orbit router usage show` and `orbit router usage settle`, or `orbit router activate` for an expired bound); no task ends `dispatch_refused` for it, and the task whose run met the 402 is not relaunched. The same command resumes the drain once the bound is cleared. The drain tells paid capacity from every other refusal by a reason code that `pinnedProfileReady`'s error and `profile-ready --json` carry, never by matching message text. The cases 'a Gemini drain holds a launch while its own run holds the paid ceiling' and 'a Gemini drain stops, naming the bound, when the paid ceiling or the Google bound is spent' in tests/drain-stop.test.mjs cover it."
    check:
      command: "grep -q 'a Gemini drain holds a launch while its own run holds the paid ceiling' tests/drain-stop.test.mjs && grep -q 'a Gemini drain stops, naming the bound, when the paid ceiling or the Google bound is spent' tests/drain-stop.test.mjs && node --test tests/drain-stop.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md describes the Gemini form: the usage line and the `--provider` paragraph (`--provider antigravity --profile <id>`, and what is refused), the readiness check at a start and a resume, the paid hold under 'Holds', the `paid-bound` stop and the `paid_bound` reason under 'Limits' or 'STOP' with how to resume, and `limits.profile` and the attempt row's `profile` under 'State'. docs/ROUTER-ADOPTING.md, 'Adopting Gemini in a project', says a drain can run on a pinned Gemini profile and that each launch reserves the Google bound, so a small bound runs one task at a time. `orbit drain --help` (lib/operator-help.mjs) and the usage comment in bin/orbit show the form. changelog.d/en-mwz1j45qq7be.md says what the next `orbit update` adds and that a drain without `--profile` behaves as before."
    check:
      command: "grep -q -- '--provider antigravity --profile' docs/DRAIN.md && grep -q 'paid_bound' docs/DRAIN.md && grep -q 'orbit drain' docs/ROUTER-ADOPTING.md && grep -q -- '--profile' ops/drain.mjs && test -f changelog.d/en-mwz1j45qq7be.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/router/budget.mjs }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: fixture, ref: tests/fixtures/antigravity/error-status.ndjson }
    - { kind: doc, ref: docs/DRAIN.md }
  outputs:
    - { kind: interface, ref: "orbit drain <EN-id> --provider antigravity --profile <id>", ac: [AC1] }
    - { kind: interface, ref: "ops/drain.mjs readiness check for a pinned profile at start and resume", ac: [AC2] }
    - { kind: interface, ref: "ops/drain.mjs paid hold and paid-bound stop", ac: [AC3] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC4] }
  effects:
    writes: [ops/drain.mjs, ops/dispatch_headless.mjs, lib/antigravity-adapter.mjs, lib/operator-help.mjs, bin/orbit, tests/drain.test.mjs, tests/drain-prelaunch.test.mjs, tests/drain-stop.test.mjs, tests/dispatch-headless.test.mjs, tests/antigravity-adapter.test.mjs, tests/operator-docs.test.mjs, tests/helpers/drain-fixture.mjs, docs/DRAIN.md, docs/ROUTER-ADOPTING.md, changelog.d/en-mwz1j45qq7be.md]
    changes: [cli-surface, run-log]
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
---

The operator wants Google's Gemini 4 Neon, run through the Antigravity CLI, usable on more than one task at a time
(request of 2026-11-28). A pinned Gemini turn can be dispatched one task at a time
(`orbit dispatch <id> --headless --provider antigravity --profile <id>`), but a drain cannot run on Gemini at all:
`orbit drain --provider antigravity` is refused.

## What is there today (checked on main at a06970a4, 2026-11-28)

- ops/drain.mjs:518: `parseDrain` throws "Antigravity runs only a pinned Gemini profile, and a drain carries no
  --profile". T-MWX793HHP68E (DONE) added that refusal on purpose: a drain carried no profile, so every task's
  dispatch was refused at the command line and ended `dispatch_refused`, one by one. `DRAIN_PROVIDERS` (line 83) is
  `claude`, `codex`, `mirror`.
- ops/drain.mjs:1296: each launch runs `orbit dispatch <task> --headless --provider <limits.provider> --note <file>`,
  with no profile. A dispatch that refuses adds one to the task's refusal count (line 1309); after three in a row the
  task is blocked `dispatch_refused` (lines 157-158).
- ops/dispatch_headless.mjs:316: `pinnedProfileReady` is the read-only readiness check, reached from the command line
  as `dispatch_headless.mjs profile-ready --dir <main> --provider antigravity --profile <id>` (line 815). It throws
  plain messages: nothing in them is a code. Its last checks are the money ones: the activation's Google bound
  (lines 343-346, "needs a current provider-enforced paid allowance") and the ledger (lines 347-348, "paid ceiling
  exhausted"), which compares the bound's `usd` with `budgetSummary().remaining_usd` (lib/router/budget.mjs:22-29: the
  ceiling less settled spend less live reservations). `PINNED` (line 293), which holds the profile ids, is not
  exported.
- Each launch reserves the whole bound (`reservePaid`, lib/router/budget.mjs:39) and settles it when the run ends
  (ops/dispatch_headless.mjs:711). A run whose usage is unknown keeps its reservation until the operator settles it
  (`orbit router usage settle`), so the ceiling can stay held with nothing running.
- A key whose prepaid balance is spent fails mid-turn with HTTP 402: the adapter reads it as `state: failed`,
  `failure.kind: 'status'`, message "ERROR: ... Error 402 ... prepayment credits are depleted"
  (lib/antigravity-adapter.mjs:297, tests/antigravity-adapter.test.mjs:321-324, fixture error-status.ndjson), and the
  dispatch writes that to the run's exit.json. Nothing marks it apart from any other failed status.
- The drain's holds (load and CI) are asked before each launch (ops/drain.mjs:1208-1215), and its stops are STOP, a
  hard limit and a signal (lines 1163-1165, 823-825). docs/DRAIN.md has 'Holds', 'Limits', 'STOP' and 'State'.

## What done looks like

`orbit drain <EN-id> --provider antigravity --profile <id>` drains an initiative on that profile under the same
grant, worker cap and pre-launch protocol as any drain. It refuses to start when the profile cannot run, with the
reason `pinnedProfileReady` gives, instead of discovering it at the first dispatch. When money is the reason nothing
more can launch, it holds while its own runs are still spending, and otherwise stops once, names the bound and
reports the tasks it did not start; the operator clears the bound and runs the same command to resume.

Give the money refusals a code (on the error `pinnedProfileReady` throws, and in a `profile-ready --json` form) so
the drain does not match message text, and mark the provider's own allowance refusal in the run's exit record the
same way. Export the profile list from ops/dispatch_headless.mjs for `parseDrain`. `--budget-usd` already counts a
Gemini run's `cost_usd` from its evidence.json and stays a warning unless `--hard`.

The fragment `changelog.d/en-mwz1j45qq7be.md` is part of this task: the change is adopter-visible (a new form of
`orbit drain`), and CI refuses a direct edit to `[Unreleased]`.

## Left out, and who has it

- **A drain that leaves the harness to the Router.** NF-MWAMERLQGTM2 (`--provider auto`, and recording the harness
  that launched per attempt). Its decision refuses `auto` with `--profile`; a drain follows the same rule. Both tasks
  write `parseDrain`, the launch call, docs/DRAIN.md, lib/operator-help.mjs and bin/orbit: no prerequisite either way,
  and whichever lands later merges `origin/main` first.
- **The profile list itself.** EN-MWZ1J3Z06Q71 adds `neon-xhigh`. This task reads pinned dispatch's list, so neither
  waits on the other.
- **Codex controls under Gemini.** T-MWY9KF0B9GJ4 moves that refusal into `pinnedProfileReady`. Until it lands, a
  Gemini drain in a project with such controls passes the start check and is refused at each launch, ending
  `dispatch_refused` after three; once it lands the drain refuses at its start with no change here.
- **A bounded permission mode.** T-MWWVV68MWYOZ. A Gemini drain needs yolo, as a pinned dispatch does.
- **The guarantee T-MWX793HHP68E added** stays: `--provider antigravity` with no `--profile` is still refused when the
  arguments are parsed. Its test is reworded, not removed.
- **Ops → DRAIN's form** (`_ops_drain_new`, ops/ops_menu.zsh:1324, the prompt at 1336) still offers claude, codex
  and mirror; a Gemini drain starts from the command line. Morse's launches are untouched.
- **DeepSeek's pinned profiles** (`flash-low`, `pro-high` through Codex): `--profile` beside `--provider codex` is
  refused here.

## Tests that prove it

- tests/drain.test.mjs: `parseDrain` over argument lists (accepted with a profile; refused without one, with an
  unknown id, and with `--profile` beside another provider), and the loop through `drainProject`
  (tests/helpers/drain-fixture.mjs) asserting the dispatch calls it made, drain.json and the attempt rows. The
  accepted ids are asserted against the list ops/dispatch_headless.mjs exports, not a hand-written copy.
- tests/drain-prelaunch.test.mjs: the start check over a fixture activation (`fixtureActivation`,
  tests/helpers/practical-router.mjs, `google: true`) in a temporary HOME: ready starts; yolo off and a profile
  missing from the activation each exit 2 with the reason, no state folder and no dispatch call; `--check` prints
  the same reason and writes nothing.
- tests/drain-stop.test.mjs: two tasks and a paid ledger in the temporary HOME. With one run live and the ceiling
  held by its reservation, the second launch is held and goes ahead after the first settles. With the ceiling held
  and nothing live, with an expired bound, and with a run whose exit record carries the allowance refusal replayed
  from error-status.ndjson, the loop ends `paid-bound`: assert the one `stop` row, the report's `paid_bound` reason
  and its detail, no `dispatch_refused`, no second attempt of the 402 task, and that a rerun after settling resumes.
- tests/dispatch-headless.test.mjs: `profile-ready --json` prints the reason code for a spent ceiling and an expired
  bound, and no money code for a setup refusal. tests/antigravity-adapter.test.mjs: the 402 stream is marked as the
  allowance refusal and the invalid-key stream is not.
- tests/operator-docs.test.mjs: the drain usage line.
- Never a live agy turn, the operator's HOME or their paid ledger: stubs stand in for agy and for `orbit dispatch`.

Points: 5. Carrying the profile is small; the start check, the code on the money refusals and telling a hold from a
stop are the weight. `consequence: high` because bin/orbit, whose usage comment changes, is on the Router's medium
severity list.

## Agent decisions

Agent decision (2026-11-28, yolo): the paid refusal holds the launch while one of the drain's own runs is live and stops the drain when none is. Why: each launch reserves the whole bound, so with two workers the second launch is refused only until the first settles; with nothing live only the operator can free the ceiling. Alternatives: stop at the first paid refusal (rejected: a two-worker drain on a small bound would stop after one launch); always hold and recheck each tick (rejected: an unresolved reservation or a depleted balance never clears by waiting, so the loop would idle until someone noticed).
Agent decision (2026-11-28, yolo): `--profile` is accepted only with `--provider antigravity`. Why: the request is a drain on Gemini, and a Codex drain already runs without a profile. Alternatives: also accept DeepSeek's `flash-low` and `pro-high` with `--provider codex` (rejected: a second paid route for drains that nobody asked for, with its own bound to stop on); a `--model` option instead of `--profile` (rejected: pinned dispatch names profiles, and a slug would bypass the activation's list).
Agent decision (2026-11-28, yolo): the drain reads the accepted profile ids from ops/dispatch_headless.mjs. Why: one list, so the new Neon profile is drainable when it lands in either order. Alternatives: depend on EN-MWZ1J3Z06Q71 and name four ids here (rejected: a dependency for a list the drain need not own); a second list in ops/drain.mjs (rejected: it is the hand-copied list that makes adding a profile touch four files today).
Agent decision (2026-11-28, yolo): Ops → DRAIN's form is left as it is. Why: it asks for a provider in one prompt, and a Gemini drain needs a profile and a paid bound the form does not show. Alternatives: add the provider and a profile prompt to the form here (rejected: an Ops view change with its own view tests, beyond the command the operator asked for); mint a third task for it now (rejected: no one has asked to start a Gemini drain from the menu, and the command covers the request).


## Outcome (2026-11-30)

Already implemented in the source imported at 8dc50aa. All four non-suite criterion commands pass against runtime HEAD 2d9fe96: pinned-profile dispatch propagation, prelaunch readiness, paid-ceiling hold/stop handling and the documented command. The combined drain-stop/dispatch-headless check passes all 84 tests. Closure is proposed with this reconciliation; suite-green stays locally unset and the final reconciliation PR head ci-ok is the acceptance evidence.
