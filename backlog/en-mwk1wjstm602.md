---
id: EN-MWK1WJSTM602
title: "Morse: Codex sessions receive messages at turn boundaries and can hand over or take a worktree"
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 5
depends_on:
  - EN-MWK1WJIIDJXP
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A message sent with `orbit morse send` to an enrolled app-server Codex session is delivered at its next turn boundary as a new turn carrying the stamped message text on the same persisted thread (or after thread/resume in a replacement child), and marked delivered once only after turn/start succeeds; an exec session still reads `orbit morse inbox`. The test 'a message reaches a codex session at a turn boundary' in tests/morse-codex.test.mjs covers a Claude sender and a Codex sender."
    check:
      command: "grep -q 'a message reaches a codex session at a turn boundary' tests/morse-codex.test.mjs && node --test tests/morse-codex.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A worktree an enrolled Codex session owns is locked under that session's enrolled id, so a transfer request finds its owner. Its pause is proved by the launcher: turn/interrupt acknowledged, matching turn/completed status interrupted, child explicitly stopped and its exit observed, no process with the worktree as cwd; then the launcher releases on the session's behalf. Transfers Codex to Claude and Claude to Codex pass, and a live writer, a child that does not exit or an abort leaves the lock with the owner. The test 'a codex session hands over and takes a worktree' in tests/morse-transfer.test.mjs covers them."
    check:
      command: "grep -q 'a codex session hands over and takes a worktree' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's Codex and Transfers sections describe message delivery and the Codex pause proof."
    check:
      command: "grep -q 'turn boundary' docs/MORSE.md && grep -q 'child exited' docs/MORSE.md"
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
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: path, ref: lib/morse/transfer.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: lib/morse/broker.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse send", ac: [AC1] }
    - { kind: interface, ref: "orbit morse transfer", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC3] }
  effects:
    writes: ["lib/morse/codex-client.mjs", "lib/morse/codex.mjs", "lib/morse/transfer.mjs", "plugin/lib/worktree-owner.mjs", "docs/MORSE.md", "tests/morse-codex.test.mjs", "tests/morse-transfer.test.mjs"]
    changes: [plugin-hook, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.687184, session: 01b3fd1e-e2c2-4572-b099-e810d9e8ddbc, usage: { input: 170, cache_creation: 236586, cache_read: 15936080, output: 80330 }, context_pct: 24.8 }
route: { class: ops, detail: "CI red from main, not this change: since #1328 (backlog-query-reuse, 420b751f) the Ops process-count test in tests/ops-ui.test.mjs counts 4 extra git starts from lib/backlog-index.mjs (29 > 25); main's pushes 44185726328 and 44186669151 fail it, and PR #1332's merge-ref runs fail it on all 3 attempts with the identical breakdown. Both CI recovery reruns are used. Once main passes that test, rerun or re-push PR #1332; its own checks (AC1-AC3) pass." }
---

Two things stop Codex taking part today. Its worktree lock is `orbit:session=codex:<ms>` (plugin/lib/worktree-owner.mjs:245), which never equals the enrolled native id `transfer.mjs:95` compares, so every request is refused as uncertain. And `writersIn` (lib/morse/transfer.mjs:40-65) excludes only the releaser's ancestors, so the app-server child itself counts as a writer. The pause proof here is stronger than a session's own word: the launcher watches the child exit. Do not weaken the writer check for Claude.

## Protocol spike constraints

[RS-MWK1WJ70SVTX's observations](../docs/research/morse-codex-app-server.md) change the proposed connection lifecycle:

- A completed turn leaves the thread usable: a second `turn/start` accepted stamped synthetic messages and the
  model quoted their ids. Keep a managed connection available at idle boundaries, or spawn, initialize and
  `thread/resume` by the recorded thread id before injecting the next message. A fresh `thread/start` loses that
  conversation identity. The existing `runManagedTurn` kills its child on completion and cannot receive an idle
  message by itself. Include restart/wake and failed-start cases in the boundary-delivery test.
- Serialize message turns after matching turn completion; the spike did not test steering or concurrent
  `turn/start` calls. RPC acceptance is delivery evidence, not proof the model applied the message; a probe must
  also observe its marker in the assistant's completed output. Keep sender and message id in the injected text.
- `turn/interrupt` returns `{}` and produces a matching `turn/completed` with `status:"interrupted"`, followed by
  `serverRequest/resolved` for the pending question in this observation; it does not exit the child. Handle either
  notification without assuming their order. The launcher must explicitly stop and
  reap that child before the existing no-writer check. Resolution caused by cancellation is not an applied answer.
  The spike interrupted a pending question with no shell child; it does not qualify writer cleanup or transfers.
- A non-ephemeral thread resumed after SIGTERM and retained both completed and interrupted turns. Use the same
  Codex state directory and project cwd; retain the ownership fences and re-enroll a replacement incarnation.
  Persistence after SIGKILL, disconnect during a pending request, and other cwd holders remain unproved.

## Agent decisions

- Agent decision (2026-11-18, yolo): an enrolled Codex session's worktree lock is `orbit:session=codex:<enrolled native id>`, moved from the launch reservation by `adoptReservation`, and transfers match owners through `enrolledLockId`. Why: the `codex:` prefix is how stranded resume and seedlings already tell a Codex hold apart, and it keeps the lock pid-less (no successor), as the reservation was. Alternatives: a bare `orbit:session=<native id>` (rejected: stranded resume would read it as a Claude or Codex thread id and lose the worktree's saved Codex thread); enrolling the session under the reservation's launch time (rejected: the run id is the session's address in run.json, the brief and messages).
- Agent decision (2026-11-18, yolo): the launcher's pause is strict: a running turn needs both the turn/interrupt acknowledgement and a matching turn/completed with status interrupted, then SIGTERM with no SIGKILL and an observed exit; any other outcome records the reason on the pending ticket and ends the session without releasing. Why: it is the proof the criterion names, and a failure leaves the lock with its owner, which is the safe side. Alternatives: accept any terminal turn status as a boundary (rejected: weaker than the named proof and untested against the real server); SIGKILL a child that outlives SIGTERM and release anyway (rejected: a forced kill is not an observed orderly stop of the writer).
- Agent decision (2026-11-18, yolo): a release from an app-server session's own shell is refused; only its launcher's proof releases it. Why: the session's shell is a descendant of the app-server child, so its own writer check would exclude that child as an ancestor. Alternatives: let it self-release as Claude does (rejected: the child would escape the writer check); weaken writersIn to exclude the child for everyone (rejected: the task forbids weakening the Claude check).
- Agent decision (2026-11-18, yolo): production wakes of an ended session are left to found work EN-MWL92PYHU6X2; this change wires delivery during a run's turns and the resume path in `runManagedSession`, and also edits ops/dispatch_headless.mjs and ops/stranded_resume.mjs, outside the spec's listed writes, to use them. Why: the monitor is the only caller that can deliver at a real boundary today, and a wake is a paid, admitted turn that belongs to the host. Alternatives: have `orbit morse send` spawn a wake (rejected: a sender would spend a paid turn outside admission); keep the headless monitor's connection idle indefinitely (rejected: the run would never end).
