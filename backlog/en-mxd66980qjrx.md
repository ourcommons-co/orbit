---
id: EN-MXD66980QJRX
title: Surface per-account provider credit, sign-in, key and availability failure history in orbit pm status and orbit pm health
type: EN
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: lib/provider-failures.mjs reuses exported CREDENTIALS and paid-bound classifiers from lib/antigravity-adapter.mjs to classify 14-day local failures (credits-or-quota, sign-in, key-missing, unavailable; excluding soft-denied/hook/work exits) with zero network or subprocesses across dispatch {run,exit}.json, .socrates-panel.md, single critiques (**Carbon did not run:**), and .orbit/pm/critique/*.json, keyed by (harness, account) with unnamed records attributed to account not recorded and cleared by a newer success on the same key.
    check:
      command: test -f lib/provider-failures.mjs && grep -q "antigravity-adapter" lib/provider-failures.mjs && node --test tests/provider-failures.test.mjs tests/antigravity-adapter.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: lib/pm-snapshot.mjs exposes providerFailures and acceptedDegraded in orbit pm status (--json and rendered text), raising a medium provider needsYou item strictly for uncleared named-account failures (keeping account not recorded advisory once any named seat for that harness has succeeded more recently); and lib/pm-health.mjs warns on a required platform Socrates reviewer only when its active/selected seat (or all eligible seats for that reviewer) has an uncleared failure.
    check:
      command: grep -q "providerFailures" lib/pm-snapshot.mjs && grep -q "providerFailures" lib/pm-health.mjs && node --test tests/pm-snapshot.test.mjs tests/pm-health.test.mjs
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: docs/PM.md and a changelog.d/ fragment document providerFailures, acceptedDegraded, advisory account not recorded handling, and fallback-aware pm health warnings with zero prose added to ops/pm_brief.mjs, SKILL.md, or the playbook; tests/pm-launch.test.mjs and tests/operator-docs.test.mjs pass.
    check:
      command: grep -q "providerFailures" docs/PM.md && node --test tests/pm-launch.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; the final PR head ci-ok run supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: lib/pm-snapshot.mjs
    - kind: path
      ref: lib/pm-health.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: ops/socrates.mjs
    - kind: doc
      ref: docs/PM.md
  outputs:
    - kind: path
      ref: lib/provider-failures.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/pm-snapshot.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/pm-health.mjs
      ac:
        - AC2
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC3
  effects:
    writes:
      - lib/provider-failures.mjs
      - lib/antigravity-adapter.mjs
      - lib/pm-snapshot.mjs
      - lib/pm-health.mjs
      - docs/PM.md
      - tests/provider-failures.test.mjs
      - tests/pm-snapshot.test.mjs
      - tests/pm-health.test.mjs
      - tests/pm-launch.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Operator decision (2026-12-07): mint the three PM follow-ups: close the git branch gap in the PM guard, notify the operator when a PM session is waiting on them, and show provider failures in orbit pm status, each enforced in code, not prose. Why: make account-level 402/auth outages deterministically visible in PM status and health. Alternatives: rely on manual log inspection.

Operator decision (2026-12-07): no new prose guidance for the PM or agents; each practice is encoded in the control plane as code: generated launch settings, guards that refuse with a corrective message, deterministic turn-boundary checks, and commands shaped so the right path is the easy one. Why: deterministic read-only status/health surfaces. Alternatives: add troubleshooting prose to the PM brief.

Agent decision (2026-12-07, yolo): reuse CREDENTIALS and paid_bound classifiers from lib/antigravity-adapter.mjs across a 14-day local read window, keep account not recorded failures advisory once a named seat for that harness succeeds, and suppress orbit pm health warnings when inspectFrontierSeats reports an active healthy seat (such as carbon-sub-high on google-sub after a google API-key 402). Why: incorporates Socrates findings R14 and C10 so fixed unrouted runs and healthy fallback seats never generate false alarms. Alternatives: warn in pm health on any historical failure regardless of active fallback seat readiness (rejected: produces perpetual false alarms on machines using google-sub after google prepay depletion); probe provider endpoints live during orbit pm status (rejected: breaks offline speed and spends quota on a status read).
