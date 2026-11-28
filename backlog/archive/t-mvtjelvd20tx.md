---
id: T-MVTJELVD20TX
title: Refuse a Claude study launch whose project origin is SSH, which the sandbox cannot use
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`design_map_study.mjs launch` for a Claude unit refuses, before anything is recorded or started, when the main checkout's `origin` URL is an SSH remote (`git@host:` or `ssh://`), printing that git over SSH fails inside the macOS sandbox and the origin must be HTTPS; an HTTPS origin and a Codex unit launch as before."
    check:
      command: node --test tests/design-map-study.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's 'Failure behaviour' lists the SSH origin among the refusals."
    check:
      command: grep -q 'SSH' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18adc-1544-7501-b555-d724fd041c4d, usage: { input: 62687, cache_read: 735872, output: 5808 } }
---

Found in NF-MV8N8UDDCJGF. Since that task, a Claude unit in a design-map study runs its shell under Claude Code's
sandbox (`claudeStudySandbox` in ops/design_map_study.mjs). Claude Code documents that git over SSH fails inside
the macOS sandbox even when the host is allowed; the probe only exercised an HTTPS origin. A study project whose
`origin` is SSH would launch its Claude units fine and have every `git fetch` and `git push` fail inside them,
wasting the unit's budget and leaving a recorded launch with no pull request. The launch exposure check already
refuses before anything starts for other reasons ("Failure behaviour" in docs/DESIGN-MAP.md); the SSH origin
belongs in that list, read from `git -C <main> remote get-url origin` in `launchExposure` for `provider === 'claude'`.

## Tests that prove it

- tests/design-map-study.test.mjs: the fixture program's origin is set to an SSH URL and `launch` exits non-zero
  with the SSH message and no `launch` record; the same with the HTTPS fixture origin launches, and a Codex unit
  launches with an SSH origin (its seatbelt profile is not the Claude sandbox).
- The failure mode is the refusal itself: no record appended, no agent started.

## Agent decisions

Agent decision (2026-10-30, yolo): Refuse the Claude study launch if reading origin fails, as well as when it is SSH. Why: an unreadable origin cannot establish transport compatibility before recording exposure. Alternatives: continue on an unreadable origin (rejected: silently skips the prerequisite); rewrite the origin to HTTPS automatically (rejected: changes project configuration and may require different credentials).
