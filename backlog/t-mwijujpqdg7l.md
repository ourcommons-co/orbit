---
id: T-MWIJUJPQDG7L
title: Interactive native Router children through a passthrough delegation guard
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MWIJUIHEA218
  - T-MWIJUJFHV3CW
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A `passthrough` parent assignment makes lib/router/delegation-guard.mjs route Agent calls described `orbit-child:<key>` (with T-MWIJUIHEA218's read-only enforcement) and let every other Agent call through unchanged: no denial and no model, effort or prompt rewrite. Unattended routed parents keep today's strict mode. tests/router-delegation-guard.test.mjs asserts both modes."
    check: { command: "node --test tests/router-delegation-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "For an interactive Claude parent, `claudeLaunch(..., { passthrough: true })` (lib/router/launch.mjs) supplies a hooks-only adapter: the guard's PreToolUse, SubagentStart and SubagentStop hooks in `--settings` with the passthrough assignment, and no `--model`, `--effort`, depth or concurrency env; the launch site prints it for a Claude parent. When the operator passes their own `--settings`, `_agent_launch` says so (`--operator-settings`) and no hooks are added (managed children only, `native-children-unavailable`), since Claude keeps only the last `--settings`. tests/router-launch-sites.test.mjs and tests/router-delegation-guard.test.mjs assert the adapter, the assignment and both exclusions (operator settings, Codex)."
    check: { command: "node --test tests/router-launch-sites.test.mjs tests/router-delegation-guard.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes passthrough mode, where it applies (interactive parents only) and that ordinary subagents are unaffected. The SessionStart hook's delegation section adds the native route under a passthrough assignment, saying the session's other Agent calls are unaffected, and adds nothing to a routed unattended session (strict assignment), whose brief has it already. tests/hooks.test.mjs asserts both."
    check: { command: "grep -q -i 'passthrough' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
  outputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/launch.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/delegation-guard.mjs, lib/router/launch.mjs, lib/router/launch-site.mjs, lib/router/children.mjs, ops/agents.zsh, plugin/hooks/operations-list.mjs, docs/ROUTER.md, tests/router-delegation-guard.test.mjs, tests/router-launch-sites.test.mjs, tests/hooks.test.mjs]
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 61.321313, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 1048, cache_creation: 1379311, cache_read: 218760265, output: 326529 }, context_pct: 73.9 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

After T-MWIJUJFHV3CW an interactive session can be a parent for managed children only. Native Claude children need the
delegation guard installed in the session, but today, once a parent assignment carries `children`, the guard denies
every Agent call not described `orbit-child:<key>` (lib/router/delegation-guard.mjs:25-34); without `children` it
rewrites every subagent to the assignment's model. Either would break the operator's ordinary subagents, and
`claudeLaunch` always emits `--model`, overriding the operator's model choice.

Agent decision (2026-11-16, yolo): passthrough for interactive parents only; unattended routed parents keep strict delegation. Why: the strict guard is part of what the unattended routes were qualified with, while an interactive session's own subagents must keep working. Alternatives: passthrough everywhere (rejected: weakens the qualified unattended guard); no native children in interactive sessions (rejected: leaves Claude sessions with managed children only)

This changes how native children launch from a new kind of parent: re-run the native-children qualification under
T-MW8JQAKLWJ1P before relying on it.

Agent decision (2026-11-16, yolo): when the operator passes their own `--settings`, add no hooks and keep the session a parent for managed children only, rather than merge the guard into their settings. Why: the interactive wrapper never parses the operator's settings (a file or inline JSON), and a merge that failed silently would leave orbit-child calls unguarded; leaving native out fails closed. Alternatives: merge as lib/router/unattended.mjs does (rejected: that path owns both settings, the wrapper does not); append the guard's --settings anyway (rejected: Claude keeps the last one, which would silently drop the operator's)

Agent decision (2026-11-16, yolo): the SessionStart hook says nothing to a session whose assignment is strict (routed headless or BATCH). Why: their brief already carries the section with the strict-guard wording; the hook repeating it in managed-only form contradicted it. Alternatives: let both speak (rejected: two differing instructions); move the headless section into the hook (rejected: the hook does not run for Codex sessions)
