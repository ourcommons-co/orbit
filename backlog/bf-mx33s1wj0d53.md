---
id: BF-MX33S1WJ0D53
title: Stage orbit pm critique <EN-id> bundles inside the checkout so ops/socrates.mjs accepts them
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`orbit pm critique <EN-id>` stages its pre-drain Markdown bundle under `<main>/.orbit/pm/critique/` so `ops/socrates.mjs` accepts the path instead of failing with `must be Markdown under the main checkout or ideas folder`, and removes the disposable bundle folder on exit. Proven by the named test 'orbit pm critique <EN-id> stages its bundle inside the checkout so socrates accepts it' in `tests/pm-launch.test.mjs`."
    check:
      command: grep -q 'orbit pm critique <EN-id> stages its bundle inside the checkout so socrates accepts it' tests/pm-launch.test.mjs && node --test --test-name-pattern 'orbit pm critique <EN-id> stages its bundle inside the checkout so socrates accepts it' tests/pm-launch.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: ops/socrates.mjs
    - kind: path
      ref: tests/pm-launch.test.mjs
  outputs:
    - kind: path
      ref: ops/pm.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/pm-launch.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/pm.mjs
      - tests/pm-launch.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

`orbit pm critique <EN-id>` fails unconditionally with `socrates failed: socrates: the file must be Markdown under the main checkout or ideas folder`.

## Root cause

- `ops/pm.mjs` (`runCritique`, lines 163–165) writes the pre-drain initiative bundle to `mkdtempSync(join(tmpdir(), 'orbit-pm-critique-'))`.
- `ops/socrates.mjs` (lines 206–214) requires `--file` to resolve inside either the main checkout (`main`) or `IDEAS_DIR`, so any file under `os.tmpdir()` is rejected with exit 64 before invoking the reviewer.

## What done looks like

- `runCritique` in `ops/pm.mjs` stages the disposable `<EN-id>` pre-drain Markdown bundle under a temporary directory inside `<main>/.orbit/pm/critique/` (gitignored state under the main checkout, created with `mkdirSync(..., { recursive: true })` and `mkdtempSync`), removes that temporary bundle directory in `finally`, and passes the resulting path to `ops/socrates.mjs` so the path check succeeds.
- Verify that the critique output written by `ops/socrates.mjs` (`critiquePath` under `<main>/.orbit/reviews/...`) is preserved after the disposable bundle directory is cleaned up.
- Add a regression test in `tests/pm-launch.test.mjs` proving that `orbit pm critique <EN-id>` passes `ops/socrates.mjs`'s path validation (fails on parent commit with exit 64 / `must be Markdown under`, passes after fix) and cleans up the disposable bundle directory.
