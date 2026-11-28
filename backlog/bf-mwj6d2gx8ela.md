---
id: BF-MWJ6D2GX8ELA
title: Let a declared-small task reach the small profiles from headless dispatch, and never route above ordinary
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A complete, low-consequence task whose spec says `complexity: small` but whose launch does not meet the small-fix contract is classified `ordinary` (reason naming the downgrade), not `unknown`, so it never falls back above ordinary work. tests/router-practical.test.mjs has a case that fails before the change (today it is `small-fix-contract-incomplete`, then the capable default)."
    check: { command: "node --test tests/router-practical.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "A decision on how a headless launch can be reversible is recorded in this task, and the chosen path is implemented and tested. For example, Codex headless launches of a `small` task with no network need run under the `workspace-write` sandbox, so characterization's reversibility holds and the small profiles (Beam low, Flash low, Sol low) are eligible. Either a routed preview of a small task shows a small-class profile, or the task records why none can be reached and the operator agrees."
    check: { command: "node --test tests/router-practical.test.mjs tests/dispatch-headless.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/characterization.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
  outputs:
    - { kind: path, ref: lib/router/characterization.mjs, ac: [AC1] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC2] }
  effects:
    writes: [lib/router/characterization.mjs, ops/dispatch_headless.mjs, docs/ROUTER.md, tests/router-practical.test.mjs, tests/dispatch-headless.test.mjs]
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f1c8-f619-75a0-b0ac-4734dd36cb07, usage: { input: 228953, cache_read: 16577664, output: 40594 }, context_pct: 89.7 }
---

Found by T-MWIJUI0XQWFL (M1) on 2026-11-16. `orbit router request BF-MVUSUKMEAZY0 --role implement --boundary headless
--tool read --tool shell --tool edit --permission unrestricted-write` classified the task, whose spec says
`complexity: small`, as `unknown` with reason `small-fix-contract-incomplete`. Jev returned `jev-insufficient-margin`,
so the policy kept the capable default, `sol-high`.

The cause is in lib/router/characterization.mjs:17. Reversibility holds only when every permission is `workspace-write`
or `read-only`, and ops/dispatch_headless.mjs (~:270) declares `unrestricted-write` whenever the yolo flags are present,
which is every headless dispatch here. The small-fix contract (characterization.mjs:47-48) needs a reversible launch,
so no headless task can be `small`. The small profiles are therefore unreachable, and a task honestly marked small
routes above an ordinary one.

AC1 is the safe quick fix. AC2 is the real one, and it is a design question: which headless launches can drop to a
sandboxed write permission, without breaking the tasks that need network or writes outside the worktree. Record the
decision before building it.

Use an offline Codex workspace for scoped, low-risk small tasks with declared local capabilities and independent local checks. The decision carries the sandbox through headless execution, including projects that normally enable YOLO. The current writable Mirror grant remains unrestricted.
