---
id: T-MX5MVL4123LA
title: Refuse agent-set ORBIT_SESSION_ROLE=pm and ORBIT_ADMISSION_BY in the rule-bypass guard
status: TODO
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
