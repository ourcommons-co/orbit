---
id: T-MXAB59JRSQSG
title: "Drain a bugbash initiative under its own policy: more attempts, an escalation ladder to the frontier model, then the operator"
type: EN
status: DONE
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
    done: true
    covers: behaviour-test
    text: "lib/router/attempts.mjs permits a third or later attempt only when the artifact's initiative carries a `bugbash:` policy and a current bugbash exception (AC2) is in force. All cap sites change: `recoveryDecision` (its `attempts.length >= 2` hold and `max_attempts === 2` check), `drainPinnedRecoveryDecision` (`attempts.length >= 2` hold, `max_attempts === 2` check, and explicit `--profile` pin handling), `beginAttempt` (its `>= 2` throw, `recovery.attempt !== 2` check, and single `RECOVERY` edge, replaced by the policy's next rung up to `maxAttempts`), `lib/router/modes.mjs` (`isException` `G5` `max_attempts` handling for scoped bugbash exceptions), and `ops/dispatch_headless.mjs` (`completeWorker` `attempts.length === 1` cap and launch routing so `--provider auto` climbs cross-vendor along the bugbash ladder, explicit `--profile` pins keep precedence, and exception withdrawal takes effect across restarted drains). Without both conditions, behaviour is unchanged. Named tests in tests/router-recovery.test.mjs: 'bugbash ladder needs the exception', 'other drains keep two attempts', and an end-to-end 'a third rung launches after two verified failures' that drives launch, failure, handoff and the next launch through beginAttempt, completeAttempt, and ops/dispatch_headless.mjs, not the decision function alone."
    check:
      command: "grep -q 'bugbash ladder needs the exception' tests/router-recovery.test.mjs && grep -q 'other drains keep two attempts' tests/router-recovery.test.mjs && grep -q 'a third rung launches after two verified failures' tests/router-recovery.test.mjs && node --test tests/router-recovery.test.mjs tests/router-modes.test.mjs tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The bugbash exception is a defined record, not today's grant `exceptions` shape (lib/router/grants.mjs FIELDS.exceptions has no surface or expiry). Specify and implement its storage (a gate-exception-style record, as the 2026-11-05 amendment item 2 describes, or a new grants store), its fields (surface `bugbash`, maxAttempts, ladder, authorized_by, reference to the seedling decision, expires_at), its withdrawal (a later record or `withdraw` ends it at once, including for a running drain at its next rung), and its enforcement (expired or withdrawn means two attempts). It is recorded only from the operator's terminal, refusing inside agent sessions as other grants do, and inspection shows it `excepted`, never `pass`. Named tests in tests/router-grants.test.mjs: 'bugbash exception expires' and 'withdrawn bugbash exception stops the next rung'."
    check:
      command: "grep -q 'bugbash exception expires' tests/router-grants.test.mjs && grep -q 'withdrawn bugbash exception stops the next rung' tests/router-grants.test.mjs && node --test tests/router-grants.test.mjs tests/router-gate-exceptions.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Ladder: attempt n runs on rung n of the policy's `ladder` (default `bugbash.ladder` in `plugin/lib/config.mjs`, tested in `tests/config.test.mjs`, editable at approval), up to `maxAttempts`; under `--provider auto` (`ops/dispatch_headless.mjs`), verified failures climb cross-vendor through the ladder, while an explicit `--profile` pin retains precedence (`drainPinnedRecoveryDecision`); each rung is passed the earlier rungs' diagnostics, branch and pull request, as `handoff` does, and restarted drains re-check exception withdrawal before launching the next rung. When the top rung fails, the task is routed to the operator with a failure packet listing every rung. Today's holds still stop the climb rather than escalate: CI pending or unknown, a failure that is not a verified implementation failure (infrastructure, requirements or access), a live predecessor. Named test: 'an infrastructure failure stops the ladder'."
    check:
      command: "grep -q 'an infrastructure failure stops the ladder' tests/router-recovery.test.mjs && node --test tests/router-recovery.test.mjs tests/config.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Challenge stop and reproducer integrity: a rung that reports the reproducer wrong, with evidence (failure class `reproducer-challenged`), stops the climb and routes to the operator. `lib/router/completion.mjs` (`freezeAcceptance` / `verifyCompletion`) handles pending `todo` reproducer un-marking so un-marking a `todo` test verifies active execution rather than skipping on `check_digest` mismatch while still detecting altered assertions. Landing guards (`plugin/lib/rule-guard.mjs` for `gh pr merge` and `ops/land.mjs` for `landing.authority: lander`) enforce landing refusal when a reproducer remains `todo` or its assertion was altered, requiring the test to be active, discovered by the project's test command, and passing on the fix's head. Named tests in tests/drain-bugbash.test.mjs: 'a challenged reproducer stops the climb', 'an edited reproducer refuses landing' and 'landing requires the reproducer active and passing'."
    check:
      command: "grep -q 'a challenged reproducer stops the climb' tests/drain-bugbash.test.mjs && grep -q 'an edited reproducer refuses landing' tests/drain-bugbash.test.mjs && grep -q 'landing requires the reproducer active and passing' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs tests/rule-guard.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Budget: each rung reserves against the policy's per-bug and per-bash budgets inside the machine usage ledger (the US$25/day target and US$75 envelope stay in force). When a non-Claude rung reports `cost_usd: null`, the budget check estimates spend from token usage / profile rate or holds the next escalation rung (`cost-unknown-budget-hold`) rather than counting unknown spend as `$0`. An exhausted budget (`budget-exhausted`) or held unknown-cost rung (`cost-unknown-budget-hold`) routes the task and never escalates. Named tests: 'an exhausted budget routes instead of climbing' and 'unknown rung cost holds escalation instead of counting as zero'."
    check:
      command: "grep -q 'an exhausted budget routes instead of climbing' tests/drain-bugbash.test.mjs && grep -q 'unknown rung cost holds escalation instead of counting as zero' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "`orbit drain <bugbash EN> --check` shows for each member its current rung, attempts left and budget left. Each dispatch note carries the policy, packs/implement-bugfix.md, the systematic-debugging skill path (EN-MXAA9Z5OQAJ3) and the earlier rungs' evidence. The drain report (`report.json` and `REPORT.md`) records per-rung rescue metrics: eligible failures, attempted escalations, and verified rescues per rung. An ordinary initiative's drain keeps 'continue once, then fail' unchanged. Named test: 'an ordinary drain keeps one continuation'."
    check:
      command: "grep -q 'an ordinary drain keeps one continuation' tests/drain-bugbash.test.mjs && node --test tests/drain-bugbash.test.mjs tests/drain.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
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
    - { kind: path, ref: "lib/router/modes.mjs" }
    - { kind: path, ref: "lib/router/recovery.mjs" }
    - { kind: path, ref: "lib/router/fallback.mjs" }
    - { kind: path, ref: "lib/router/profiles.mjs" }
    - { kind: path, ref: "lib/router/completion.mjs" }
    - { kind: path, ref: "lib/router/budget.mjs" }
    - { kind: path, ref: "ops/drain.mjs" }
    - { kind: path, ref: "ops/dispatch_headless.mjs" }
    - { kind: path, ref: "ops/router.mjs" }
    - { kind: path, ref: "ops/land.mjs" }
    - { kind: path, ref: "plugin/lib/rule-guard.mjs" }
    - { kind: path, ref: "plugin/lib/config.mjs" }
    - { kind: path, ref: "ops/bugbash_approve.mjs", from: T-MXAB597NJB5K }
  outputs:
    - { kind: path, ref: "lib/router/attempts.mjs", ac: [AC1, AC3] }
    - { kind: path, ref: "lib/router/modes.mjs", ac: [AC1, AC2] }
    - { kind: path, ref: "ops/dispatch_headless.mjs", ac: [AC1, AC3] }
    - { kind: path, ref: "tests/router-recovery.test.mjs", ac: [AC1, AC3] }
    - { kind: path, ref: "lib/router/grants.mjs", ac: [AC2] }
    - { kind: path, ref: "ops/router.mjs", ac: [AC2] }
    - { kind: path, ref: "tests/router-grants.test.mjs", ac: [AC2] }
    - { kind: path, ref: "lib/router/completion.mjs", ac: [AC4] }
    - { kind: path, ref: "plugin/lib/rule-guard.mjs", ac: [AC4] }
    - { kind: path, ref: "ops/land.mjs", ac: [AC4] }
    - { kind: path, ref: "ops/drain.mjs", ac: [AC5, AC6] }
    - { kind: path, ref: "tests/drain-bugbash.test.mjs", ac: [AC4, AC5, AC6] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC7] }
  effects:
    writes:
      - "lib/router/attempts.mjs"
      - "lib/router/modes.mjs"
      - "lib/router/grants.mjs"
      - "lib/router/completion.mjs"
      - "lib/router/recovery.mjs"
      - "lib/router/fallback.mjs"
      - "ops/drain.mjs"
      - "ops/dispatch_headless.mjs"
      - "ops/router.mjs"
      - "ops/land.mjs"
      - "plugin/lib/rule-guard.mjs"
      - "plugin/lib/config.mjs"
      - "tests/config.test.mjs"
      - "tests/router-grants.test.mjs"
      - "tests/router-recovery.test.mjs"
      - "tests/router-modes.test.mjs"
      - "tests/drain-bugbash.test.mjs"
      - "tests/rule-guard.test.mjs"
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 20.146064, session: b31937e8-3b55-43a6-a3dc-27208942b195, usage: { input: 334, cache_creation: 512446, cache_read: 57801101, output: 224247 }, context_pct: 52.7 }
---

