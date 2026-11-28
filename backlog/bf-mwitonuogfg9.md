---
id: BF-MWITONUOGFG9
title: Requalify the Codex trust guard against codex-cli 0.169.0, which no longer persists directory trust where the test expects
type: BF
status: TODO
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
