---
id: T-MXAB59JRSQSG
title: "Drain a bugbash initiative under its own policy: more attempts, an escalation ladder to the frontier model, then the operator"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - T-MXAB597NJB5K
  - EN-MXAA9Z5OQAJ3
  - BF-MXAA9YWXINZK
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "lib/router/attempts.mjs permits a third or later attempt only when the artifact's initiative carries a `bugbash:` policy and a current bugbash exception (AC2) is in force. Both caps change: `recoveryDecision` (its `attempts.length >= 2` hold and its `max_attempts === 2` check) and `beginAttempt` (its `>= 2` throw, its `recovery.attempt !== 2` check and its single `RECOVERY` edge, replaced by the policy's next rung). Without both conditions, behaviour is unchanged. Named tests in tests/router-recovery.test.mjs: 'bugbash ladder needs the exception', 'other drains keep two attempts', and an end-to-end 'a third rung launches after two verified failures' that drives launch, failure, handoff and the next launch through beginAttempt and completeAttempt, not the decision function alone."
    check:
      command: "grep -q 'bugbash ladder needs the exception' tests/router-recovery.test.mjs && grep -q 'other drains keep two attempts' tests/router-recovery.test.mjs && grep -q 'a third rung launches after two verified failures' tests/router-recovery.test.mjs && node --test tests/router-recovery.test.mjs tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "The bugbash exception is a defined record, not today's grant `exceptions` shape (lib/router/grants.mjs FIELDS.exceptions has no surface or expiry). Specify and implement its storage (a gate-exception-style record, as the 2026-11-05 amendment item 2 describes, or a new grants store), its fields (surface `bugbash`, maxAttempts, ladder, authorized_by, reference to the seedling decision, expires_at), its withdrawal (a later record or `withdraw` ends it at once, including for a running drain at its next rung), and its enforcement (expired or withdrawn means two attempts). It is recorded only from the operator's terminal, refusing inside agent sessions as other grants do, and inspection shows it `excepted`, never `pass`. Named tests in tests/router-grants.test.mjs: 'bugbash exception expires' and 'withdrawn bugbash exception stops the next rung'."
    check:
      command: "grep -q 'bugbash exception expires' tests/router-grants.test.mjs && grep -q 'withdrawn bugbash exception stops the next rung' tests/router-grants.test.mjs && node --test tests/router-grants.test.mjs tests/router-gate-exceptions.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Ladder: attempt n runs on rung n of the policy's `ladder` (default `bugbash.ladder` in config, editable at approval), up to `maxAttempts`; each rung is passed the earlier rungs' diagnostics, branch and pull request, as `handoff` does. When the top rung fails, the task is routed to the operator with a failure packet listing every rung. Today's holds still stop the climb rather than escalate: CI pending or unknown, a failure that is not a verified implementation failure (infrastructure, requirements or access), a live predecessor. Named test: 'an infrastructure failure stops the ladder'."
    check:
      command: "grep -q 'an infrastructure failure stops the ladder' tests/router-recovery.test.mjs && node --test tests/router-recovery.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: behaviour-test
    text: "Challenge stop and reproducer integrity: a rung that reports the reproducer wrong, with evidence (failure class `reproducer-challenged`), stops the climb and routes to the operator. Landing requires the reproducer to be active: its pending marker removed, the test discovered by the project's test command and passing on the fix's head. Any other change to its assertion refuses landing. Named tests in tests/drain-bugbash.test.mjs: 'a challenged reproducer stops the climb', 'an edited reproducer refuses landing' and 'landing requires the reproducer active and passing'."
    check:
      command: "grep -q 'a challenged reproducer stops the climb' tests/drain-bugbash.test.mjs && grep -q 'an edited reproducer refuses landing' tests/drain-bugbash.test.mjs && grep -q 'landing requires the reproducer active and passing' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: behaviour-test
    text: "Budget: each rung reserves against the policy's per-bug and per-bash budgets inside the machine usage ledger (the US$25/day target and US$75 envelope stay in force). An exhausted budget routes the task with `budget-exhausted` and never escalates. Named test: 'an exhausted budget routes instead of climbing'."
    check:
      command: "grep -q 'an exhausted budget routes instead of climbing' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: behaviour-test
    text: "`orbit drain <bugbash EN> --check` shows for each member its current rung, attempts left and budget left. Each dispatch note carries the policy, packs/implement-bugfix.md, the systematic-debugging skill path (EN-MXAA9Z5OQAJ3) and the earlier rungs' evidence. An ordinary initiative's drain keeps 'continue once, then fail' unchanged. Named test: 'an ordinary drain keeps one continuation'."
    check:
      command: "grep -q 'an ordinary drain keeps one continuation' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs tests/drain.test.mjs"
      expected_exit: 0
  - id: AC7
    covers: docs-updated
    text: "docs/DRAIN.md 'Retry is its own rule' and docs/ROUTER.md 'Bounded recovery' name the bugbash exception and its limits. docs/BUGBASH.md `## Bash` describes the ladder, the stops and the budget. docs/CONFIG.md documents `bugbash.ladder`. changelog.d/t-mxab59jrsqsg.md has one bullet."
    check:
      command: "grep -q 'bugbash' docs/DRAIN.md && grep -q 'bugbash' docs/ROUTER.md && grep -q '^## Bash' docs/BUGBASH.md && grep -q 'bugbash.ladder' docs/CONFIG.md && test -f changelog.d/t-mxab59jrsqsg.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "lib/router/attempts.mjs" }
    - { kind: path, ref: "lib/router/recovery.mjs" }
    - { kind: path, ref: "lib/router/fallback.mjs" }
    - { kind: path, ref: "lib/router/profiles.mjs" }
    - { kind: path, ref: "ops/drain.mjs" }
    - { kind: path, ref: "ops/bugbash_approve.mjs", from: T-MXAB597NJB5K }
  outputs:
    - { kind: path, ref: "lib/router/attempts.mjs", ac: [AC1, AC3] }
    - { kind: path, ref: "tests/router-recovery.test.mjs", ac: [AC1, AC3] }
    - { kind: path, ref: "lib/router/grants.mjs", ac: [AC2] }
    - { kind: path, ref: "tests/router-grants.test.mjs", ac: [AC2] }
    - { kind: path, ref: "tests/drain-bugbash.test.mjs", ac: [AC4, AC5, AC6] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC7] }
  effects:
    writes:
      - "lib/router/attempts.mjs"
      - "lib/router/grants.mjs"
      - "tests/router-grants.test.mjs"
      - "lib/router/recovery.mjs"
      - "lib/router/fallback.mjs"
      - "ops/drain.mjs"
      - "ops/router_grant.mjs"
      - "lib/config.mjs"
      - "tests/router-recovery.test.mjs"
      - "tests/drain-bugbash.test.mjs"
      - "docs/DRAIN.md"
      - "docs/ROUTER.md"
      - "docs/BUGBASH.md"
      - "docs/CONFIG.md"
      - "changelog.d/t-mxab59jrsqsg.md"
    changes: [config-schema, run-log, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

The bash phase's policy. Today a drain continues a failed task once, then fails it (docs/DRAIN.md, 'Retry is its own rule'). The Router's controller hard-holds at two attempts: lib/router/attempts.mjs `recoveryDecision` returns 'two worker attempts used; operator report required' and requires `activation.recovery.max_attempts === 2`. So a policy block or a grant alone cannot enable the ladder; the controller must change, behind a scoped operator exception.

This is a deliberate, scoped departure from recorded decisions. It must stay scoped and visible:
- Routing spec docs/superpowers/specs/2026-11-02-model-routing-design.md, 2026-11-16 remediation: "Persist the shared drain/router two-attempt allowance across restarts… A second failed attempt stops with a concrete report."
- Operator decision (2026-11-05) amendment item 1: cascades stay off; item 4: "Recovery routing (G5, R09, R10) stays manual." Both still hold for every non-bugbash drain.
- The spec's "no monotonic effort ladder is justified" (PostTrainBench row). The ladder is therefore the operator's explicit exception, logged `excepted` and never presented as a passed gate. `excepted` records permission, not effectiveness: treat the ladder as an authorized, unproven experiment and keep per-rung outcomes so rescue can be measured. Record outcomes per rung so that `orbit chain briefs-report` and the drain report can show whether higher rungs rescue.

Depends on EN-MXAA9Z5OQAJ3 (the systematic-debugging skill every rung loads) and BF-MXAA9YWXINZK (skill sync into routed Codex and Antigravity worker homes, so rungs on other harnesses load the same skills).

## Decisions carried from the seedling

Operator decision (2026-12-05): the bash is a bug-only EN initiative (fix BFs plus investigation tasks where the cause is unknown), drained under its own bugbash policy for skills, retries and routing (chosen over mixing in the project tasks the bugs touch, and over a staged reproduce→fix→verify chain per bug).
Operator decision (2026-12-05): "We need more attempts per problem being permitted, and a clear escalation ladder that takes it up the chain in terms of agent sophistication/frontier grade until our best model can't crack it, then it surfaces to operator."
Operator decision (2026-12-05): the ladder is a scoped operator exception for bugbash drains only, recorded with an expiry and logged as `excepted`, never `pass`. A hunt-written failing reproducer gates every rung, and a per-bug and per-bash budget sits inside the machine envelope. Other drains keep the two-attempt allowance and 'cascades stay off' (chosen over starting every bug on the frontier, and over lifting the cap for every drain).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
