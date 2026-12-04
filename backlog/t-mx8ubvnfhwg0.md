---
id: T-MX8UBVNFHWG0
title: Add a once-only YOLO stop guard for Codex
status: DONE
owner: agent
stream: implement
type: EN
kind: hook
points: 3
depends_on: [RS-MX8EDUS1MXK3]
blocked_reason: null
created: 2026-12-04
origin: { by: agent, via: drain, drain: en-mx8ehpj8qg94 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: Codex Stop stdin fixtures return exit 0 and block JSON for an untagged YOLO execution question using askingInProse, and no output for stop_hook_active, non-YOLO, allowed tags outside headless (headless tagged questions still block), scoping outside headless, malformed input and ordinary statements; blocked questions log stop-blocked.
    check: { command: "node --test tests/codex-stop-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: The whole suite passes including static safety and operator docs.
    check: { command: "npm test", expected_exit: 0 }
  - id: AC3
    done: true
    covers: hook-test
    text: One managed Codex Stop entrypoint composes the guard with inbox delivery without losing unread notices or sending back twice, preserves non-Orbit hooks and retains trust through HOOK_FILES and ORBIT_CMD_RE; any new command entrypoint is registered and installer tests pin the integration.
    check: { command: "node --test tests/codex-hooks.test.mjs tests/inbox.test.mjs tests/codex-stop-guard.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: hook-test
    text: "Review item: a qualification note records bounded live exec with output-last-message and a two-user-turn TUI run, including Stop flag reset, final output, user-hook interaction and notice composition; the substance is reviewed in the pull request, not proven by this existence check. Enable the guard only on surfaces these results qualify."
    check: { command: "test -s docs/research/codex-stop-guard-qualification.md", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/research/codex-stop-hook-send-back.md, from: RS-MX8EDUS1MXK3 }
    - { kind: path, ref: plugin/hooks/stop-guard.mjs }
    - { kind: path, ref: plugin/lib/yolo-asks.mjs }
    - { kind: path, ref: codex/hooks/inbox.mjs }
  outputs:
    - { kind: path, ref: codex/hooks/stop-guard.mjs, ac: [AC1] }
    - { kind: path, ref: codex/hooks/inbox.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/research/codex-stop-guard-qualification.md, ac: [AC4] }
  effects:
    writes: ["AGENTS.md", "codex/hooks/*.mjs", "lib/codex-hooks.mjs", "tests/codex-stop-guard.test.mjs", "tests/fixtures/review-coverage.json", "tests/codex-hooks.test.mjs", "tests/inbox.test.mjs", "docs/PROVIDERS.md", "docs/research/codex-stop-guard-qualification.md", "docs/research/codex-stop-guard-qualification/*", "changelog.d/t-mx8ubvnfhwg0.md", "backlog/t-mx8ubvnfhwg0.md"]
    changes: []
  capabilities: { required: [], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a240ae-1bb2-7b72-b8d2-5fcc2d6bb801, usage: { input: 106814, cache_read: 2654976, output: 19379 }, context_pct: 22.7 }
---

**Proposed**, not installed: add Codex's once-only YOLO stop guard using the shared
`askingInProse` judgment and `stop-blocked` log event, matching Claude's headless,
exception-tag and scoping behavior. The live codex-cli 0.173.0 exec probe in
[the research note](../docs/research/codex-stop-hook-send-back.md) demonstrated
block/reason continuation and a second Stop with stop_hook_active true.

Compose inbox and guard deliberately: the existing inbox already sends Stop back,
so two independent blockers must not consume a notice without delivering it.
Require a single managed Stop entry point with combined reasons, rather than depending on
unqualified merging of two independent blockers. Qualify that composition with
stdin fixtures and a bounded live check: a question plus unread notice, and then
an active Stop with a newly queued notice, checking both prompt and receipts.
Include the PM inbox path, whose current Stop handling lacks an explicit active
flag guard. The first question may already be visible before correction; do not
promise it is hidden. Codex supplies last_assistant_message
directly; use it first. If missing, a fallback must understand Codex response_item
records rather than blindly reusing Claude’s lastAssistantText parser. Hook permission_mode may say
bypassPermissions even with read-only sandbox and never approvals: use Orbit’s
actual autonomy configuration for YOLO judgment.
Retain the once-only escape; promise no absolute ban on ending with a question.
Antigravity (no Stop event) and Mirror (no Orbit hooks) remain exceptions.

Write child-process stdin/exit/stdout/log fixtures, not just internal-function tests.
The new test filename is proposed; current installer/inbox test files already exist.
Add the adopter-visible changelog fragment describing the opt-out (turn YOLO off).
This initiative needs this follow-on; no runtime changes belong in the probe PR.

The qualification note and any new guard or test paths above are **proposed**.
The research proves exec only, not TUI; qualify two user turns (active flag resets),
output-last-message and preserved user-hook interaction before enabling those
surfaces. Do not claim Codex itself halts a handler that ignores the active flag;
this guard and both inbox paths must implement their own once-only escape.

Agent decision (2026-12-04, yolo): Use stop-guard.mjs as the single managed Stop entrypoint and share inboxOutput with PostToolUse; update AGENTS.md parity wording with provider docs. Why: one response carries both reasons and the active check runs before either notice consumer. Alternatives: independent guard and inbox Stop commands (rejected: competing reasons can acknowledge unseen notices); duplicate inbox implementations (rejected: receipt and PM behavior would diverge).

Agent decision (2026-12-04, yolo): Gate question correction on matching Codex session metadata with source exec or cli. Why: only those surfaces have live qualification; unknown sources retain inbox delivery. Alternatives: enable every client by default (rejected: IDE and remote behavior is unqualified); disable TUI until manual human testing (rejected: the bounded automated two-user-turn TUI run supplies the requested evidence).
