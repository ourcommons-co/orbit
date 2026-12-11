---
id: DO-MXIY5YJ2UEDC
title: "Correct ROUTER.md's retired-Jev lines and make the router eval's ship bar measure outcomes, not low-effort share"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/ROUTER.md no longer describes Jev advice as live, and evals/promptfoo/README.md's router replay bar is 'no rise in total tokens and no first-pass loss' instead of 'at least 20% of tasks to low effort'."
    check:
      command: "! grep -qE 'Jev advice (uses|stops)' docs/ROUTER.md && grep -q 'Effort floor (TALE)' evals/promptfoo/README.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: docs/ROUTER.md, ac: [AC1] }
    - { kind: path, ref: evals/promptfoo/README.md, ac: [AC1] }
  effects:
    writes: [docs/ROUTER.md, evals/promptfoo/README.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Rows 02-n11 (intent-normalisation claim) and 01-n9b (reasoning-budget floor, TALE).

**Verified 2026-12-11.** `docs/ROUTER.md:15` and `:309` still describe Jev advice, retired by the 28 Nov audit. The router
replay eval's ship bar rewards sending at least 20% of tasks to low effort (`evals/promptfoo/README.md`) without
measuring outcome or total tokens: TALE's trap, where a budget set too low raises total tokens. It also exercises
`selectRoute`, which production does not call (separate task).

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
