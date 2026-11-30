---
id: T-MX3CXFPEZ2HE
title: "Router: preserve exact validated build identity at authority consumers"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [BF-MWYRXBX9E8K6]
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Launch and child comparisons preserve valid build text exactly, including surrounding spaces and long identifiers; edge tabs and unsafe or oversized versions are refused before a routed launch or child assignment. Named regressions fail before the fix and cover failed version reads without a launch."
    check:
      command: "rg -q 'launch and child build comparisons preserve validated identity' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs tests/router-child-request.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "Supplemental upgrade evidence containing an unsafe or oversized build is never copied into effective activation authority, even when current.json and a matching qualified result.json agree; valid exact text remains unchanged. Failed reads and refused evidence leave persisted files unchanged."
    check:
      command: "rg -q 'supplemental upgrade authority rejects invalid build text' tests/router-cli-upgrades.test.mjs && node --test tests/router-cli-upgrades.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/build-identity.mjs, from: BF-MWYRXBX9E8K6 }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/upgrade-evidence.mjs }
  outputs:
    - { kind: interface, ref: Exact validated build comparisons, ac: [AC1] }
    - { kind: interface, ref: Validated supplemental build authority, ac: [AC2] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/children.mjs, lib/router/upgrade-evidence.mjs, tests/router-launch-sites.test.mjs, tests/router-child-request.test.mjs, tests/router-cli-upgrades.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Preserve validated build identity at the remaining authority consumers found during BF-MWYRXBX9E8K6. This is needed by the initiative's Router correctness work. Reuse the producer's strict durable-text contract without changing the qualified identity.

## Evidence and scope

`lib/router/launch-site.mjs:70` and `lib/router/children.mjs:314` trim version stdout before comparing it with activation authority. A leading tab can disappear before the child's plainData check, and valid surrounding spaces no longer match the exact activation identity. `lib/router/upgrade-evidence.mjs:22-28` copies matching current/result build strings into effective authority after only type and equality checks. It does not enforce durable character or size bounds on stored supplemental records. BF-MWX8KGJICQJU explicitly left version trimming unchanged; BF-MWYRXBX9E8K6 addresses activation/grant producers, not these consumers. No duplicate task found in backlog, archive or path history.

## How and tests that prove it

Follow templates/kinds/bugfix.md: reproduce before runtime edits, state one root-cause hypothesis, and consult docs/ROUTER.md's exact-build boundary contract. Add the named launch regression to tests/router-launch-sites.test.mjs and matching child coverage to tests/router-child-request.test.mjs using their fixture activation and version probes. Include tab-prefixed output matching an otherwise qualified version, exact space preservation, 4096/4200-unit bounds, and failed probes that launch nothing. In tests/router-cli-upgrades.test.mjs, write matching current.json/result.json fixtures with invalid build text, assert no effective authority is granted and compare bytes before/after. Valid paired evidence remains exact. Run affected tests and final-head CI.

Agent decision (2026-12-01, yolo): group the remaining launch and supplemental-evidence consumers in one follow-up using the producer helper. Why: they enforce the same exact-build authority contract and are outside the assigned producer fix. Alternatives: broaden the current task (rejected: its stated scope is producer validation); leave only an informal note (rejected: the initiative needs the remaining authority gaps tracked).
