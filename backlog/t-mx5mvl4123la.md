---
id: T-MX5MVL4123LA
title: Refuse agent-set ORBIT_SESSION_ROLE=pm and ORBIT_ADMISSION_BY in the rule-bypass guard
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "`plugin/hooks/rule-bypass-guard.mjs`, run on stdin JSON as Claude Code runs it, refuses with exit 2 and a message naming the variable a Bash command from a session whose own `ORBIT_SESSION_ROLE` is not `pm` that assigns `ORBIT_SESSION_ROLE=pm` (inline, `export`, `env`) or any `ORBIT_ADMISSION_BY=`; it allows the same command from a PM session, and allows `orbit dispatch <id> --headless` with neither assignment."
    check:
      command: node --test tests/rule-guard.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, the static-safety checks on the guard included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: plugin/lib/rule-guard.mjs
    - kind: path
      ref: plugin/hooks/rule-bypass-guard.mjs
    - kind: path
      ref: ops/agents.zsh
  outputs:
    - kind: path
      ref: plugin/lib/rule-guard.mjs
      ac:
        - AC1
  effects:
    writes:
      - plugin/lib/rule-guard.mjs
      - tests/rule-guard.test.mjs
      - docs/PM.md
    changes:
      - plugin-hook
  consequence: high
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.383651, session: cc11ca72-4179-461c-8c7c-20fa54dc731d, usage: { input: 46, cache_creation: 86484, cache_read: 1837575, output: 16204 }, context_pct: 10.2 }
---

Found while building EN-MX4M70W9HFDW (opt-in PM dispatch, drain and merge authority). The PM authority is keyed on the
caller's environment: `_task_headless` (ops/agents.zsh) admits a launch as `pm` when `ORBIT_SESSION_ROLE=pm` and the
main checkout sets `pm.allowDispatch: true`, and `orbit drain` reads the same variable for `pm.allowDrain`. A worker
agent in a project that opted in can run `ORBIT_SESSION_ROLE=pm orbit dispatch <id> --headless` from its own Bash tool
and be admitted as a PM session. The same gap already exists for `ORBIT_ADMISSION_BY=drain`, which skips the
agent-ancestor refusal for any caller that names it. The PM guard itself is not affected (it reads the hook process's
environment, which the command cannot change), but dispatch and drain are.

Close it where Claude's commands are judged: `plugin/lib/rule-guard.mjs` already refuses `ORBIT_ALLOW_*` overrides
by assignment (`OVERRIDE`); extend that to refuse an assignment of `ORBIT_SESSION_ROLE=pm` from a session that is not
itself a PM session, and any assignment of `ORBIT_ADMISSION_BY`, which only Orbit's own launchers (drain, Morse,
BACKLOG) set in code, never through an agent's Bash tool. Codex and Mirror sessions keep the rule from AGENTS.md, as
for the other plugin-only guards.

## Agent decisions

- Agent decision (2026-12-02, yolo): refuse `ORBIT_ADMISSION_BY` assignments from PM sessions too; only `ORBIT_SESSION_ROLE=pm` is allowed from a PM session. Why: a PM session that set `ORBIT_ADMISSION_BY=drain` would skip both the `pm.allowDispatch` check and the agent-ancestor refusal in `_task_headless`. Alternatives: allow both from a PM session (rejected: reopens the gap for PM in projects without `pm.allowDispatch`); refuse `ORBIT_SESSION_ROLE=pm` from PM too (rejected: AC1 requires the PM session be allowed, and it already holds the role).
- Agent decision (2026-12-02, yolo): refuse both assignments wherever the command runs, not only in an adopted repository (unlike `ORBIT_ALLOW_*`). Why: `cd` inside a wrapped shell (`bash -c`) can reach an opted-in project from a non-adopted cwd, and no legitimate agent command sets either variable. Alternatives: gate on `ctx.at(cwd)` like `OVERRIDE` (rejected: the wrapped-shell route stays open); gate on the target project's `pm` block (rejected: the guard cannot see where a launcher resolves its project).
- Agent decision (2026-12-02, yolo): an `ORBIT_SESSION_ROLE=` value the lexer cannot know (`$VAR`, `$(...)`) is judged as `pm`. Why: it may expand to `pm`; `scoping` and other literal values stay allowed. Alternatives: judge only the literal `pm` (rejected: `R=pm; ORBIT_SESSION_ROLE=$R` would pass); refuse every `ORBIT_SESSION_ROLE` assignment (rejected: launchers and docs use `ORBIT_SESSION_ROLE=scoping claude /unblock`).
- Agent decision (2026-12-02, yolo): document the rule in AGENTS.md and docs/PM.md as enforced by Claude, Codex and Antigravity (whose pre-tool hooks share `judge()`), Mirror keeping it from AGENTS.md. Why: the task text said Codex keeps it from AGENTS.md, but `codex/hooks/pre-tool.mjs` runs the same judgement in adopted repositories. Alternatives: say Claude-only as the task text did (rejected: inaccurate); leave AGENTS.md unchanged (rejected: Mirror sessions need the rule in writing).
