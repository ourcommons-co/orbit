---
id: BF-MVOYJJ4WSH0U
title: Wait for tab speech watcher readiness before emitting cues
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled delayed-start fixture reproduces the voiced-cue failure before the fix, then waits for the voiced watcher's own initial working state before publishing waiting. The OPS_TAB_VOICE case still asserts the voice argv and one bell; do not lengthen a fixed sleep or change first-state speech suppression.
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: A missing readiness signal produces a bounded diagnostic, and sibling concurrent-watcher cases use readiness tied to each watcher rather than aggregate log contents or fixed startup delays. Retain isolated HOME and fake speakers with no real audio.
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head's required ci-ok passes; record run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 4, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 827, cost_usd: 3.93, cycle_minutes: 34, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while verifying EN-MVOFH50MV0LE. An affected-file run including
`tests/tab-speech.test.mjs` failed `OPS_TAB_SPEAK=off keeps the bell and drops the
speech; OPS_TAB_VOICE passes -v`: `waited for the voiced cue; spoken []`.
The unchanged speech suite passed 22/22 when rerun alone.

Hypothesis: the voiced watcher does not read busy before the test's fixed 200 ms
sleep ends and waiting replaces its session record. Waiting then becomes the first
observed state, which correctly produces no speech. Confirm with a controlled
child-start barrier before changing the fixture. Inspect the neighboring two-watcher
250 ms startup assumption too. This is not evidence of a production cue defect.

Scope: tests/tab-speech.test.mjs and, if useful, its test helpers only. Preserve
ops/tab_status.mjs cue semantics. Use the public watcher with subprocess boundaries,
fake speakers and isolated sessions. Tests that prove it: a named delayed-start
parent-failing reproduction, an absent-readiness negative control with a deadline,
and the existing voice/bell and concurrent cue assertions. No template changes.

Agent decision (2026-10-26, yolo): mint the observed speech-fixture timing failure separately. Why: it predates the glyph behavior and needs a controlled readiness reproduction. Alternatives: lengthen its sleep here (rejected: hides the scheduling assumption); change cueFor to speak on the first state (rejected: violates the existing silence contract).

Root-cause hypothesis (2026-10-28): in `tests/tab-speech.test.mjs` the OPS_TAB_VOICE case writes busy, sleeps a fixed 200 ms, then writes waiting, assuming the voiced watcher (a fresh Node process) has polled busy by then. A watcher whose start takes longer first observes waiting; `cueFor` (`ops/tab_status.mjs:96-97`) correctly says nothing for a first state, so no bell and no speech follow. Its readiness cannot be read from the fixture's shared osascript log either: the quiet watcher's working title is already there. Confirming evidence: a watcher held before its module runs (a 400 ms start-delay preload) under the 200 ms protocol shows only a waiting title, rings no bell and speaks nothing; the same held watcher, once the test waits for its own working title on its terminal, speaks the voiced cue with one bell. Refuting evidence would be a missing cue after its own working title appeared.

Confirmed on base `171eb83`: with the voiced watcher held 400 ms, `node --test tests/tab-speech.test.mjs` failed `OPS_TAB_SPEAK=off keeps the bell and drops the speech; OPS_TAB_VOICE passes -v` with `waited for the voiced cue; spoken []`, the reported failure. A scratch probe on the same fixture printed the held watcher's titles as `["🟠 ✋ …"]` with 0 bells and 0 spoken under the 200 ms protocol, and `["🟠 ⏳ …","🟠 ✋ …"]` with 1 bell and `-v Zoe (Premium) … needs your input` spoken once the test waited for TERM-2's own working title.

Agent decision (2026-10-28, yolo): key readiness on each watcher's own working title, picked from the fixture's osascript log by the terminal id the title call names (`w.working(count, ms)`), bounded by a deadline or the watcher's exit with a diagnostic naming its titles and output. Why: a working title is shown only after the watcher's last observed state is working, which is exactly what makes the next status a change rather than a first state, and it needs no change to `ops/tab_status.mjs`. Alternatives: reuse `tests/helpers/watcher-ready.mjs` (rejected: its signal is the first stubbed `ps` call, which marks startup, not an observed working state); lengthen the fixed sleeps (rejected: the task forbids it and it only moves the race).

Fix: `tests/tab-speech.test.mjs` only. The fixture gains `startDelayMs` (a preload that holds one watcher before its module runs), per-watcher `titles()` and `working(count, ms)`. The OPS_TAB_VOICE case keeps its 400 ms held start and waits for its own working title before writing waiting; its voice argv and one-bell assertions are unchanged. The two-watcher case waits for both watchers' own working titles instead of a fixed 250 ms; the other watcher cases wait on their own titles instead of the shared log's contents (the retitle and second-session checks count that watcher's working titles). A new negative control shows a watcher that shows only waiting, beside one that shows working, fails its wait within the 300 ms deadline with its own titles named. `cueFor` and first-state silence are untouched.

Verification: `node --test tests/tab-speech.test.mjs` passed ten consecutive rounds (23/23 each, 230/230), and once beside `tests/ops-ui.test.mjs` under load (288/288 with the affected files and scan). Sibling search: the other watcher tests already wait on their own titles (`tests/ops-ui.test.mjs` `waitFor`, `tests/ops-codex.test.mjs:178`); `tests/agent-tab-glyphs.test.mjs:172` sleeps 250 ms only after that watcher's own working title, to assert nothing else changed; `tests/ops-codex.test.mjs:93` orders file mtimes. No sibling startup assumption found.
