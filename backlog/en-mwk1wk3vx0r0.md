---
id: EN-MWK1WK3VX0R0
title: "Morse: orbit morse probe qualifies Codex app-server capture, answer, pause, notice and wake"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MWK1WISW1QQ3
  - EN-MWK1WJSTM602
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit morse probe codex <capability>` runs a scratch app-server session on the installed client and records the qualification only on a match: capture, a user-input request arrives; answer, the response is accepted, the request resolves and the final message carries the chosen label; pause, interrupt then completed, child exit and no cwd holder; notice and wake, an injected turn quotes the message id. The test 'the codex probes record only what they observed' in tests/morse-probe.test.mjs drives each over a fixture server, with a mismatch case for each."
    check:
      command: "grep -q 'the codex probes record only what they observed' tests/morse-probe.test.mjs && node --test tests/morse-probe.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's Codex section lists the Codex probes and what each observes, and no longer calls the mode documented-only once probed."
    check:
      command: "grep -q 'orbit morse probe codex' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: lib/morse/codex-client.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse probe codex", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC2] }
  effects:
    writes: ["lib/morse/probe.mjs", "docs/MORSE.md", "tests/morse-probe.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.363023, session: 36b9433a-9ddd-4980-b18a-278a4de51509, usage: { input: 86, cache_creation: 161018, cache_read: 5481176, output: 48915 }, context_pct: 17.5 }
---

The Codex half of `orbit morse probe`. Until these probes pass on the installed client, `morse.codex` stays `exec` in every project and Codex stays out of transfers.

## Agent decisions

- Agent decision (2026-11-18, yolo): the Codex probes drive `codex app-server` with a small JSON-RPC client of their own in lib/morse/probe.mjs, logging every wire line to the probe folder, rather than through runManagedSession. Why: a probe qualifies what the client does; the managed session routes requests through an enrolled Morse journal and its answer gate, so its verdict would depend on Morse as well as the client. Alternatives: runManagedSession over a scratch Morse store (rejected: needs an enrollment and grant, and its bridge withholds answers until answering is already qualified); recording the probe by hand with `orbit morse qualify` (rejected: typed evidence is what this task replaces).
- Agent decision (2026-11-18, yolo): the test drives capture, answer, notice and wake through `orbit morse probe codex` and pause through `runProbe` with `writers` standing in for lsof, reporting the fixture child by its real pid while it lives. Why: no test in the suite depends on lsof being on the CI runners, and the stand-in still fails a check made before the child exits. Alternatives: pause through the CLI with real lsof (rejected: a runner dependency nothing else takes); a test-only CLI flag for the writer check (rejected: a command surface for tests alone).
- Agent decision (2026-11-18, yolo): `orbit morse probe codex <capability>` defaults to the app-server mode, from a per-harness modes list in PROBED (lib/morse/capabilities.mjs), so `probeCommand` names `orbit morse probe codex answer` without `--mode`. Why: app-server is the only Codex mode with documented rows, and the criterion names the command without a mode. Alternatives: require `--mode app-server` (rejected: the criterion's command would refuse); a codex literal in ops/morse.mjs (rejected: harness branches read the registry, not the name).
