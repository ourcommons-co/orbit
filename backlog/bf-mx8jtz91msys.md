---
id: BF-MX8JTZ91MSYS
title: Unwrap { ok, data } envelopes in readCustomBacklog and reconcile closed custom-backlog initiatives in summarizeDrains
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f90-0b6b-7d62-8fe5-b4ff2f4304eb, usage: { input: 50694, cache_read: 697600, output: 5781 }, context_pct: 13.8 }
---

Resolves GitHub Issues #108 and #109 (include `Closes #108` and `Closes #109` in the pull request body so merging auto-closes both).

1. `#108`: In `lib/pm-snapshot.mjs` (`readCustomBacklog`, lines 105-116), `runCli(["list", "--json"])` returns raw `JSON.parse(r.stdout)` as `open`, so an adopter custom backlog CLI that returns `{ ok: true, data: [...] }` causes `custom.open.filter is not a function` at line 271 (`backlog.unavailable`). Unwrap `{ data: [...] }` envelopes consistently across `list` (and `list --all --json` when supported, falling back cleanly to `list --json`), `blockers`, and `unblockers`, defaulting non-array payloads safely or surfacing explicit `ok: false` errors cleanly.
2. `#109`: `BF-MX5UB2ZXDR6G` wired `drainState(d, { byId })` into `summarizeDrains()` for built-in backlogs, but for custom backlogs `all` only held open rows (or threw on envelope CLIs), leaving ended drains whose custom-backlog initiative closed/archived stuck as `ended-incomplete`. Populate `all` with closed/archived custom-backlog rows when the custom CLI returns them (or via `show <initiative> --json` fallback for ended drains whose initiative is absent from `open`) so closed/archived custom-backlog initiatives also resolve cleanly as `complete` while genuinely open incomplete initiatives stay flagged.

Add named regressions for both `#108` and `#109` in `tests/pm-snapshot.test.mjs`.

## Investigation

Before changing runtime code, `node --test --test-name-pattern='#108|#109' tests/pm-snapshot.test.mjs` failed all three named regressions on the parent implementation: #108 surfaced `custom.open.filter is not a function`, malformed payloads produced no open count, and #109 retained EN-CLOSED despite its DONE row being available via list --all.

Root-cause hypothesis: readCustomBacklog returns the raw parsed list object (lib/pm-snapshot.mjs:114-119), and assigns only open rows to all; collectPmSnapshot then filters the object at line 271 and builds the drain lookup from incomplete rows at line 275. Normalizing the responses and supplying closed rows should make both regressions pass; continued failures would refute this hypothesis. drainState also checks DONE/WONTFIX only, so summarizeDrains must recognize archived initiative rows.

Agent decision (2026-12-04, yolo): Keep the open-list query authoritative, probe list --all optionally, and use show only for missing ended-drain initiatives. Why: preserves custom CLI compatibility and bounds fallback reads. Alternatives: require list --all support (rejected: breaks existing custom CLIs); query every task with show (rejected: unnecessary processes and latency).

## Resolution and validation

The hypothesis is confirmed: response normalization removes the filter failure; list --all and bounded show fallback fill the initiative lookup, and archived initiative rows are treated as complete in the PM summary. Open or unknown initiatives remain flagged. The three original regressions fail before the runtime fix and pass afterward. The added built-in regression covers DONE, WONTFIX and an archived TODO initiative. `node --test tests/pm-snapshot.test.mjs`: 11/11 pass; the AC1 grep also passes. AC2 remains conditional on final-head CI; no local full suite was run.

Sibling search covered nearby PM CLI readers and drain reconciliation. ops/pm_mint.mjs already unwraps data envelopes. Found work T-MX8K2EA8V11K records the shared HOME drain judge ignoring archived initiatives (a direct drainState call with an archived TODO initiative and one pending leftover returns ended). This task fixes PM only and keeps that shared change separate. No durable procedure change is needed; regressions preserve the invariants.
