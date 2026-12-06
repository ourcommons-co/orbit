---
id: BF-MWUB8O0GFVBJ
title: Verify project command controls before each unrouted writable Codex start
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 8
depends_on: [BF-MW3DJISP8OAW, BF-MX4M8CAQI650]
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a project declaring required command controls, an unrouted writable Codex start uses the exact lane checkout, final flags and effective CODEX_HOME, including the default ~/.codex. With Codex G1 inconclusive, the ordinary fixed fallback passes only when the checks pass in that worktree. A main-checkout pass cannot substitute. Cover ordinary fixed, shadow and automatic fallback, a relocated home, an unprotected project, read-only launches, and the existing routed dedicated-home requirement."
    check: { command: "grep -Fq 'fixed Codex: fixed fallback' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: fixed fallback' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "Resolve the Codex executable once per start from the effective launch environment. Use its resolved absolute executable for version discovery, native inspection, rule evaluation and provider spawn. Record path and version in the per-start run record, including a refusal when knowable. Two distinguishable installations and a PATH or symlink change between dispatch and start prove that a different binary cannot run under an earlier proof. If the executable changes, inspect the new identity before use or refuse."
    check: { command: "grep -Fq 'fixed Codex: same executable' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: same executable' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: regression-test
    text: "At the last provider-start boundary, the monitor repeats inspection immediately before spawn. Every retry, resume and continuation repeats it against the effective executable, home, flags and current worktree. Cover fresh and persisted older run records as well as a session reopened by a managed client. Changing a hook or executable after dispatch, or between attempts, prevents an unattended start."
    check: { command: "grep -Fq 'fixed Codex: monitor recheck' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: monitor recheck' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: regression-test
    text: "After verifying the reviewed project controls, feed the lane production-guard.sh its synthetic native PreToolUse force-push payload over stdin and require its documented refusal exit and expected denial reason. Feed the identical command tokens as data to the resolved Codex execpolicy check using the lane safety.rules. Require forbidden and the matching force-push rule. A crash, unrelated failure, warning, allow, empty match or unreadable response fails inspection. Fixtures prove zero Git invocations and zero model turns during both denial probes."
    check: { command: "grep -Fq 'fixed Codex: offline denials' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: offline denials' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    covers: regression-test
    text: "A control inspection that times out is retried a bounded number of times, each attempt with its own timeout, and the attempts are recorded; a failed check is never retried into a pass. A failed or indeterminate control check, or one still timed out after the last retry, refuses an unattended headless dispatch, drain, BATCH worker or continuation. A directly operator-opened interactive session displays the failed control, worktree and executable before offering a deliberate continue or cancel decision. Cancel and no answer launch nothing. A TTY or restored interactive session alone cannot authorize an unattended continuation or resume to continue. An attended continuation is confined to that invocation and does not grant trust or a gate pass."
    check: { command: "grep -Fq 'fixed Codex: attendance' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: attendance' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC6
    done: true
    covers: regression-test
    text: "Report the affected control paths and compare protected bytes and history at the reviewed main checkout, merge base, lane HEAD and working tree. Distinguish upstream-only drift on a behind branch from a task-side control edit. Call the change intentional only when the declared task scope or reviewed diff supports it. Report mixed, uncommitted or unverifiable differences explicitly. A merely behind branch with identical controls can pass. Neither category silently waives a failed check."
    check: { command: "grep -Fq 'fixed Codex: drift attribution' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: drift attribution' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC7
    done: true
    covers: regression-test
    text: "A pre-dispatch or monitor-time guard refusal carries one machine-readable infrastructure reason through the run, drain ledger, status and report. Name the failed control and actionable cause. Keep the task pending without consuming a failed task attempt, worker retry or recovery escalation, including after drain restart. Avoid repeatedly redispatching the same unresolved condition. A real failure after the worker started still counts normally."
    check: { command: "grep -Fq 'fixed Codex: infrastructure refusal' tests/fixed-codex-project-guards.test.mjs && node --test --test-name-pattern='fixed Codex: infrastructure refusal' tests/fixed-codex-project-guards.test.mjs", expected_exit: 0 }
  - id: AC8
    covers: suite-green
    text: The repository suite passes in CI.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/project-guards.mjs }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/drain.mjs }
  outputs:
    - { kind: path, ref: lib/router/project-guards.mjs, ac: [AC1, AC2, AC4, AC6] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1, AC2, AC3, AC5, AC7] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC7] }
    - { kind: path, ref: tests/fixed-codex-project-guards.test.mjs, ac: [AC1, AC2, AC3, AC4, AC5, AC6, AC7] }
  effects:
    writes: [lib/router/**, lib/durable-plan-codex-capability.mjs, ops/dispatch_headless.mjs, ops/drain.mjs, ops/agents.zsh, chain/**, tests/fixed-codex-project-guards.test.mjs, tests/codex-hooks.test.mjs, tests/codex-trust-write.test.mjs, tests/*router*, tests/*dispatch*, tests/*drain*, tests/*chain*, docs/ROUTER-ADOPTING.md, changelog.d/bf-mwub8o0gfvbj.md]
    changes: [cli-surface, run-log]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: frontier }
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 12.061256, session: e217adbc-e051-4000-8566-4dac1b6c26b7, usage: { input: 258, cache_creation: 347090, cache_read: 31840421, output: 145771 }, context_pct: 36.1 }
---

The operator withdrew Codex G1. A drain pinned to Codex can still take the fixed fallback and use the operator's trusted home. PR #1509 added project checks to writable routed launches. The fixed return from `siteRoute` and the `if (route)` / `if (run.route)` guards in headless launch and monitor leave the fixed path outside that protection. A linked worktree can also differ from main even when main's inspection succeeds.

The motivating machine resolves either `~/.local/bin/codex` (0.170.0) or `/opt/homebrew/bin/codex` (0.160.0) depending on PATH. Use two harmless executable fixtures in CI and assert the observed version, inspector and spawn identity. Inspect the exact worktree and home used at execution. Reuse the routed control inspection, separating the dedicated-home requirement from checks that apply to both kinds of launch. Exercise the actual headless monitor, wake/resume, interactive entry point and drain accounting using fixtures.

The adopter's offline proof has two independent verdicts. The production hook's documented refusal exit is 2. Invoke the reviewed hook directly with data, and pass the same command as argv data to the policy evaluator. Only reviewed controls are eligible to execute during preflight. Keep adopter-specific hook paths, expected outcomes and test inputs in the project's declared controls or adapter. The offline checks are evidence for this start decision and do not qualify a live G1 pass.

For a differences report, use the branch's merge base to attribute each control-path change. A behind branch and a task edit can coexist. Leave intent unknown if the available evidence cannot distinguish it. Surface that finding to the operator without rewriting or rebasing the lane.

**Operator hold, released.** The operator held this task at minting and released it on 2026-11-25. Dispatch stays the operator's. Bounded workspace-write qualification is separate. Worker-home trust, G1 records, activations and live provider tests are outside this task.

Related work: Orbit PR #1509 (routed project guards, already merged) and BF-MW3DJIGHR527 (seedling-specific policy inspection).

Agent decision (2026-11-24, yolo): Park the task as DEFERRED until the operator releases it. Why: the operator requested a backlog entry without starting work. Alternatives: TODO (rejected: eligible for selection); IN_PROGRESS (rejected: no implementation was authorized).

Agent decision (2026-11-25, yolo): Add the bounded retry of a timed-out inspection to AC5 at release, with the retry count left to the implementer. Why: the operator released the task with that addition, and a busy machine can time out a healthy inspection. Alternatives: leave AC5 as minted (rejected: the operator asked for the retry); fix the retry count here (rejected: no measurement supports one).


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.

## Root cause (2026-12-05)

Hypothesis, stated before the fix: an unrouted writable Codex start never reaches the project-guard check. The check is
reached only through a Router route. It would be confirmed if a fixed headless Codex start in a project with `.codex`
controls launched while the lane was untrusted in the home it runs in. It would be refuted if that start were already
refused.

Reproduction: `node --test --test-name-pattern='fixed Codex: fixed fallback' tests/fixed-codex-project-guards.test.mjs`
against the unfixed `ops/dispatch_headless.mjs` failed with `AssertionError: the fixed start is refused`. The launch
returned a run and started its monitor. The default home trusted only the main checkout. The hypothesis is confirmed.

Evidence that localises it:
- `ops/dispatch_headless.mjs` launch ran `requireProjectGuards` only inside `if (route)`. A fixed start, a shadow start
  and an automatic-fallback start have `route === null`.
- The monitor rechecked only inside `if (run.route)`.
- `siteRoute` (lib/router/launch-site.mjs) returns early with `routed: false` for fixed mode and for fallbacks. The
  launch-site CLI returned 0 in fixed mode before any check, so BATCH units and the interactive wrapper were unguarded too.
- `requireProjectGuards` bundled the dedicated-home requirement with the checks every start needs. A fixed start, which
  runs in `~/.codex`, therefore had no check it could pass.
- Every check spawned `codex` by name, so version, inspection, rules and spawn could each resolve a different binary.

Fix: `lib/router/project-guards.mjs` now separates the shared checks from the routed-only dedicated home, through
`verifyCodexStart`. Each start resolves one Codex executable, and its absolute path is used for `--version`, the native
inspection, `execpolicy` and the spawn. Dispatch, the monitor (immediately before spawn) and the launch-site CLI call
it for every writable Codex start. The monitor refuses when the executable or the controls changed since dispatch.
Refusals carry one infrastructure reason, which the drain counts as no attempt. The regression test now passes.

Siblings searched: `ops/router.mjs guard-check`, `lib/router/managed-child.mjs`, `ops/router_benchmark.mjs` and
`chain/antigravity-agent.mjs` call `requireProjectGuards` for routed starts only, by design, and keep its dedicated-home
check. `ops/brainstorm.mjs` (seedling Codex) has its own checks under BF-MW3DJIGHR527. No new sibling was found.

Agent decision (2026-12-05, yolo): Declare a project's offline denial probes in a reviewed control, `.codex/hooks/orbit-denials.json`. Why: it is compared with main byte for byte like any hook, so only reviewed controls run during preflight, and it needs no config schema change. Alternatives: a `router.commandControls` key in `.orbit/config.json` (rejected: needs a config schema and docs change outside this task's scope); the adapter (rejected: an adapter is code, and the probes are data the project reviews with its hooks).

Agent decision (2026-12-05, yolo): Try a timed-out inspection 3 times in all, each attempt with its own bound (4 s by default; `ORBIT_GUARD_TIMEOUT_MS` lowers it for tests). Why: one retry covers a busy moment, and two keep a start's worst case under half a minute. Alternatives: 2 attempts (rejected: a busy machine can time out twice); 5 attempts (rejected: a stuck client delays every unattended start by over a minute).

Agent decision (2026-12-05, yolo): Treat a Codex start as writable unless its flags pin `--sandbox read-only`. Why: without a sandbox flag the effective home's config decides, and Orbit cannot see it. Alternatives: treat no flag as read-only (rejected: a home that defaults to workspace-write would skip the check); check read-only starts too (rejected: they cannot write, and the task excludes them).

Agent decision (2026-12-05, yolo): On a change of executable or controls between dispatch and start, the monitor refuses instead of re-inspecting and continuing. Why: AC3 says a change after dispatch prevents an unattended start, and a new dispatch inspects the new identity before use. Alternatives: re-inspect the new binary and continue (rejected: an unattended start would run a binary nobody dispatched); ignore the change when the new one passes (rejected: same reason).

Agent decision (2026-12-05, yolo): The drain holds a task refused for infrastructure while a fingerprint of the refused condition (`guardCondition`) is unchanged, and treats the refusal as an uncounted attempt row. Why: the hold survives a restart through attempts.jsonl and releases by itself once the operator changes the controls, the executable or the home's trust files. Alternatives: the existing three-strike `dispatch_refused` count (rejected: it lives in memory and is lost on restart, and it redispatches the same condition three times); hold until the operator clears it by hand (rejected: there is no clearing command, and the condition can be recomputed). 