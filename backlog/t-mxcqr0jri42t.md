---
id: T-MXCQR0JRI42T
title: Keep an inherited FORCE_COLOR out of the plain-output tests
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With FORCE_COLOR=1 in the environment that runs the suite, tests/for-you.test.mjs, tests/router-d5.test.mjs and tests/ops-markdown.test.mjs pass, their plain-output cases included."
    check:
      command: FORCE_COLOR=1 node --test tests/for-you.test.mjs tests/router-d5.test.mjs tests/ops-markdown.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: tests/for-you.test.mjs
    - kind: path
      ref: tests/helpers/hermetic-env.mjs
    - kind: path
      ref: tests/router-d5.test.mjs
    - kind: path
      ref: tests/ops-markdown.test.mjs
  outputs:
    - kind: path
      ref: tests/for-you.test.mjs
      ac: [AC1]
  effects:
    writes:
      - tests/for-you.test.mjs
      - tests/router-d5.test.mjs
      - tests/ops-markdown.test.mjs
  consequence: low
  complexity: small
---

Found while doing T-MX992IFWT8SY. On a machine whose shell exports `FORCE_COLOR=1` (a Ghostty session here),
`node --test tests/for-you.test.mjs` fails 'publication and plain cached pane tolerate unknown fields, missing snapshots,
and never write the project': `ops/ops_view.sh pane` prints ANSI colour and `assert.doesNotMatch(r.stdout, /\x1b/)` fails.
With `env -u FORCE_COLOR` all 31 tests pass. The test asks for a plain pane with `hermeticEnv({ NO_COLOR: '1', ... })`,
but `hermeticEnv` keeps `FORCE_COLOR` on purpose (`KEEP` in tests/helpers/hermetic-env.mjs, for tests/helpers/ansi-env.mjs),
and the pane gives `FORCE_COLOR` precedence over `NO_COLOR`. CI does not set `FORCE_COLOR`, so CI stays green and
operator machines fail.

The likely fix is to pass `FORCE_COLOR: undefined` beside `NO_COLOR: '1'` in this file's plain-pane spawns (lines 144
and 180 on 2026-12-07), which `hermeticEnv` reads as "leave it out". Check the other `NO_COLOR` spawns in the file for
the same thing. Do not drop `FORCE_COLOR` from `KEEP`: the ANSI tests depend on it.

The same run failed tests/router-d5.test.mjs ('a real seeded flaw holds…', 'a stale release holds…', 'runCheck reports
real counts…') and tests/ops-markdown.test.mjs (two `renderMarkdown` cases) under `FORCE_COLOR=1`; both pass with
`env -u FORCE_COLOR`. They likely read colour codes in output they expect plain, and want the same fix.
