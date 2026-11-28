---
id: BF-MWXKY7Q30N92
title: Stop REFRESH failing with ENOBUFS when the backlog CLI's --json answer passes 1 MiB
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: on a fixture project whose backlog CLI answers `list --json` with more than 1,048,576 bytes (the test asserts the answer's size), `node ops/backlog_refresh.mjs --summary` exits 0 and prints the piles. The named test 'BF-MWXKY7Q30N92: --summary reads a list --json answer larger than 1 MiB' in tests/backlog-refresh.test.mjs covers it, and fails on the parent commit with `spawnSync <cli> ENOBUFS`."
    check:
      command: "grep -q 'BF-MWXKY7Q30N92: --summary reads a list --json answer larger than 1 MiB' tests/backlog-refresh.test.mjs && node --test --test-name-pattern='BF-MWXKY7Q30N92: --summary reads' tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Every backlog CLI call REFRESH makes through `cli()` in ops/backlog_refresh.mjs takes an answer of any size, not only the scan's two: on a fixture CLI whose every answer exceeds 1,048,576 bytes (`list --json`, `blockers --json`, `done <id> --json`, `status <id> TODO --json` and `lint`), a pre-answered pick closes and unblocks its rows and exits 0. The named test 'BF-MWXKY7Q30N92: an apply reads every backlog CLI answer larger than 1 MiB' in tests/backlog-refresh.test.mjs covers it, and fails on the parent commit."
    check:
      command: "grep -q 'BF-MWXKY7Q30N92: an apply reads every backlog CLI answer larger than 1 MiB' tests/backlog-refresh.test.mjs && node --test --test-name-pattern='BF-MWXKY7Q30N92: an apply reads' tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "A backlog CLI that really fails still reports its own reason. The named test 'BF-MWXKY7Q30N92: a backlog CLI that fails still reports its own reason' in tests/backlog-refresh.test.mjs asserts that REFRESH exits 1 and its message names the command (`bin/backlog list --json`) and the CLI's reason in three cases: the CLI exits non-zero with its reason on stderr; it exits non-zero with that reason after printing more than 1,048,576 bytes (ENOBUFS on the parent commit); it exits 0 answering `{ \"ok\": false, \"error\": \"...\" }`."
    check:
      command: "grep -q 'BF-MWXKY7Q30N92: a backlog CLI that fails still reports its own reason' tests/backlog-refresh.test.mjs && node --test --test-name-pattern='BF-MWXKY7Q30N92: a backlog CLI that fails' tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: tests/backlog-refresh.test.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: doc, ref: "docs/CONFIG.md#the-backlog-cli-contract" }
  outputs:
    - { kind: interface, ref: "backlog_refresh.mjs --summary: reads a list --json answer of any size", ac: [AC1] }
    - { kind: interface, ref: "backlog_refresh.mjs cli(): every backlog CLI answer of any size", ac: [AC2] }
    - { kind: interface, ref: "backlog_refresh.mjs cli(): a failing CLI's own reason in the error", ac: [AC3] }
  effects:
    writes: [ops/backlog_refresh.mjs, tests/backlog-refresh.test.mjs, backlog/bf-mwxky7q30n92.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a21810-4d5b-7332-9d21-99e14f926ab3, usage: { input: 62042, cache_read: 1857664, output: 6568 }, context_pct: 30.6 }
---

REFRESH cannot read a ledger whose `list --json` answer is larger than 1 MiB. `cli()` in ops/backlog_refresh.mjs runs
the project's backlog CLI with `spawnSync` and a piped stdout, so Node's default `maxBuffer` of 1,048,576 bytes caps
the answer, and a larger one ends the read with ENOBUFS. Both `--summary` and a full REFRESH scan first, so both stop
before doing anything. Orbit's own backlog passed the cap as it grew, and any adopter whose open tasks serialise past
1 MiB hits the same wall. Read the CLI's answers without a size cap, as the other two ledger readers already do.

## Evidence

Reproduced twice on origin/main (5923e25a), Node v26.10.0, 2026-11-27, from a fresh worktree:

```
$ node ops/backlog_refresh.mjs --summary
refresh: ops/backlog_cli.mjs list --json: spawnSync <main checkout>/ops/backlog_cli.mjs ENOBUFS
$ echo $?
1
$ node ops/backlog_cli.mjs list --json | wc -c
1208597
$ node ops/backlog_cli.mjs blockers --json | wc -c
5034
```

The `list --json` answer was 164 rows, about 7,369 bytes a row: `summary` 746,567 bytes, `acceptance_criteria` 316,477,
`spec` 34,988. The day it first passed 1,048,576 bytes was not pinned; DO-MWXJLF7QVFTQ's body records the same failure
at its mint (2026-11-26).

Read in the code:

- ops/backlog_refresh.mjs:130 `const run = (cmd, args, cwd, opts = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', ...opts })`:
  no `maxBuffer`, so the default applies to a piped stdout.
- :144-150 `cli(checkout, backlog, ...args)` runs `join(checkout, backlog.cli)` through `run`, throws
  `<cli> <args>: <reason(r)>` on a spawn error or a non-zero exit, and for `--json` parses stdout and throws the
  answer's `error` when `ok` is false. `reason` (lib/child-reason.mjs) gives the spawn error first, which is why the
  message is the ENOBUFS line and not anything the CLI said.
- :174-176 `scan()` calls `cli(checkout, backlog, 'list', '--json')` then `'blockers', '--json'`.
- :524 `--summary` and :527 the full run both call `scan(p.main, p.backlog)` first.
- The other `cli()` calls are in the apply: :417 `done <id> --json` or `status <id> TODO --json`, :436 and :452 `lint`.

Root-cause hypothesis: the 1 MiB default `maxBuffer` on `cli()`'s piped stdout. Confirmed at mint on a scratch copy
of the tree (not committed): with the fixture CLI in tests/backlog-refresh.test.mjs padded so every answer exceeds
1 MiB, the existing `--summary` and pre-answered-pick tests both failed with the ENOBUFS line above, and both passed
once `cli()`'s read was no longer capped at 1 MiB. Record your own confirmation here when you fix it.

On parent `2f86f7a7`, `node --test --test-name-pattern='BF-MWXKY7Q30N92:' tests/backlog-refresh.test.mjs`
failed in both summary and apply at `bin/backlog list --json` with `spawnSync <cli> ENOBUFS`. The oversized
failure also reported ENOBUFS in place of the fixture's `ledger unavailable`. Ordinary stderr and JSON refusals passed.
My hypothesis is that the stdout pipe at ops/backlog_refresh.mjs:145 exhausts the default synchronous child
buffer. Redirecting only the CLI's stdout to a file should make the same three tests pass. A persistent ENOBUFS
with that change would refute this explanation.

Confirmed on the same fixture after changing `cli()` to pass a file descriptor for stdout. All three criterion
commands passed. Apply measured each of its five verbs above 1,048,576 bytes and committed both requested
status changes. REFRESH now reports `ledger unavailable` even after oversized stdout, and preserves the
JSON refusal. Closing the descriptor and removing the private directory in finally blocks covers errors too.

Agent decision (2026-11-27, yolo): Capture stdout in a private temporary file per backlog CLI invocation. Why: This reuses the ledger readers’ file-descriptor pattern and keeps existing error precedence. Alternatives: raise maxBuffer (rejected: any finite value reinstates the failure on larger ledgers); make the scan and apply asynchronous (rejected: the synchronous file-backed reader fits their existing interfaces).

## What to do

Make every `cli()` read in ops/backlog_refresh.mjs succeed whatever the size of the answer, and keep a CLI's own
reason in the error when it really fails (a non-zero exit with stderr, or `{ "ok": false, "error": ... }`).

The pattern to follow is the one the other ledger readers use: they send the CLI's stdout to a file descriptor and
read the file, so the size has no cap.

- lib/morse/schedule.mjs:99-113 `cliRows()`: `openSync` at :104, `spawnSync(..., { stdio: ['ignore', fd, 'pipe'] })`
  at :106, then the answer is read from the file and the CLI's reason taken from the answer or stderr.
- ops/backlog_view.mjs:124-146 `query()`: `openSync` at :127, `spawn(..., { stdio: ['ignore', fd, 'ignore'] })` at :129.

A larger `maxBuffer` moves the cap; it does not remove it. The implementation is otherwise yours to choose.

## Tests that prove it

All three named cases go in tests/backlog-refresh.test.mjs, next to `--summary prints the piles of the main checkout
as the pane text` and the pre-answered pick case, on its `project(t)` fixture, whose `bin/backlog` is a shell wrapper
around ops/backlog_cli.mjs. Run each against the parent commit once and record the observed failure in the pull
request body.

- AC1 and AC2 need a fixture CLI whose answers exceed 1,048,576 bytes; assert the size in the test, so the fixture
  cannot shrink below the cap unnoticed. One shape that worked at mint: the wrapper runs the real CLI, keeps its exit
  status, then prints 1,100,000 spaces (`head -c 1100000 /dev/zero | tr '\0' ' '`), which a JSON parser reads as
  trailing whitespace; that pads every verb at once. A fixture task whose title or body is over 1 MiB is another, for
  `list --json` alone.
- AC3 is the failure mode: a fixture CLI that exits non-zero with a reason on stderr, the same after more than 1 MiB
  of stdout, and one that exits 0 answering `ok: false`. REFRESH must refuse with the command and that reason, not
  carry on and not report ENOBUFS.

## Out of scope

- `failedCheck`'s criterion-check spawn (ops/backlog_refresh.mjs:261) is BF-MWAO0YH8QP8H's: the same class in the same
  file, but it drops one row where this stops REFRESH outright. BF-MWAO0YH8QP8H depends on this task so the two are
  not run at once on one file; leave its lines alone.
- A repository-wide audit of every `spawnSync` without `maxBuffer`.
- `run`'s other callers in the file (`git`, `gh`, `zsh`, `npm`).

## Notes for whoever picks this up

- An unpushed local branch in the dev copy where this was minted, `fix/refresh-backlog-buffer` (f133962e, 2026-11-19,
  no pull request), raises `cli()`'s `maxBuffer` to 64 MiB and pads a fixture task's title to 1 MiB in the `--summary`
  test. It may not exist where you work. It moves the cap, so treat it as an earlier attempt to read, not as the fix.
- Other readers of the backlog CLI's answers seen while reading; list any you confirm as found work, and do not widen
  this task for them:
  - ops/aristotle_listening.mjs:13 reads `show <id> --json` with `maxBuffer: 65536` and skips the task silently when
    the spawn fails. One open task's answer already exceeds that: `show T-MVVZKNIS2F01 --json` printed 145,158 bytes.
  - ops/aristotle_brake.mjs:123 reads `show <id> --json` with `maxBuffer: 1 << 20`; ops/backlog_view.mjs:696
    (`showFallback`) reads `show <id>` text through the default buffer. One task would have to pass 1 MiB alone.
  - ops/router.mjs:122 (`backlogAnswer`, 256 MiB) and ops/acceptance_evidence.mjs:388 (16 MiB) are capped, far from
    any ledger seen. ops/agents.zsh reads `list --json` through a shell substitution, which has no cap.