The bash phase's policy. Today a drain continues a failed task once, then fails it (docs/DRAIN.md, 'Retry is its own rule'). The Router's controller hard-holds at two attempts across `recoveryDecision`, `drainPinnedRecoveryDecision`, and `beginAttempt` in `lib/router/attempts.mjs`, `isException` (`G5` `max_attempts === 2`) in `lib/router/modes.mjs`, and `completeWorker` in `ops/dispatch_headless.mjs`. So a policy block or a grant alone cannot enable the ladder; the controller and headless dispatch handoff must change, behind a scoped operator exception, alongside reproducer `todo` digest handling (`lib/router/completion.mjs`), landing enforcement (`plugin/lib/rule-guard.mjs`, `ops/land.mjs`), unknown-cost budget holds (`cost-unknown-budget-hold`), and per-rung rescue report metrics.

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
Operator decision (2026-12-07): point Router CLI and config writes to existing ops/router.mjs and plugin/lib/config.mjs + tests/config.test.mjs, scope drainPinnedRecoveryDecision, lib/router/modes.mjs (G5 max_attempts), and ops/dispatch_headless.mjs (--provider auto climbs, --profile pin precedence, restarted drain withdrawal checks) in AC1/AC3/spec, add lib/router/completion.mjs + plugin/lib/rule-guard.mjs + ops/land.mjs for reproducer todo un-marking and landing enforcement in AC4/spec, and require cost-unknown-budget-hold plus per-rung rescue metrics in AC5/AC6 per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over leaving nonexistent path refs, partial 2-attempt caps, skipped todo digests, unguarded merges, or $0 unknown-cost accounting).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).

