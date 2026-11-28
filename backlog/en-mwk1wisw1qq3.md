---
id: EN-MWK1WISW1QQ3
title: "Morse: orbit morse probe qualifies Claude answering, wake and pause from what it observes"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - BF-MWK1WHVLQ2HI
  - EN-MWK1WIG2P3TI
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit morse probe claude answer|wake|pause` runs a scratch session, compares what it observed with what it sent, and records the qualification itself (harness, mode, capability, client version, evidence) only on a match; a mismatch records nothing and exits 1. Observed: answer, PostToolUse `tool_response.answers` equal to the decision; wake, a new turn quoting the message id; pause, no other writer and two equal worktree snapshots. The test 'a probe records a qualification only when the observation matches' in tests/morse-probe.test.mjs drives each over fixture transcripts."
    check:
      command: "grep -q 'a probe records a qualification only when the observation matches' tests/morse-probe.test.mjs && node --test tests/morse-probe.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A qualification for another client version does not count: `orbit morse capabilities` shows the row as unprobed for the installed version and names the probe to run. The test 'a qualification is for one client version' in tests/morse-capabilities.test.mjs covers it."
    check:
      command: "grep -q 'a qualification is for one client version' tests/morse-capabilities.test.mjs && node --test tests/morse-capabilities.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md, 'Harness capabilities', documents `orbit morse probe`, what each Claude probe observes, that a live probe is the operator's and is paid, and that a client update needs the probes run again."
    check:
      command: "grep -q 'orbit morse probe' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/capabilities.mjs }
    - { kind: path, ref: lib/morse/claude.mjs }
    - { kind: path, ref: ops/morse.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse probe", ac: [AC1] }
    - { kind: interface, ref: "orbit morse capabilities", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC3] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/probe.mjs", "lib/morse/capabilities.mjs", "docs/MORSE.md", "tests/morse-probe.test.mjs", "tests/morse-capabilities.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.065028, session: ab2d2a21-0f93-4b8f-b063-e4017c5fd83c, usage: { input: 122, cache_creation: 162699, cache_read: 7728538, output: 60862 }, context_pct: 17.6 }
---

`orbit morse qualify` records whatever evidence the operator types (lib/morse/capabilities.mjs, `recordQualification`), so nothing ties a qualification to an observation. The probe verb is operator-only like `qualify`. The pure comparison runs in tests over fixtures; the live run is the operator's. If the answer probe cannot be driven without a person (the ask guard refuses headless questions), it prints the one prompt the operator answers and still compares the result itself; say which in the task before building.

## Agent decisions

Agent decision (2026-11-17, yolo): the answer probe is driven without a person; it does not print a prompt for the operator to answer. Why: the ask guard acts only in a yolo project or a headless environment (`ORBIT_HEADLESS=1`, `CI=true`), and the probe's scratch session runs in a scratch repository outside any Orbit project with those variables (and every `ORBIT_*`) stripped, so the guard stays out of the way, and the probe's own PreToolUse hook answers the question with `updatedInput.answers`, the documented path the Morse hook uses. Alternatives: print the question for the operator to answer and compare the result (rejected: a person's answer probes the prompt, not the hook path Morse relies on); probe answering in `claude -p` only (rejected: the registry row is the interactive mode's, so the scratch session runs in that mode, in the operator's terminal).

Agent decision (2026-11-17, yolo): the wake probe has one operator step, sending the printed message to the idle scratch session from another Claude session, and compares the result itself. Why: Orbit has no cross-session sender (chain's nudge is a stub and Morse delivers by hook), so only the operator can send the message whose delivery the probe observes. Alternatives: have a second scratch `claude -p` session send it (rejected: how one session addresses another is not in the documentation Orbit records, so it would spend a paid turn on a guess); count a Morse hook delivery as wake (rejected: that is notice, already qualified, and needs no idle session).
