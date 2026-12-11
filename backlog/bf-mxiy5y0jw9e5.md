---
id: BF-MXIY5Y0JW9E5
title: "Check a worker's committed paths against the protected list, .orbit/config.json included, in Orbit's pre-commit"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With ORBIT_DISPATCH_RUN set, a commit that stages `.orbit/config.json` is refused by .githooks/pre-commit, as `.githooks/`, `.github/workflows/` and `plugin/lib/installed.mjs` already were; ORBIT_ALLOW_PROTECTED_PATHS=1 still allows it."
    check:
      command: "node --test --test-name-pattern=PROTECTED_WORKER_PATHS tests/safety-wrapper.test.mjs"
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
    - { kind: path, ref: .githooks/pre-commit, ac: [AC1] }
    - { kind: path, ref: tests/safety-wrapper.test.mjs, ac: [AC1] }
  effects:
    writes: [.githooks/pre-commit, tests/safety-wrapper.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: small
---

Row 01-n1 (worker isolation), interim step.

**Verified 2026-12-11.** `PROTECTED_WORKER_PATHS` in `lib/safety-wrapper.mjs` lists four paths, `guardProtectedPaths` has no
caller outside its test, and `.githooks/pre-commit:18` covers three of the four: `.orbit/config.json` is missing, so a
dispatched worker can commit a change to the very file that sets its own yolo ceiling and grants. The drain-side check
lands with the tripwire task; this one closes the commit-time gap in Orbit's own repository.

The bounded-worker limit itself is the separate phase 3 task.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
