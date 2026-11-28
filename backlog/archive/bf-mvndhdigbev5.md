---
id: BF-MVNDHDIGBEV5
title: Keep the installed runtime running when a merged change adds a config key it does not know yet
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an installed copy whose `validate` does not know a top-level key that the main checkout's `.orbit/config.json` holds (the 2026-10-24 case: `projectMap` added by #687 while `~/orbit` was at 03f375c), `loadProject` used by the runtime (`orbit chain program status|next`, `orbit chain start`, the program waiter's wake) returns the resolved config and reports the unknown key as a warning on stderr naming the key and saying an `orbit update` is likely due, instead of throwing. A named test in tests/config.test.mjs builds a fixture config with an extra top-level key, loads it through `loadProject`, and asserts the result resolves and the warning names the key; it fails on the parent commit (which throws `<key>: unknown key`)."
    check:
      command: node --test tests/config.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Strictness stays where it catches mistakes: `orbit config check` (and `validate` called directly) still reports an unknown top-level key as an error with a nonzero exit, so a misspelt key in a project's config is still refused before it lands; tests/config.test.mjs's existing `colour: unknown key` case passes unchanged. Every other validation error (a bad type, a missing required key, an unknown nested key such as `ci.foo` or `paths.foo`) still throws from `loadProject`. A test proves a misspelt nested key still throws and a malformed value of a known key still throws."
    check:
      command: node --test tests/config.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "A test drives `orbit chain program status <id> --json` (or the waiter's wake path in chain/program-runtime.mjs) against a fixture project whose config has an extra top-level key, and asserts it exits 0 with its normal JSON and the warning on stderr, so a fired waiter no longer logs `waiter-wake-failed` for this cause."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 6, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 814, cost_usd: 6.08, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

**What happened.** Program 2026-10-23-1's stage `project-map` unit 3 (NF-MV8S9JXFTIHN, PR #687, merged 2026-10-24)
added a `projectMap` key to Orbit's own `.orbit/config.json` and taught the dev copy's `validate` about it. The
installed copy (`~/orbit`, then at 03f375c, 240 commits behind) did not know the key, and `loadProject`
(plugin/lib/config.mjs:403-412) throws on any `validate` error, including `unknown key` (config.mjs:110). From
2026-10-24T20:04Z every installed `orbit chain` command failed with `<main checkout>/.orbit/config.json: projectMap:
unknown key (docs/CONFIG.md lists them)`: the supervisor stopped with `launch-failed` before unit 6, `program status`
and `next` refused, and the program's waiter fired every 15 seconds and logged about 2,400 `waiter-wake-failed`
health lines in eight hours. Nothing moved until the operator authorised `orbit update` on 2026-10-25, after which
the program resumed at once.

**Why it is a defect, not an update reminder.** Orbit's rule is that runtime changes reach the installed copy only
between programs, through the operator's `orbit update` (AGENTS.md, "Two copies"; every program file's "Operator
update points"). A config key is data the main checkout receives the moment a unit merges, so any unit that adds
one breaks the running program's own runtime mid-program. The installed copy reading a key it does not use is
harmless: it cannot act on what it does not know. Refusing is right for `orbit config check`, where a misspelt key
should not land; it is wrong for the runtime loading a config a newer Orbit wrote.

**Root-cause hypothesis.** `loadProject` treats `validate`'s unknown-top-level-key error like any other error and
throws. Confirm with the AC1 test against the parent commit. Refute if the throw comes from another path (for
example `resolveConfig` or a reader of the new key).

**Fix shape (recommended, the implementer confirms).** Split `validate`'s result into errors and warnings, or give
`loadProject` an option the runtime callers use, so an unknown *top-level* key is a warning there and an error in
`orbit config check`. Unknown nested keys stay errors (they are inside a block this Orbit does read, so a typo
there changes behaviour). The warning names the key and says the installed Orbit is likely older than the config.