## Agent decisions

- Agent decision (2026-12-08, yolo): the bugbash exception is a new grant kind (`orbit router grant bugbash`), G5-shaped (gate G5, surface bugbash, scope bugbash-ladder, verdict excepted, seat operator) in its own store `.orbit/router/bugbash-exceptions.json`, kept out of `request.mjs` STORES; a later record supersedes. Why: it reuses the grants history, lock, agent-session refusal and `gateGaps` expiry checks, and no route request depends on it. Alternatives: a line in gates.jsonl via `gate except` (rejected: G5 records are per harness surface and carry no initiative or ladder); extending FIELDS.exceptions (rejected: that shape has no surface or expiry, as AC2 says).
- Agent decision (2026-12-08, yolo): the ladder is in force only in the initiative's own drain (ORBIT_DRAIN_ID equals the initiative's id in lower case), and only for a member whose criteria name its pending reproducer. Why: the operator scoped the exception to bugbash drains, and an RS or re-triaged BF has no reproducer to gate a rung (Socrates F1, F2). Alternatives: any launch of a member (rejected: a standalone dispatch would climb outside the bash); every member (rejected: an RS never climbs per docs/research/bugbash-method.md).
- Agent decision (2026-12-08, yolo): under an in-force ladder `completeWorker` records the rung and starts nothing; the drain schedules every rung. Why: one scheduler keeps the drain's note, STOP, worker limit and budget on every rung (Socrates F11). Alternatives: the monitor hands off as for two attempts (rejected: untracked rungs and dispatch_refused blocks in the drain); both (rejected: split scheduling).
- Agent decision (2026-12-08, yolo): a rung the Router does not find eligible is skipped without spending an attempt. Why: docs/research/bugbash-method.md's Ineligibility rule; holding would stall high-consequence bugs at rung 1 (Socrates F5). Alternatives: hold (rejected: the ladder never climbs); fall back to RECOVERY[from] (rejected: leaves the operator's ladder).
- Agent decision (2026-12-08, yolo): a null-cost rung holds its own bug's next rung (`cost-unknown-budget-hold`) and counts at its reserve in the bash total; Claude and Antigravity rungs record their reported list-price cost. Why: AC5 and the 2026-12-07 operator decision require estimate-or-hold, and Orbit has no rate for Codex tokens. Alternatives: charge the reserve and climb, as the method proposes (rejected: contradicts AC5); count it as $0 (rejected: forbidden).
- Agent decision (2026-12-08, yolo): an explicit `--profile` pin keeps precedence by taking the ladder's attempts on the pinned profile, never climbing. Why: AC1 and AC3 require the pinned cap site to change with the pin keeping precedence; the pin is the operator's choice over routing. Alternatives: pinned drains keep two attempts (rejected: leaves a listed cap site unchanged); the pin climbs the ladder (rejected: overrides the pin).
- Agent decision (2026-12-08, yolo): the activation's `recovery.max_attempts: 2` is read as "bounded recovery is authorized" and still required; the ladder's cap comes from the policy and the exception. Why: activations always write 2, so it cannot carry a per-initiative cap; the exception does. Alternatives: drop the check under a ladder (rejected: a ladder would run without recovery authorized); require max_attempts to equal the cap (rejected: never true).
- Agent decision (2026-12-08, yolo): the lander's reproducer hold rests on the pinned head's green ci-ok for "passing" and checks active, unaltered and discovered itself; the rule guard also runs the test on the head. Why: a ready head has ci-ok green, and the pre-screen runs every changed test file, so an un-marked test ran there (Socrates F3). Alternatives: the lander runs each test (rejected: the lander builds merge-tree batches without a checkout of each head); no lander check (rejected: AC4 names ops/land.mjs).
