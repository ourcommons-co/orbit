---
id: BF-MX8JTZ91MSYS
title: Unwrap { ok, data } envelopes in readCustomBacklog and reconcile closed custom-backlog initiatives in summarizeDrains
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: readCustomBacklog in lib/pm-snapshot.mjs unwraps { ok, data } array envelopes across list, blockers, and unblockers so collectPmSnapshot populates backlog, initiatives, and nextDispatch without throwing, and summarizeDrains resolves ended drains whose custom-backlog or built-in initiative is DONE/WONTFIX/archived as complete while keeping open incomplete initiatives flagged; named tests in tests/pm-snapshot.test.mjs cover both cases and fail before the fix.
    check:
      command: grep -q "unwraps { ok, data }" tests/pm-snapshot.test.mjs && node --test tests/pm-snapshot.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, and the PR body includes Closes #108 and Closes #109."
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/pm-snapshot.mjs
    - kind: path
      ref: tests/pm-snapshot.test.mjs
  outputs:
    - kind: path
      ref: lib/pm-snapshot.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/pm-snapshot.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/pm-snapshot.mjs
      - tests/pm-snapshot.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Resolves GitHub Issues #108 and #109 (include `Closes #108` and `Closes #109` in the pull request body so merging auto-closes both).

1. `#108`: In `lib/pm-snapshot.mjs` (`readCustomBacklog`, lines 105-116), `runCli(["list", "--json"])` returns raw `JSON.parse(r.stdout)` as `open`, so an adopter custom backlog CLI that returns `{ ok: true, data: [...] }` causes `custom.open.filter is not a function` at line 271 (`backlog.unavailable`). Unwrap `{ data: [...] }` envelopes consistently across `list` (and `list --all --json` when supported, falling back cleanly to `list --json`), `blockers`, and `unblockers`, defaulting non-array payloads safely or surfacing explicit `ok: false` errors cleanly.
2. `#109`: `BF-MX5UB2ZXDR6G` wired `drainState(d, { byId })` into `summarizeDrains()` for built-in backlogs, but for custom backlogs `all` only held open rows (or threw on envelope CLIs), leaving ended drains whose custom-backlog initiative closed/archived stuck as `ended-incomplete`. Populate `all` with closed/archived custom-backlog rows when the custom CLI returns them (or via `show <initiative> --json` fallback for ended drains whose initiative is absent from `open`) so closed/archived custom-backlog initiatives also resolve cleanly as `complete` while genuinely open incomplete initiatives stay flagged.

Add named regressions for both `#108` and `#109` in `tests/pm-snapshot.test.mjs`.
