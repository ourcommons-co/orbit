---
id: CH-MWX7RX1LFQR4
title: Keep tests/morse-attention.test.mjs off the live Morse journal in an enrolled session
type: CH
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: with ORBIT_MORSE_DIR pointed at a non-empty decoy journal (one enrolled session with one open question) and ORBIT_MORSE_TOKEN and ORBIT_MORSE_SESSION set, as in a Morse-enrolled session, every test in tests/morse-attention.test.mjs passes. Today the withdrawal case 'BF-MWQ2Y1GMR9DA: a question its asker withdrew ...' fails there at 'nor does a fresh read of the journal' (6 pass, 1 fail), because its `readAttention(dir)` reads the decoy instead of its fixture."
    check:
      command: "d=$(mktemp -d) && node --input-type=module -e \"import { enroll, ask } from './lib/morse/broker.mjs'; const dir = process.argv[1]; const w = enroll(dir, { project: '/p', provider: 'claude', native: 'decoy', mode: 'headless', task: 'T-DECOY' }); ask(dir, { credential: w.token, items: [{ question: 'decoy?' }] });\" \"$d\" && ORBIT_MORSE_DIR=\"$d\" ORBIT_MORSE_TOKEN=decoy.token ORBIT_MORSE_SESSION=decoy node --test tests/morse-attention.test.mjs; r=$?; rm -rf \"$d\"; exit $r"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The file also passes with the three variables unset, and no reader call in tests/morse-attention.test.mjs relies on the default `env = process.env`: every readAttention or readMorse call passes an explicit env (or the file scrubs ORBIT_MORSE_DIR, ORBIT_MORSE_TOKEN and ORBIT_MORSE_SESSION for itself). Runtime code (lib/morse/store.mjs morseDir, lib/morse/attention.mjs readMorse) is unchanged."
    check:
      command: "env -u ORBIT_MORSE_DIR -u ORBIT_MORSE_TOKEN -u ORBIT_MORSE_SESSION node --test tests/morse-attention.test.mjs && ! grep -nE 'read(Attention|Morse)\\([^,()]*\\)' tests/morse-attention.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/morse-attention.test.mjs }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
  outputs:
    - { kind: path, ref: tests/morse-attention.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/morse-attention.test.mjs, backlog/ch-mwx7rx1lfqr4.md]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 007d81c2d0e4471c85855d9de28bc986, usage: { input: 267043, cache_creation: 0, cache_read: 773504, output: 5111 } }
---

tests/morse-attention.test.mjs fails in a Morse-enrolled session: its withdrawal case reads the session's live
dispatch journal instead of its own fixture, because one reader call takes its environment from process.env, where
an enrolled session has ORBIT_MORSE_DIR. Isolate the test from those variables; the runtime precedence is intended.

## Evidence and scope

Found work from drain EN-MWSZHBCBGL0T (`.orbit/drain/en-mwszhbcbgl0t/REPORT.md`, "Found work", under BF-MWSZH9NDLX6O).
Located on origin/main (5f6dccb1):

- tests/morse-attention.test.mjs:118, in the case 'BF-MWQ2Y1GMR9DA: a question its asker withdrew leaves attention and
  a FOR YOU snapshot refreshed after the withdrawal': `readAttention(dir)` passes no options.
- lib/morse/attention.mjs:71 `readMorse(main, { env = process.env, ... })` and lib/morse/store.mjs:36
  `morseDir = (main, env = process.env) => resolve(env.ORBIT_MORSE_DIR || join(main, '.orbit', 'morse'))`: with
  ORBIT_MORSE_DIR set, the fixture folder passed as `main` is ignored. store.mjs:35 documents that precedence as
  intended ("ORBIT_MORSE_DIR when set (tests, a sandboxed reader)").
- The file's other readAttention calls (lines 69 and 74) already pass `{ env: { ORBIT_MORSE_DIR: ... } }`; its spawned
  child (line 141) already uses `hermeticEnv()`. The broker calls (enroll, ask, close, load) take the folder directly
  and read no environment, and no code the file calls reads ORBIT_MORSE_TOKEN or ORBIT_MORSE_SESSION.

Reproduced in this session (ORBIT_MORSE_DIR set to the dev copy's .orbit/morse): with ORBIT_MORSE_DIR pointed at a decoy
journal holding one open question, the file reports 6 pass, 1 fail at 'nor does a fresh read of the journal'; with the
three variables removed, 7 pass.

## How and tests that prove it

Follow the bugfix kind. The regression is the AC1 command itself (the file under a decoy journal), which fails on the
parent. Fix line 118 to read the fixture explicitly (`readAttention(dir, { env: { ORBIT_MORSE_DIR: dir } })` or an
env without the three variables), and check the rest of the file for any other default-env reader. Do not change
lib/morse.

## Root cause (recorded)

The withdrawal case called `readAttention(dir)` with no options, so `readMorse` defaulted `env = process.env` and `morseDir` resolved `env.ORBIT_MORSE_DIR` instead of the fixture folder `dir`. In an enrolled session that env var points at the live dispatch journal, so the "fresh read of the journal" assertion read the decoy journal (one open question) instead of the fixture's cancelled entry, yielding 1 question instead of 0. Confirmed by reproducing: 6 pass / 1 fail with ORBIT_MORSE_DIR on a decoy, 7 pass with the three variables unset. Fix: pass `{ env: { ORBIT_MORSE_DIR: dir } }` at that call so the reader uses the fixture folder, matching the file's other readAttention calls. Runtime precedence (ORBIT_MORSE_DIR overrides the project folder) is intended and unchanged.
