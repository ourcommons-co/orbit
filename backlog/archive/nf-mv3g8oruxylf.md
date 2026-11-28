---
id: NF-MV3G8ORUXYLF
title: Give yolo a scoping role so BRAINSTORM, MINT and /unblock consult the operator
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`autonomy(dir)` returns `role: \"scoping\"` when `ORBIT_SESSION_ROLE=scoping`, else `\"execute\"`. Yolo and launchFlags are unchanged."
    check:
      command: "node --test tests/autonomy.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The BRAINSTORM launcher (Claude and Codex), the MINT tab and the /unblock tab set `ORBIT_SESSION_ROLE=scoping`. No other launcher sets it, and chain/launch-agent.sh never does."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "In yolo with the scoping role, yolo-session's rules replace rules 1-2 with scoping rules: ask about premise, scope, acceptance, priority and trade-offs, with options and the recommendation first; decide implementation detail yourself; record `Operator decision (date): ...`. All other yolo rules are unchanged."
    check:
      command: "node --test tests/yolo-hooks.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "In yolo with the scoping role, ask-guard allows AskUserQuestion untagged and uncapped, and stop-guard lets an asking final message through. The execute role is unchanged. A headless session is denied whatever the role. Each decision is logged with the role."
    check:
      command: "node --test tests/yolo-hooks.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Execution stays seamless: every execution launcher (chain/launch-agent.sh, BACKLOG dispatch, stranded resume, batch plan) starts its session with ORBIT_SESSION_ROLE removed, even when launched from a scoping session's environment. A test runs ask-guard and stop-guard for an execute session that has just run `backlog_cli new`, and both still apply in full."
    check:
      command: "node --test tests/yolo-hooks.test.mjs tests/autonomy-flags.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "The brainstorm, mint and unblock briefs keep their questions under yolo (MINT's landing consent is still skipped). The role-aware YOLO_POINTER is the one place this is said, pinned in each brief. Codex asks in prose."
    check:
      command: "node --test tests/yolo-briefs.test.mjs tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "The yolo spec's \"Which sessions\" row and docs/OPS-MENU.md describe the scoping role and ORBIT_SESSION_ROLE."
    check:
      command: "grep -q ORBIT_SESSION_ROLE docs/superpowers/specs/2026-10-06-yolo-mode-design.md && grep -q ORBIT_SESSION_ROLE docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC8
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-1, unit: 3, model: gpt-6.1-sol, pr: 231, cycle_minutes: 50, ci_attempts: 1, first_pass: true }
---

Under yolo every Orbit session is told not to ask: rule 1, ask-guard (four tags, a cap of two) and stop-guard
(plugin/lib/autonomy.mjs, plugin/hooks/ask-guard.mjs, plugin/lib/yolo-asks.mjs). That suits execution, but it defeats
the sessions that exist to get operator input. Tool permissions and operator questions are separate switches: keep
`--dangerously-skip-permissions`, and turn questions back on for scoping sessions only. The launcher declares the
role, and `autonomy()` stays the single resolver and exposes it (precedent: ORBIT_HEADLESS,
plugin/lib/yolo-asks.mjs:17). The model never infers the role.

This reverses the yolo spec's "Which sessions" row, which puts brainstorm under yolo
(docs/superpowers/specs/2026-10-06-yolo-mode-design.md:20).

Operator decision (2026-10-11): scoping sessions are exempt from yolo's ask rules. The scoping sessions are
BRAINSTORM, MINT and /unblock. Implementation must stay seamless: no Q&A and pure execution, including when an
implementation agent mints found work mid-task. So the role follows who launched the session, never what it is doing:
running `backlog_cli new` inside an execute session is a CLI call, not a MINT session. Headless denial stays a second,
independent stop.

It changes hooks every session loads: land it when no long program run is mid-flight.

Source: draft D1 of the 2026-10-10 triage brainstorm. BF-MV3B56KUB30J (DONE) was its precondition: a yolo brainstorm
can now write its own backlog worktree.

Agent decision (2026-10-13, yolo): clear inherited session roles at shared tab/process boundaries and at direct execution entries. Why: every caller receives the execute default, including future execution tabs, with a small reversible change; only the three scoping launchers declare scoping. Alternatives: repeat clearing in every tab command (rejected: easier to miss a caller); infer the role from activity (rejected: contradicts the operator's launcher-owned role).
