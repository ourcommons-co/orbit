---
id: EN-MWK1WR8E289O
title: "Morse: a managed Mirror path (ACP) that follows the Codex app-server integration"
type: EN
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - EN-MWK1WK3VX0R0
blocked_reason: "Deferred until the Codex app-server integration is qualified on the installed client; it is the pattern this follows."
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "With `morse.mirror` set to its managed mode, a headless dispatch runs Mirror under ACP; without the key it runs `exec` as today. The test 'headless dispatch runs mirror under acp behind morse.mirror' in tests/mirror-dispatch.test.mjs proves both."
    check:
      command: "grep -q 'headless dispatch runs mirror under acp behind morse.mirror' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Morse's Mirror bridge delivers an answer only at a turn boundary and only where the capability is qualified for the installed Mirror; elsewhere it refuses and the question returns to the operator. tests/morse-mirror.test.mjs, which this task creates, proves it in the test 'the mirror bridge answers only where qualified'."
    check:
      command: "test -f tests/morse-mirror.test.mjs && grep -q 'the mirror bridge answers only where qualified' tests/morse-mirror.test.mjs && node --test tests/morse-mirror.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "The Mirror ACP probes record what they observe, per capability and client version, and a capability nobody probed stays unprobed. The test 'mirror acp probes record what they observe' in tests/morse-probe.test.mjs proves it."
    check:
      command: "grep -q 'mirror acp probes record what they observe' tests/morse-probe.test.mjs && node --test tests/morse-probe.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/MORSE.md's Mirror section describes the managed path and no longer says Orbit has no ACP client; docs/CONFIG.md documents `morse.mirror`; docs/PROVIDERS.md's Mirror rows match; changelog.d/en-mwk1wr8e289o.md says what the next orbit update adds and that the default is unchanged."
    check:
      command: "grep -q 'morse.mirror' docs/CONFIG.md && grep -q 'morse.mirror' docs/MORSE.md && ! grep -q 'Orbit has no ACP client' docs/MORSE.md && test -f changelog.d/en-mwk1wr8e289o.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: path, ref: lib/morse/codex.mjs }
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: path, ref: ops/mirror_dispatch.mjs, ac: [AC1] }
    - { kind: path, ref: lib/morse/mirror.mjs, ac: [AC2] }
    - { kind: path, ref: lib/morse/probe.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/MORSE.md, ac: [AC4] }
  effects:
    writes: [ops/mirror_dispatch.mjs, ops/dispatch_headless.mjs, lib/morse/mirror.mjs, lib/morse/mirror-client.mjs, lib/morse/launch.mjs, lib/morse/probe.mjs, lib/mirror-adapter.mjs, chain/harnesses.mjs, plugin/lib/config.mjs, docs/CONFIG.md, docs/MORSE.md, docs/PROVIDERS.md, tests/mirror-dispatch.test.mjs, tests/morse-mirror.test.mjs, tests/morse-probe.test.mjs, changelog.d/en-mwk1wr8e289o.md]
    changes: [config-schema, cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger
holds. The trigger below is unchanged, word for word. That trigger is the `blocked_reason` above. The task had no
kind and no criteria, and its text asked for them to be written when it is taken up; they are written now, with a
spec block.

Where things stand: docs/MORSE.md's Mirror section says "Orbit has no ACP client", the harness table records ACP
capture as documented only, and no Mirror module exists under lib/morse/. The three Codex app-server tasks this
follows (EN-MWK1WJIIDJXP, EN-MWK1WJSTM602, EN-MWK1WK3VX0R0) are DONE.

**The trigger looks mostly met, which is the operator's to judge.** On this machine the Codex app-server probes
for capture, answer, notice, pause and wake are recorded for the installed client (codex-cli 0.171.0, dated
2026-11-27 in the machine's Morse qualification record). Two capabilities, continue and evidence, have no probe
and are recorded by hand with `orbit morse qualify`; neither has a record. `morse.codex` is still unset, so Orbit
itself runs Codex under `exec`. If the operator counts the app-server integration as qualified, this task can be
moved to TODO as written.

The criteria follow the shape the text below gives: a launch mode behind a config key (AC1), a bridge that checks
the capability and delivers at a turn boundary (AC2), probes that record what they observe (AC3), and the docs
(AC4). All four checks fail today. plugin/lib/config.mjs is on the Router's medium severity list:
`consequence: high`. Files this task creates: lib/morse/mirror.mjs, lib/morse/mirror-client.mjs,
tests/morse-mirror.test.mjs and the fragment.

Deferred by the operator on 2026-11-17: Mirror's `exec` launch is observed and reported and answers nothing, and no ACP client code exists (docs/MORSE.md, 'Mirror'). Build it after the Codex app-server integration (EN-MWK1WJIIDJXP, EN-MWK1WJSTM602, EN-MWK1WK3VX0R0) has been proved on the installed client, following the same shape: a launch mode behind a config key, a bridge that checks the capability, turn-boundary message delivery, a launcher-proved pause, and probes that record what they observe. Write the acceptance criteria and spec block when it is picked up.