**Siblings to list as found work, not to fix here:** the waiter's retry on `waiter-wake-failed` ran 2,400 times at
15-second spacing with `count` climbing and no cap or back-off (chain/program-runtime.mjs, the playbook's handling
of that code); a plan-time rule that a unit adding a config key says so in its pull request's first paragraph.

## Tests that prove it

- The reported input as its own named case in tests/config.test.mjs: a fixture config with an extra top-level key
  loaded through `loadProject`, resolving with a warning (red on the parent commit, which throws).
- A failure mode: an unknown nested key and a wrong type of a known key still throw from `loadProject`, and
  `validate` still lists the unknown top-level key, so `orbit config check` still refuses it.
- The runtime path: `orbit chain program status --json` on a fixture project with the extra key exits 0.

Agent decision (2026-10-25, yolo): warn on an unknown top-level key in the runtime's load, keep it an error in `orbit config check`. Why: the installed copy cannot act on a key it does not know, so reading past it is safe, while the check is where a misspelling should be caught before it lands. Alternatives: forbid units from adding config keys mid-program (rejected: it blocks legitimate features and moves the failure to planning); have the runtime read config from its own checkout instead of the main checkout (rejected: the project's config is the main checkout's, and the installed copy's tree has no project config).

## Cause and fix (2026-10-27, run 2026-10-27-1-chain-fixes-0-1 unit 6)

Confirmed: `loadProject` (plugin/lib/config.mjs) threw on every `validate` problem, the unknown top-level key
included. On the parent commit 06a19691, the AC1 and AC3 tests failed with `futureFeature: unknown key (docs/CONFIG.md
lists them)`: from `loadProject`, from `orbit chain program status --json` (exit 1) and from `orbit config get`.
Fix: `unknownKeys(config)` names the top-level keys this Orbit does not read. When they are the only problems,
`loadProject` warns (`warn`, by default once per message on stderr: `<file>: ignoring <keys>, unknown to this Orbit,
which is likely older than the config: an orbit update is likely due`) and resolves. Any other problem still throws
with the full list. `validate`, and so `orbit config check`, still report the key as an error.

The shell layer's `_orbit_load` (ops/agents.zsh) captured `config.mjs env` with `2>&1` and evaluated the result. The
warning would have run as shell code, and the key name comes from the repository's config file. It now evaluates
stdout only, and stderr reaches the terminal. Test: 'BF-MVNDHDIGBEV5: the shell layer loads past the key and never
evaluates the warning'. A key named `$(touch PWNED)` creates nothing, and on the old loader the test fails with
`(eval):1: command not found: orbit:`.

Siblings: the waiter's unbounded retry is T-MVNDEFOWDIRF, closed in unit 5 of the same run (PR #813).
`autonomy()` (plugin/lib/autonomy.mjs) still turns yolo off on any `validate` problem: found work T-MVQXB6W2QU0J. The
plan-time rule about a unit that adds a config key is recorded as a discovery in the run's cursor, not minted.

Agent decision (2026-10-27, yolo): filter the unknown top-level keys out in `loadProject`, with a `warn` option that defaults to once per message on stderr; leave `validate`'s output as it was. Why: `validate` is the one strict list that `orbit config check`, adopt and the yolo switch read, so they keep refusing, and only the runtime load relaxes. Alternatives: split `validate` into errors and warnings (rejected: five callers would change shape for one runtime caller); a `strict` option on `loadProject` that runtime callers pass (rejected: every runtime caller would have to opt in, and the default would stay the one that breaks).
Agent decision (2026-10-27, yolo): record the plan-time config-key rule as a discovery for /unblock, not a mint. Why: once the runtime reads past the key, a new key costs an update notice, not a stopped program, so whether a rule is still worth having is the operator's call. Alternatives: mint it now (rejected: it spends a program mint slot on work this fix mostly removes); drop it (rejected: the task asked for it to be listed).
