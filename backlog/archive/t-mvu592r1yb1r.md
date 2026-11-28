---
id: T-MVU592R1YB1R
title: Validate remaining design-map and open-file PID teardowns with the shared reader
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [T-MVTFHYSOYN0F]
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: An empty or malformed escaped-provider or open-file readiness PID never reaches a signal; missing files also skip cleanup. Keep a named regression using a signal recorder, and remove the design-map-project exception from unsafePidFileHits.
    check:
      command: node --test tests/pid-file.test.mjs tests/static-safety.test.mjs tests/design-map-project.test.mjs tests/ops-open-file.test.mjs
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: The static PID rule also catches a PID assigned after declaration, including the open-file finally path, with guarded and shared-reader samples passing.
    check:
      command: node --test tests/static-safety.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: f0f9f89cf47f4e79822ecaae29a26095, usage: { input: 346561, cache_creation: 0, cache_read: 4527936, output: 31244 } }
---

Found during T-MVTFHYSOYN0F's sibling search. The assigned task converts its listed fixture families;
these additional families need their own failure-path coverage.

- tests/design-map-project.test.mjs:375-376: escapedGone parses escaped-provider.pid with Number and
  passes it to process.kill. The escape stub at line 339 publishes with writeFileSync, so a killed writer
  can leave an empty file. Use tests/helpers/pid-file.mjs, publish by rename, and preserve the bounded
  exit verification. The static rule has one exact-line exception for this call, tagged with this task.
- tests/ops-open-file.test.mjs:161,170-172: the finally path uses readParsed(ready, Number) and guards
  undefined only; zero can still reach kill. Its writer already publishes by rename. The static scanner
  currently follows declarations rather than later assignments; cover this assignment shape as well.

## Tests that prove it

Before changing callers, reproduce each empty-file cleanup with a recording kill function, never a real
kill(0). Keep missing, zero, negative and malformed file cases and a valid positive PID case. Retain the
real process lifecycle assertions in each fixture. Record the parent failure and root-cause hypothesis,
consult the routed design map, then fix and run the targeted checks. Full-suite evidence comes from CI.
