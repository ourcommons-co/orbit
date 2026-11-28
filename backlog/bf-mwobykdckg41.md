---
id: BF-MWOBYKDCKG41
title: "Morse: honor a stop issued before the owned host registers"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOLXJ02K6PY
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A stop issued after the owned launch is published and before host.started takes effect cancels that launch. The child exits and cannot start a generation or run a tick after the stop returns. A later explicit start succeeds. A stale record whose live pid has a different birth identity never signals that process.
    check:
      command: "grep -q 'stop cancels an owned host before it registers' tests/morse-service.test.mjs && node --test tests/morse-service.test.mjs tests/morse-operator.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/service.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: tests/morse-service.test.mjs }
  outputs:
    - { kind: interface, ref: "The CLI and panel stop an owned launch during registration and a subsequent start can run", ac: [AC1] }
  effects:
    writes: ["lib/morse/service.mjs", "lib/morse/host.mjs", "ops/morse.mjs", "tests/morse-service.test.mjs", "docs/MORSE.md", "changelog.d/bf-mwobykdckg41.md"]
    changes: [cli-surface]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2055a-11de-73c0-8d0e-fb3243361edf, usage: { input: 70157, cache_read: 670592, output: 7187 }, context_pct: 17.3 }
---

An operator can stop Morse from the CLI or panel while another terminal is starting it. The host can then come up and make decisions after the stop was acknowledged.

Found while checking BF-MWNFX5O4QDLP. In a temporary Morse directory, write a launch record with the fixture process's pid, birth identity and key before recording a host generation. Calling `stopBackground` returns `{ returned: [] }`. The same process still passes `authorizedHost(dir, key)` and `startHost` then records it as running. Both operator surfaces call the same service.

The stop only signals the launch when its pid matches the journal host. Before registration the pid can be absent or belong to the previous generation. The owned CLI runner checks its launch key before calling `runCommand`, which installs signal handlers and records the generation. Cover the interval between the ownership check and registration as well as the interval before the ownership check.

Add the named regression using a real tracked child with an explicit handshake at registration. Stop it from the parent, release the handshake, and check both the child's exit and the journal. In a separate ownership-failure case supply a mismatched birth identity and verify the unrelated process survives. Reuse the service fixture and its teardown. Keep question handback, existing worker processes and foreground-host ownership intact.

Sequenced in EN-MWRSKKN0XYKY (2026-11-22): depends on BF-MWOLXJ02K6PY for ordering only (both write ops/morse.mjs). It needs none of that task's behaviour.

## Reproduction and root-cause hypothesis

On parent 1bb1cc12, `node --test --test-name-pattern='stop cancels an owned host before it registers|birth identity does not match' tests/morse-service.test.mjs` failed both registration boundaries: the tracked child exited but registered generation 1 instead of leaving generation 0; the mismatched-birth case passed.

Hypothesis (before the fix): service.mjs:75 requires the launch pid to match the journal host before signalling, and authorizedHost does not revoke the key on stop. ops/morse.mjs:320 checks ownership before runCommand registers at line 255, without rechecking under the journal lock. A stopped launch therefore retains authority to register and tick. Confirmation: both handshake cases show host.started after stop returns. Refutation would be authorization rejecting the stopped key or registration refusing it on the parent; neither occurred.


## Cause and repair

Confirmed by both failing handshake cases: the launch remained authorized after stop and emitted host.started and host.heartbeat. Stop now revokes the launch before stopping the journal, under start.lock to order against launch publication. startHost evaluates the owned runner's authorization callback inside the journal transaction. Registration that already owns the journal lock precedes the stop fence; registration that waits sees the revoked key. The signal targets the birth-verified launch independently of the previous journal pid. A cancelled live launch is treated as exiting by a subsequent start, preserving the existing bounded wait. Foreground registrations supply no callback; worker ownership and question handback are unchanged.

Agent decision (2026-11-23, yolo): keep cancellation in the owned launch record and revalidate through a registration callback under the journal lock. Why: this closes both startup intervals using the existing journal fence without a storage-version change. Alternatives: rely on SIGTERM alone (rejected: the runner installs handlers before registration and can resume after a pause); add a new journal cancellation event (rejected: unnecessary storage-version and reader changes for launch-local authority).

## Sibling search

Searched authorizedHost, stopBackground, host-launch and startHost callers in lib/morse and ops/morse*.mjs. CLI and panel share stopBackground; the owned CLI runner is the only launch-key bypass and now passes the transactional guard. Foreground startHost callers intentionally have no launch key. No additional sibling defect found.

Lesson: none; the violated invariant is retained as a regression test.
