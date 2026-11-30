---
id: BF-MWITONUOGFG9
title: Requalify the Codex trust guard against codex-cli 0.169.0, which no longer persists directory trust where the test expects
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [RS-MWY9DWXSN0AA]
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "On a machine with codex-cli 0.169.0 installed, 'fixture-client: the installed Codex persists trust and the guard reverses it' in tests/codex-trust-write.test.mjs passes again: either Codex still persists trust somewhere the guard reads (and lib/codex-trust.mjs follows it there), or the test and guard are changed to match the new client, with the observed behaviour recorded in this task. CI has no Codex, so the case stays skipped there."
    check: { command: "node --test tests/codex-trust-write.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/codex-trust.mjs }
    - { kind: path, ref: tests/codex-trust-write.test.mjs }
  outputs:
    - { kind: path, ref: lib/codex-trust.mjs, ac: [AC1] }
  effects:
    writes: [lib/codex-trust.mjs, tests/codex-trust-write.test.mjs]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22c89-bae2-71d1-8d42-49c855ccc82f, usage: { input: 40001, cache_read: 400640, output: 1122 }, context_pct: 12.5 }
---

## Review note (2026-11-27, checked at the head after #1584)

Routing fields only. The spec had no capabilities and said `complexity: small`. The work is to requalify a guard
against a newer Codex CLI, which means finding where that version now keeps directory trust: not something a
cheap worker proves offline. It is now `complexity: ordinary` with `node-tests` and a standard tier hint.

Its check fails today: the existing test is red against the installed CLI, which is the defect.

Found on 2026-11-16 while testing T-MWIJUJ0841W7. On this machine, with codex-cli 0.169.0 installed (it was 0.167.0
when the Router's Codex boundary was last qualified), the case fails on unchanged main: the installed client left
`~/.codex/config.toml` without the `[projects."<dir>"]` trust entry the test expects it to write. The assertion is
"the installed client persisted trust". The case only runs where Codex is on PATH, so CI never sees it. Find where
0.169.0 records directory trust, if anywhere, and what `restoreTrust`/`trustSnapshot` (lib/codex-trust.mjs, used by
ops/dispatch_headless.mjs) should now guard.

Seen again on codex-cli 0.170.0 (#1423 and #1433, 2026-11-21 and 2026-11-22) and on 0.171.0 (EN-MW33DCECIYFS's pull
request, 2026-11-22): the same assertion and the same unchanged scratch config, with the test and guard unchanged. The
title names the version it was found on. The scope is as minted.

Agent decision (2026-11-27, yolo): this task depends on RS-MWY9DWXSN0AA. Why: that research probes codex-cli 0.171.0 under every launch form Orbit uses and records whether the trust guard is kept, retargeted or retired, and this task acts on that decision; dispatched first, it would rediscover the behaviour and might change a guard the research then retires. Alternatives: leave it independent and let whichever runs first decide (rejected: two agents probing the same client and possibly disagreeing); fold this task into the research (rejected: the research is docs-only, and the guard and test change belongs to a bugfix with its own regression test).


## Reproduction and root cause (2026-11-30)

Parent command: `node --test tests/codex-trust-write.test.mjs` on codex-cli 0.172.0
exited 1: five cases passed and the installed-client case failed at
`tests/codex-trust-write.test.mjs:126` with `the installed client persisted trust`.
The actual and expected config strings were identical; the loopback client exited 0.
This reproduces the originally reported 0.169.0 symptom on the installed successor.

Root-cause hypothesis before changing code: the installed-client test assumes every
writable launch grants trust, while newer clients leave project trust unchanged.
RS-MWY9DWXSN0AA confirms this for all 20 launch/seed combinations on 0.171.0;
its SQLite project tables were empty, so there is no replacement trust store to guard.
Confirmation: successful loopback requests and completed turns with absent and
explicitly untrusted seeds, followed by a byte-identical config and no-op restore.
Refutation: a persistent trust decision elsewhere or a failed/incomplete client turn.

Agent decision (2026-11-30, yolo): keep the existing config.toml guard and qualify both trust-writing and non-writing clients in the installed-client test. Why: the completed dependency recommends keeping protection for older clients, while newer clients need a verified no-op path. Alternatives: retire the guard (rejected: older clients still grant trust); retarget to SQLite (rejected: research found session metadata, not project trust).


## Resolution and validation

The expanded named missing/untrusted installed-client cases were run before the fix
with `node --test --test-name-pattern=fixture-client tests/codex-trust-write.test.mjs`:
exit 1, both failed at the same persisted-trust assertion. This confirms the
hypothesis for both reported inputs before replacing that assertion.

The fix accepts the two observed client contracts: only a project trust grant is
written and the guard reverses it, or the config stays unchanged and restore returns
no changes. Both paths use a real pre-launch trustSnapshot, require an actual
loopback model request and a completed turn, and leave every config byte unchanged
on exit. The guard implementation stays intact per RS-MWY9DWXSN0AA; its comment
now explicitly describes the no-op path. Existing stub tests still prove reversal
of the 0.166.0 write through headless and BATCH callers; missing-file and foreign-key
failure-mode coverage remains intact.

`node --test tests/codex-trust-write.test.mjs`: exit 0, seven passed on codex-cli
0.172.0. Both live launches completed and left trust unchanged. The 0.169.0 binary
is not installed here; this is the same failure observed on that version and the
fix follows the completed 0.171.0 research rather than assuming a version cutoff.

Sibling search: `trustSnapshot`, `restoreTrust` and the persisted-trust assertion
in lib/, chain/, ops/ and tests/ found the two protected callers and this one
obsolete assertion. Neither caller assumes the client writes; no new found work.

Proposed closure is conditional on final-head ci-ok; AC2 stays locally unset and
its CI evidence belongs in the pull request body. No full suite was run locally.
