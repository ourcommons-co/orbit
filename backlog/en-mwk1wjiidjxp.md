---
id: EN-MWK1WJIIDJXP
title: "Morse: headless dispatch can run Codex under app-server, behind morse.codex"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - BF-MWK1WHVLQ2HI
  - RS-MWK1WJ70SVTX
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `morse.codex: app-server` in an enrolled project, `orbit dispatch --headless --provider codex` runs the task through `runManagedTurn`: run folder, final message, receipt and stop handling as for exec, the Router's model applied as thread/start.model and effort as thread/start.config.model_reasoning_effort, and each user-input request recorded as a Morse question and answered while pending. For the probed 0.169.0 client, managed Default mode opts into config.features.default_mode_request_user_input per thread; without that feature, capture/answer remain unsupported and the worker uses orbit morse ask. The fixture includes isBlocking:false and interruption of a pending request. The test 'headless dispatch runs codex under app-server' in tests/dispatch-headless.test.mjs drives it against a fixture server."
    check:
      command: "grep -q 'headless dispatch runs codex under app-server' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "With the key absent or `exec`, the Codex argv and behaviour are unchanged, and `orbit config check` refuses any other value. The Codex bridge answers only where `capability('codex','app-server','answer')` is supported for the recorded version; otherwise the question goes to the operator. The test 'the codex bridge answers only where qualified' in tests/morse-codex.test.mjs covers both."
    check:
      command: "grep -q 'the codex bridge answers only where qualified' tests/morse-codex.test.mjs && node --test tests/morse-codex.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents `morse.codex`, docs/PROVIDERS.md has a row for the app-server launch site with the client version it was read for, and docs/MORSE.md's Codex section says how to turn the mode on."
    check:
      command: "grep -q 'morse.codex' docs/CONFIG.md && grep -q 'app-server' docs/PROVIDERS.md && grep -q 'morse.codex' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: path, ref: lib/morse/codex.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: doc, ref: "docs/research/morse-codex-app-server.md", from: RS-MWK1WJ70SVTX }
  outputs:
    - { kind: interface, ref: "orbit dispatch --headless", ac: [AC1] }
    - { kind: interface, ref: "morse.codex", ac: [AC2] }
    - { kind: doc, ref: "docs/PROVIDERS.md", ac: [AC3] }
  effects:
    writes: ["ops/dispatch_headless.mjs", "lib/morse/codex-client.mjs", "lib/morse/codex.mjs", "lib/morse/launch.mjs", "chain/harnesses.mjs", "plugin/lib/config.mjs", "docs/CONFIG.md", "docs/PROVIDERS.md", "docs/MORSE.md", "templates/capabilities.yaml", "tests/dispatch-headless.test.mjs", "tests/morse-codex.test.mjs", "tests/backlog-spec.test.mjs"]
    changes: [config-schema, cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 7.15261, session: b1f5abd8-a087-4fdb-9209-580024e3ab76, usage: { input: 170, cache_creation: 257995, cache_read: 16462048, output: 89778 }, context_pct: 27.1 }
---

Nothing launches Codex in app-server mode: `runManagedTurn` (lib/morse/codex-client.mjs:14) and `codexBridge` (lib/morse/codex.mjs:28) are reached only by tests, and codex.mjs:89 answers without a capability check. Add a monitor branch beside the Mirror one in ops/dispatch_headless.mjs, chosen by a new `morse.codex` key that defaults to `exec`, so an adopter's current config behaves as before.

The Router's G1 is recorded per harness (lib/router/activation.mjs:71), so this is not a new gate surface, but it is a new launch site: it needs its docs/PROVIDERS.md row and fresh unattended-launch evidence at the next activation. Keep the model mapping in lib/morse/codex-client.mjs, outside lib/router/. Add the app-server registry rows (notice, wake, continue, pause) as documented, not qualified. Build to the protocol the research note records.

## Protocol spike constraints

[RS-MWK1WJ70SVTX's observations](../docs/research/morse-codex-app-server.md) change the proposed launch design:

- Default mode on 0.169.0 cannot call request_user_input with the current launch parameters. Its per-thread
  `config` must include `"features.default_mode_request_user_input": true` for that path; this flag is under
  development, so qualify that exact version and launch configuration and keep the CLI fallback. Do not change
  the user's global config. Plan mode is a separate, observed blocking probe path requiring
  `initialize.capabilities.experimentalApi: true` and `turn/start.collaborationMode`; it is not an execution-mode
  substitute for a worker implementing a task.
- The actual request is `item/tool/requestUserInput`, including request id `0`, question ids, `isOther`,
  `isSecret`, `isBlocking` and `autoResolutionMs`. The existing answer envelope was accepted unchanged.
  Default-mode requests reported `isBlocking:false`; preserve pending-request/stale handling rather than
  inferring a durable wait or applying a late answer. Respect secret questions on any surface.
- Model selection is `thread/start.model`; effort is `thread/start.config.model_reasoning_effort` (the response
  returns `reasoningEffort`). The current client exposes model alone. A later `turn/start.effort` is a different,
  generated-schema field, not the thread-start field tested here.
- Separate turn completion from process completion in the managed connection's lifecycle. Retain the persisted
  thread id for messaging/resume; the one-turn wrapper currently closes stdin and sends SIGTERM at every completion.
  Do not mark a run successful merely because a turn ended with `interrupted`.

## Agent decisions

- Agent decision (2026-11-17, yolo): an unqualified build's user-input question is still recorded, then escalated to the operator (broker `escalate`), and only an operator decision is sent. Why: AC2 says the question goes to the operator, and escalation is the broker's existing hand-off that already refuses Morse's decision. Alternatives: not capturing the question at all (rejected: the operator would never see a pending request); answering by Morse anyway (rejected: contradicts AC2's qualification gate).
- Agent decision (2026-11-17, yolo): a request with an `isSecret` question is not recorded in the journal; it is noted in stderr.log and left to the server. Why: the constraint says to respect secret questions on any surface, and the journal and FOR YOU are not places for a secret. Alternatives: recording it as an operator-only question (rejected: the operator's answer would land in the journal); replying with an empty answer (rejected: invents an answer the operator never gave).
- Agent decision (2026-11-17, yolo): the model mapping parses the Router adapter's existing exec words (`-m`, `-c k=v`, yolo's bypass) into thread/start params inside lib/morse/codex-client.mjs, and any other word refuses the launch. Why: one source of truth for the route (codexLaunch) and the task asks for the mapping outside lib/router/. Alternatives: a second app-server adapter in lib/router/launch.mjs (rejected: the task keeps the mapping out of lib/router/); passing `-c` on the `codex app-server` argv (rejected: not observed in the research note).
- Agent decision (2026-11-17, yolo): `features.default_mode_request_user_input` is set only for the exact build codex-cli 0.169.0 (USER_INPUT_BUILDS). Why: the flag is under development and that build is the one observed; other builds fall back to `orbit morse ask`. Alternatives: gating it on a recorded capture probe (rejected: no probe drives Codex yet, so it could never turn on before the probe task); always setting it (rejected: unobserved on other builds).
- Agent decision (2026-11-17, yolo): a run launched for app-server whose Morse enrollment fails runs under `codex exec` with a note in stderr.log. Why: lib/morse/launch.mjs's contract is that a launch Morse cannot enroll starts as it would without Morse. Alternatives: failing the run (rejected: breaks that contract); running app-server without a bridge credential (rejected: its questions could not be recorded).
