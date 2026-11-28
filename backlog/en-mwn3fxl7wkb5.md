---
id: EN-MWN3FXL7WKB5
title: "Expose a fail-closed isolated tool executor for headless Mirror"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Using a supported pinned Mirror build and the production adapter, request the isolated executor by identity. Verify it reaches the worker configuration and missing or stale identity refuses before task tools run. Cover the existing explicit unrestricted launch with its existing fixtures."
    check: { command: "rg -q 'headless isolated executor' tests/mirror-adapter.test.mjs && node --test tests/mirror-adapter.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "Document the supported build and executor selection, evidence of host/tool credential and network separation, setup and failure behavior. Include a release fragment when the adapter contract changes."
    check: { command: "rg -qi 'headless isolated executor' docs/PROVIDERS.md && test -s changelog.d/en-mwn3fxl7wkb5.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "Final-head ci-ok passes. Record its run and SHA in the pull request."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: doc, ref: backlog/rs-mwn3d3dx7o4o.md }
  outputs:
    - { kind: path, ref: lib/mirror-adapter.mjs, ac: [AC1] }
    - { kind: path, ref: tests/mirror-adapter.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC2] }
  effects:
    writes: [lib/mirror-adapter.mjs, tests/mirror-adapter.test.mjs, docs/PROVIDERS.md, changelog.d/en-mwn3fxl7wkb5.md]
  capabilities: { required: [macos-only, node-tests], tier_hint: frontier }
  consequence: high
  complexity: consequential
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f261-c3bd-76f3-a17c-cf58af473333, usage: { input: 185985, cache_read: 9057024, output: 45210 }, context_pct: 75.3 }
---

Mirror 0.1.1 headless exec starts a local credential-bearing worker. Its interactive workspace controller supplies a sandbox configuration to run file and shell tools in a VM. The noninteractive path has no supported selector for that configuration. Provide a supported way to request a specific pre-provisioned tool executor and fail closed when it cannot be verified. This can require a new upstream build. Do not implement automatic routing here.

Reproducer on the pinned Mac: follow the [spike’s two offline launches](rs-mwn3d3dx7o4o.md#native-observations-2026-11-19-utc). Register a disposable sandbox workspace handle in the isolated CLI store and run the same headless adapter from its directory. The worker receives the dummy key and its configuration omits the sandbox. In contrast, the interactive controller populates the worker’s sandbox field for that handle. A filesystem path or loopback allowance gives no evidence of isolated tool execution.

Use dummy-only adapter fixtures in CI. Verify a candidate build can select and attest the isolated executor on the Mac before returning it to the spike for the separately granted live turn. Provider authentication must remain outside the tool boundary, including its filesystem, process and network access. Do not treat an outer sandbox permitting Reflection for the whole process tree as credential separation.

Agent decision (2026-11-19, yolo): Pin the existing macOS arm64 0.1.1 worker interface and require the VM UUID and creation time. Why: the native worker accepts the sandbox configuration and the creation time detects replacement under the same UUID. Alternatives: use stock exec in the clone (rejected: its worker receives no sandbox); upgrade all callers to 0.1.2 (rejected: its exec creates a directory workspace and the existing worker already supports the isolated path).
