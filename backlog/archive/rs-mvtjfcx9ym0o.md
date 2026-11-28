---
id: RS-MVTJFCX9YM0O
title: "Aristotle: live-qualify the inline bar's Ghostty split and launch orchestration on a Mac"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - NF-MV8RZEJAF8X2
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/ARISTOTLE.md's inline-control section records a live run of `orbit aristotle open` and one click
      on the bar against the installed Ghostty: the Ghostty version, whether the split appeared under the parent
      tab at the measured minimum height, whether `input text` started the bar in it, whether the click opened
      the launch tab, and each refusal or deviation exactly as observed. A route that did not work is recorded as
      not working, with the AppleScript error, never rewritten to pass.
    check:
      command: grep -q 'Live qualification' docs/ARISTOTLE.md && grep -q 'Ghostty 1\.' docs/ARISTOTLE.md
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: >-
      The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c93-1883-7d91-8aab-a1f66c2edefd, usage: { input: 73388, cache_read: 1297792, output: 13962 } }
---

The bar (ops/aristotle_bar.mjs) drives Ghostty only through osascript, and its tests run against a fake
osascript (tests/fixtures/aristotle-ghostty.mjs). The AppleScript it sends (find the tab holding the parent
terminal, `new_split:down`, `resize_split:down,10000`, `input text` into the new split; `new tab` plus
`input text` for the launch) follows the research's verified commands, but the research itself recorded that
the create/split/select orchestration capture was incomplete, and no session has yet run the shipped scripts
against a live Ghostty. Record the live result in docs/ARISTOTLE.md under a "Live qualification" heading,
with the Ghostty version from `/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString'
/Applications/Ghostty.app/Contents/Info.plist`. If a script fails, record the error and leave the bar's fixture
tests as the only evidence; fixing the script is a separate bugfix task.

Found while landing NF-MV8RZEJAF8X2: the bar's live orchestration is unqualified on this machine because the
execution session may not drive the operator's Ghostty window.

Agent decision (2026-10-30, yolo): run the unchanged shipped scripts against a disposable Ghostty parent with the recorded Codex brake, and manually stage the bar after open fails to test one independent click. Why: this execution process has no identifiable parent terminal, and both shipped paths need observed results without changing them. Alternatives: attach to an existing operator tab (rejected: this session cannot identify its parent safely); stop before testing the click (rejected: independent staging can expose the launch script's result without claiming open succeeded).

Live result: Ghostty 1.4.0, macOS 26.6.2. Open created the same-tab bottom split at 3 by 186 cells,
but input text failed with -1701 and did not start the bar. A manually started bar accepted one
Ghostty mouse API click, wrote its manifest and opened/selected the launch tab, then input text
failed with -1701 again; no teaching session started. Exact errors and limits are in
docs/ARISTOTLE.md and docs/research/aristotle-inline-bar-qualification.json. No production code changed.

Found work: T-MVUWA6LTM8DF — Fix Aristotle's Ghostty input text targets for split and launch (bugfix, 3 points).
Design map: not applicable; this task records observations, with no design rationale change.
Lesson: none.
