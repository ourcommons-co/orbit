---
id: BF-MXB9AXUQJPM5
title: Report signal or exit status instead of stdin EPIPE in handoff-save clipboardFailure
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'When a clipboard helper exits non-zero or dies by a signal before draining stdin (so spawnSync returns both r.error.code === "EPIPE" and r.signal or r.status), clipboardFailure in plugin/scripts/handoff-save.mjs reports the signal or exit status instead of "could not run: EPIPE", while still reporting ENOENT, EACCES and ETIMEDOUT accurately; tests/handoff-diagnostics.test.mjs covers the EPIPE+signal and EPIPE+exit regressions and passes.'
    check:
      command: grep -Fq 'EPIPE' tests/handoff-diagnostics.test.mjs && node --test tests/handoff-diagnostics.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: plugin/scripts/handoff-save.mjs
    - kind: path
      ref: tests/handoff-diagnostics.test.mjs
  outputs:
    - kind: path
      ref: plugin/scripts/handoff-save.mjs
      ac: [AC1]
    - kind: path
      ref: tests/handoff-diagnostics.test.mjs
      ac: [AC1]
  effects:
    writes:
      - plugin/scripts/handoff-save.mjs
      - tests/handoff-diagnostics.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: cheap
  consequence: low
  complexity: small
---

Found as a sibling pattern during BF-MXB81JPA1ZLM.

`plugin/scripts/handoff-save.mjs:42` invokes each clipboard helper (`pbcopy`, `wl-copy`, `xclip`) with `spawnSync(cmd, args, { input: text, stdio: ["pipe", "ignore", "ignore"], timeout: CLIPBOARD_TIMEOUT_MS })`. In `clipboardFailure(cmd, r)` (`plugin/scripts/handoff-save.mjs:30-35`), lines 33-34 check `if (r.error)` before `r.signal` and `r.status`:

```js
if (r.error?.code === "ENOENT") return `${cmd} not found`;
if (r.error?.code === "ETIMEDOUT") return `${cmd} timed out after ${CLIPBOARD_TIMEOUT_MS} ms`;
if (r.error) return `${cmd} could not run: ${r.error.code ?? r.error.message}`;
return r.signal ? `${cmd} ended by ${r.signal}` : `${cmd} exited ${r.status}`;
```

When a clipboard helper self-kills or is terminated by a signal (e.g. `SIGKILL`) or exits non-zero (e.g. `xclip` failing without a display) before draining stdin, `spawnSync` sets `r.error.code === 'EPIPE'` alongside `r.signal` or `r.status`. Reproduced locally against `plugin/scripts/handoff-save.mjs` with a fake `pbcopy` running `kill -9 $$` and a 128 KiB stdin handoff: output was `handoff-save: clipboard: not copied (pbcopy could not run: EPIPE; wl-copy not found; xclip not found); the saved file is unaffected` instead of `pbcopy ended by SIGKILL`.

Compare `lib/child-reason.mjs:6` (ignores `EPIPE` when `r.status != null || r.signal != null`) and `lib/router/project-guards.mjs` (`offlineDenials`, fixed in BF-MXB81JPA1ZLM).

## Tests to write
- Add a named test in `tests/handoff-diagnostics.test.mjs` covering a clipboard helper that is killed by `SIGKILL` or exits non-zero without reading a large handoff (triggering stdin `EPIPE`), asserting `ended by SIGKILL` and `exited <n>` rather than `could not run: EPIPE`, while preserving `ENOENT`, `EACCES` and `ETIMEDOUT` failure reporting.
