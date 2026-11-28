---
id: T-MWX793HHP68E
title: Refuse orbit drain --provider antigravity and label agy sessions as Antigravity in BACKLOG
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "orbit drain <EN-id> --provider antigravity is refused when its arguments are parsed, exit 2, naming why (Antigravity runs only a pinned Gemini profile, and a drain carries none), before any tick or dispatch; claude, codex and mirror are still accepted. Before the fix, ops/drain.mjs validated against dispatch_headless.mjs PROVIDERS, which includes antigravity, so each task's dispatch was refused at the CLI and ended dispatch_refused. The case 'drain refuses antigravity as its provider' in tests/drain.test.mjs covers it."
    check:
      command: "grep -q 'drain refuses antigravity as its provider' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "BACKLOG's hand-out and guard phrase (ops/backlog_view.mjs agentPhrase) names an agy session 'Antigravity (pid N)', from the harness registry's title, where it read 'Claude (pid N)'; Claude, Codex and Mirror keep their names. The case 'agentPhrase names every harness by its registry title' in tests/ops-backlog.test.mjs covers it."
    check:
      command: "grep -q 'agentPhrase names every harness by its registry title' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
  outputs:
    - { kind: interface, ref: ops/drain.mjs provider validation, ac: [AC1] }
    - { kind: interface, ref: ops/backlog_view.mjs agentPhrase, ac: [AC2] }
  effects:
    writes: [ops/drain.mjs, ops/backlog_view.mjs, tests/drain.test.mjs, tests/ops-backlog.test.mjs]
    changes: [cli-surface, ops-view]
  capabilities: { required: [node-tests], tier_hint: cheap }
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a217cc-22cc-7820-bd04-ab7798ba6391, usage: { input: 64308, cache_read: 2009472, output: 6211 }, context_pct: 31.2 }
---

Two loose ends from PR #1526's review (NF-MWWRKC0OCHUR, deferred minors, 2026-11-26), both where a new harness id
reaches code that still names the old three:

- `orbit drain --provider antigravity` is accepted: ops/drain.mjs validates its provider against
  `PROVIDERS` from ops/dispatch_headless.mjs, which now includes `antigravity`. A drain carries no `--profile`, and
  Antigravity runs only a pinned profile, so every task's dispatch is refused at the CLI (exit 2) and ends
  `dispatch_refused`. Nothing runs or spends; the drain just wastes its ticks. Refuse it up front.
- BACKLOG labels an `agy` process "Claude (pid N)": `agentPhrase` in ops/backlog_view.mjs names Codex and Mirror
  and calls every other tool Claude, the unknown-id-reads-as-Claude default the harness registry warns about. The
  hold scan itself counts the session correctly. Use `HARNESSES[tool].title`.

## Reproduction and hypothesis

On parent `4d14b64786f4`, `node --test --test-name-pattern='drain refuses antigravity|agentPhrase names every harness' tests/drain.test.mjs tests/ops-backlog.test.mjs` failed both cases. The drain started, dispatched to the fixture stub and exited 0. The foreground phrase printed `Claude (pid 42)` for tool `antigravity`.

Hypothesis before the fix: the callers use the wrong source for each decision. The drain parser at `ops/drain.mjs:517` accepts the full dispatch list, although its dispatch call at line 1294 supplies no profile and headless launch requires one at `ops/dispatch_headless.mjs:348`. The hold scan already maps `agy` to `antigravity` at `ops/agent_holds.mjs:81`, but `ops/backlog_view.mjs:401` labels every foreground tool except Codex and Mirror as Claude. A parse-time refusal with no drain state or dispatch, and the registry title in the same phrase, would confirm the hypothesis. Either failure persisting would refute it.

Confirmed by rerunning both regressions. The parser now accepts the three drain providers and explains the missing profile before startup. The rejected call exited 2, left the state directory absent and made zero dispatch calls. Looking up the foreground tool's registry title produced the expected phrase for all four harnesses.

Agent decision (2026-11-26, yolo): Give the drain an explicit list of supported providers for validation and usage. Why: each entry can launch without a profile. Alternatives: exclude only Antigravity from the headless list (rejected: future profile-only harnesses would be accepted automatically); reuse the BATCH list (rejected: BATCH support is independent of drain support).
