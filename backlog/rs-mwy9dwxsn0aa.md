---
id: RS-MWY9DWXSN0AA
title: Find out whether codex-cli 0.171.0 still persists project trust, and decide the trust guard's future
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
unblock: { kind: decision, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROVIDERS.md's `Codex project trust` row states what codex-cli 0.171.0 does with project trust under Orbit's writable launch flags (persists it to `$CODEX_HOME/config.toml`, persists it elsewhere under `CODEX_HOME`, or persists nothing), and its version column names 0.171.0 (keeping 0.166.0 for the older behaviour if it differs). lib/codex-trust.mjs's header comment, which today says only what 0.166.0 does, names the 0.171.0 observation too (a comment change only; the guard's code is BF-MWITONUOGFG9's)."
    check:
      command: "grep -E '^\\| Codex project trust .*0\\.171\\.0' docs/PROVIDERS.md && grep -q '0\\.171\\.0' lib/codex-trust.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-routing-probes.md has a dated section for the 0.171.0 probe with a line starting `Trust observation (codex-cli 0.171.0): `, the runnable commands that reproduce it, and one result per launch form in the probe matrix below: the config.toml diff and any other file under the scratch CODEX_HOME whose content or name changed and names the project directory. The check proves only that the section and line exist; their substance is reviewed in the pull request."
    check:
      command: "grep -qE '^Trust observation \\(codex-cli 0\\.171\\.0\\): ' docs/research/model-routing-probes.md && grep -q 'danger-full-access' docs/research/model-routing-probes.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "This task's body records the decision, on its own line starting `Trust guard decision (codex-cli 0.171.0): ` followed by keep, retarget or retire and the reason, and the same decision as a one-line yolo agent decision with two rejected alternatives. Keep: the guard stays as is because older clients still write trust and a restore with nothing to reverse is a no-op. Retarget: name the file and entry 0.171.0 writes instead. Retire: say what removes the guard and its callers (chain/codex-agent.mjs:16, ops/dispatch_headless.mjs:71) and from which minimum client version. The change to the guard and to tests/codex-trust-write.test.mjs is BF-MWITONUOGFG9's and follows this decision."
    check:
      command: "grep -qE '^Trust guard decision \\(codex-cli 0\\.171\\.0\\): (keep|retarget|retire)\\b' backlog/rs-mwy9dwxsn0aa.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/codex-trust.mjs }
    - { kind: path, ref: tests/codex-trust-write.test.mjs }
  outputs:
    - { kind: path, ref: docs/PROVIDERS.md, ac: [AC1] }
    - { kind: path, ref: docs/research/model-routing-probes.md, ac: [AC2] }
    - { kind: path, ref: backlog/rs-mwy9dwxsn0aa.md, ac: [AC3] }
  effects:
    writes: [docs/PROVIDERS.md, docs/research/model-routing-probes.md, lib/codex-trust.mjs, backlog/rs-mwy9dwxsn0aa.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a21aa8-88e7-71d0-b2b0-ea172321ccd3, usage: { input: 62292, cache_read: 1408384, output: 8884 }, context_pct: 31.7 }
---

Orbit reverses the project trust Codex writes on a writable launch: lib/codex-trust.mjs (`trustSnapshot`,
`restoreTrust`) snapshots the launch directory's `[projects."<dir>"]` table in `$CODEX_HOME/config.toml` before a
BATCH unit (chain/codex-agent.mjs:16) or a headless dispatch (ops/dispatch_headless.mjs:71) starts Codex, and removes
what the launch added when it exits. The guard rests on one observation, codex-cli 0.166.0 persisting
`trust_level = "trusted"` under any writable sandbox, even with `--ignore-user-config` and over an explicit
`untrusted` entry (docs/research/model-routing-probes.md, V-X06 in the v2 result; docs/PROVIDERS.md's `Codex project
trust` row, checked against 0.166.0).

The installed client here is now `/opt/homebrew/bin/codex`, `codex-cli 0.171.0`, and the guard's live test no longer
holds. tests/codex-trust-write.test.mjs `fixture-client: the installed Codex persists trust and the guard reverses it`
(line 105) runs the real codex against a loopback fixture model server under a scratch HOME and CODEX_HOME, then asserts
(line 126) that config.toml changed. On 2026-11-27 it fails: `AssertionError: the installed client persisted trust`,
the config byte-identical to the operator fixture. CI has no codex, so the case is skipped there
(`skip: installed ? false : 'no installed codex'`) and nothing else catches it. The test's own comment says a client
that no longer persists trust refutes it, and then the guard has nothing to do. Find out which, record it with its
version, and decide.

Overlap: BF-MWITONUOGFG9 (TODO, minted 2026-11-16 on 0.169.0, seen again on 0.170.0 and 0.171.0) owns making that case
pass again and changing lib/codex-trust.mjs and the test to match the client. This task is trimmed to the probe, the
recorded observation and the decision that task acts on; it changes no code beyond the guard's header comment. If
BF-MWITONUOGFG9 lands first with its own observation, check that observation against the full matrix below and record
the result here.

## Probe

Scratch HOME and CODEX_HOME, a fresh `git init` project directory, and the loopback fixture Responses server from the
fixture-client case (`model_provider="fixture"`, `request_max_retries=0`), so no paid model call and no credential is
used; `codex --version` recorded with the result. Seed config.toml with the test's operator fixture, and separately
with an explicit `trust_level = "untrusted"` entry for the project. Snapshot the whole CODEX_HOME (file list and
hashes) before and after each launch. Run each launch form Orbit uses, with and without `--ignore-user-config`:

- `-s danger-full-access -c approval_policy="never"` (BATCH units, chain/codex-agent.mjs:48)
- `--dangerously-bypass-approvals-and-sandbox` (headless dispatch with yolo flags, ops/dispatch_headless.mjs)
- `--sandbox workspace-write -c approval_policy="never"` with the offline config (routed headless dispatch,
  ops/dispatch_headless.mjs:146) and `-s workspace-write` (routed managed children, lib/router/managed-child.mjs:136)
- `-s read-only` as the control, expected to write nothing

For each, record whether config.toml changed and how, and every other file under CODEX_HOME that was created or changed
and names the project directory (for example a state database or a per-project file). If trust moved rather than
disappeared, say whether docs/ROUTER-ADOPTING.md's step for missing trust still holds; requalifying the Router's Codex
hook boundary is not in this task.

Leave out: changing the codex version Orbit pins or expects, any real model call, and changing the guard's code or the
fixture-client test (BF-MWITONUOGFG9).

## Decision

Trust guard decision (codex-cli 0.171.0): keep the config.toml guard. Codex 0.166.0 writes project trust on writable launches. On 0.171.0 the table stays byte-identical and the restore is a no-op.

Agent decision (2026-11-27, yolo): keep the existing trust guard. Why: it reverses the observed 0.166.0 trust grant and performs no write on 0.171.0. Alternatives: retarget it to the state database (rejected: the thread records its working directory and the project tables are empty); retire it (rejected: 0.166.0 launches would retain a trust grant the operator never made).

BF-MWITONUOGFG9 owns the installed-client test change. It can check that a missing or explicitly untrusted entry survives a 0.171.0 launch and restore, and retain the stub coverage of the 0.166.0 write and reversal.
