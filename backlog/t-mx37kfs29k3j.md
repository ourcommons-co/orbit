---
id: T-MX37KFS29K3J
title: PM tests read the launcher's ORBIT_STATE_DIR and fail inside a dispatched session
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With ORBIT_STATE_DIR set to a folder holding pm/last-session.json (as a dispatched session's environment has), `node --test tests/pm-snapshot.test.mjs tests/pm-mint.test.mjs` passes: the tests and the code they call read the PM state only from the fixture, never from the launcher's state directory. A named test sets that variable in the test process and fails on the code before the fix."
    check:
      command: d=$(mktemp -d) && mkdir -p "$d/pm" && printf '{"sha":"abc1234","at":"2026-11-30T00:00:00.000Z","provider":"claude"}' > "$d/pm/last-session.json" && ORBIT_STATE_DIR="$d" node --test tests/pm-snapshot.test.mjs tests/pm-mint.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/pm-notebook.mjs
    - kind: path
      ref: lib/pm-snapshot.mjs
    - kind: path
      ref: lib/pm-info.mjs
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: tests/pm-snapshot.test.mjs
    - kind: path
      ref: tests/pm-mint.test.mjs
  outputs:
    - kind: path
      ref: tests/pm-snapshot.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/pm-notebook.mjs
      - lib/pm-snapshot.mjs
      - lib/pm-info.mjs
      - ops/pm.mjs
      - tests/pm-snapshot.test.mjs
      - tests/pm-mint.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Found while running the affected tests for BF-MX36P6MLFEGG inside a headless dispatch. Three tests failed:
'pm-snapshot rolls up initiatives, ranked dispatch candidates, tip drift, and since-last-PM delta' (TypeError: Cannot
read properties of null (reading 'commits')), 'pm-info inspects Orbit deployment config, controls, and docs index'
(expected lastSession null, got the dispatch's own `{ sha, at, provider: 'claude' }`), and 'pm-mint batch --plan
--dry-run wires initiative + child depends_on, lints, cleans up worktree, and writes notice'. With `env -u
ORBIT_STATE_DIR` all eight tests in the two files pass. The dispatch's `$ORBIT_STATE_DIR/pm/last-session.json` reaches
them: `lib/pm-notebook.mjs` lastSessionPath prefers `env.ORBIT_STATE_DIR`, and some path (the test process's own
`process.env`, or `ops/pm.mjs` writeLastSession called without an env) reads or writes the launcher's state directory
instead of the fixture's. It also means a test run can write into a live session's PM state.

Find which call reads `process.env` (start at `lib/pm-info.mjs` and `ops/pm.mjs:311,319`), pass the fixture's env
through, and make the tests set their own state directory. CI does not set ORBIT_STATE_DIR, so it stays green there;
only runs inside Orbit sessions fail.

## Tests that prove it

- The reported input as its own named test: ORBIT_STATE_DIR pointed at a folder with a pm/last-session.json, and the
  snapshot/info still read only the fixture's state. Run it against the parent commit first: it must fail there.
- A failure mode: an unreadable or malformed last-session.json in the fixture's state directory yields null, not a
  throw.
