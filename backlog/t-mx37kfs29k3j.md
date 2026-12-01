---
id: T-MX37KFS29K3J
title: PM tests read the launcher's ORBIT_STATE_DIR and fail inside a dispatched session
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22eef-7fc8-79c1-9d06-b59ab29578f1, usage: { input: 55171, cache_read: 736896, output: 4545 }, context_pct: 14.4 }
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

## Investigation

Root-cause hypothesis (before fix): the fixture's explicit environment stops at the test boundary. tests/pm-snapshot.test.mjs calls writeLastSession and readLastSession without { env }; lib/pm-notebook.mjs:18 then uses process.env.ORBIT_STATE_DIR. collectPmSnapshot already forwards env at lib/pm-snapshot.mjs:341, and collectOrbitInfo does not read PM checkpoints. tests/pm-mint.test.mjs invokes runMonitor directly, but ops/pm_mint.mjs:381 appends notices using process.env, as intended for its detached CLI process. A poisoned launcher-state regression should fail these existing cases; passing them with fixture env at every boundary and an unchanged launcher sentinel would confirm this hypothesis. A failure inside the explicit-env snapshot reader would refute it.

## Agent decisions

Agent decision (2026-12-01, yolo): keep production PM environment defaults and run mint monitors as CLI children with fixture environments. Why: the production monitor already inherits startMintJob's explicit env in its detached process, while the tests bypassed that boundary. Alternatives: add environment plumbing throughout mint runtime (rejected: unnecessary production API expansion for a test-only leak); temporarily replace the whole test process environment (rejected: hides missing explicit fixture boundaries).

## Regression evidence and cause

Before any fix, on parent a175c8fd5c33a3b74454a443f62703d4138f5ffb with only the new named regression added: `node --test --test-name-pattern='^PM fixtures ignore' tests/pm-snapshot.test.mjs` failed (1 failed). Its child reproduced all three reported symptoms: snapshot sinceLastPm was null; info's checkpoint assertion saw the other fixture's checkpoint instead of null; mint's first notice count was 0 rather than 1. The test used a disposable sentinel launcher state, never the real dispatch state.

The same named command passes after the fix. Evidence confirms the hypothesis: notebook defaults were reached by fixture calls without env; the direct monitor call wrote notices using the test process's inherited environment. The fix passes the snapshot fixture env explicitly to checkpoint writes/reads, and executes the monitor CLI with the mint fixture env, matching startMintJob's production detached-child boundary. No production PM API or command behaviour changes are needed; ops/pm.mjs's default-env writes are appropriate for its CLI environment. Malformed JSON and a directory in place of a checkpoint both return null in the new failure-mode test.

Sibling search: all readLastSession/writeLastSession/runMonitor callers in tests/, lib/, and ops/ were inspected. The three direct test monitor invocations are fixed together; collectPmSnapshot already forwards env; the remaining calls are production CLI boundaries. No additional out-of-scope sibling defect found. The durable invariant is enforced by the poisoned-launcher regression, including byte-for-byte checkpoint preservation and no extra PM-state entries.

Closure is proposed conditional on final-head ci-ok. AC2 remains locally unset and its npm test command is unchanged; CI supplies suite evidence.

Local validation: AC1's exact seeded-ORBIT_STATE_DIR command passed all 10 tests (exit 0). Final `bin/orbit test affected` selected the two PM files plus backlog-lint, chain-env-isolation, child-status, env-isolation, no-clock-coordination, review-inventory and static-safety; all 149 tests in those seven additional files passed (exit 0). `git diff --check` passed. No local full-suite run was performed.
