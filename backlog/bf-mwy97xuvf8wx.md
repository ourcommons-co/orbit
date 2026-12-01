---
id: BF-MWY97XUVF8WX
title: Hook envelopes can terminate shared harness version probes before enrollment or fallback
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A 7 second first Codex version read survives the configured durable-plan hook envelope; an explicit durable-plan fallback completes when a version probe times out. Named enclosing-hook regressions fail before the fix; bounded timeout failures leave no poisoned version cache.
    check:
      command: "grep -q 'a slow first Codex version read survives the durable-plan hook envelope' tests/durable-plan-codex-capability.test.mjs && node --test tests/durable-plan-codex-capability.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/harness-version.mjs }
  outputs:
    - { kind: path, ref: lib/durable-plan-codex-capability.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/hooks/hooks.json, ac: [AC1] }
  effects:
    writes: [ lib/durable-plan-codex-capability.mjs, plugin/hooks/hooks.json, tests/durable-plan-codex-capability.test.mjs ]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a23075-e7a8-7cc2-bcb8-8c09b7f83d13, usage: { input: 61974, cache_read: 615040, output: 5824 }, context_pct: 28.1 }
---

## Review note (2026-11-27, checked at the head after #1584)

The spec block was complete. Two things changed.

AC1's check ran two whole test files, which pass today with nothing done; its text asks for "named enclosing-hook
regressions" but named none. It now requires the tests 'a slow first Codex version read survives the durable-plan
hook envelope' (tests/durable-plan-codex-capability.test.mjs) and 'Morse enrollment completes or falls back when a
version probe times out' (tests/morse-claude.test.mjs). It fails today.

The tier hint said standard beside a high consequence (it writes plugin/hooks/hooks.json); it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

The shared harness version probe permits 15 s, but Morse SessionStart hooks have a 15 s total envelope and Codex durable-plan generated hooks have only 5 s. A slow first launch can be killed by the outer hook before enrollment or a timeout fallback is returned. Align the hook and child latency budgets, with enclosing-hook regressions.


## Evidence and scope

Found during T-MWY2FDUHFAZW's sibling search. `hookConfiguration()` in lib/durable-plan-codex-capability.mjs emits `timeout: 5`, while plugin/hooks/hooks.json gives Morse SessionStart `timeout: 15`. Both enclose work that can spend 15 seconds reading the version alone. The direct discovery/enrollment tests do not enforce those provider hook envelopes. Investigate caller budgets and preserve bounded, best-effort behavior; do not change the shared bound to conceal the mismatch.

## Tests that prove it

- Reproduce with the actual configured enclosing timeout and a seven-second fixture executable, not just a direct function call.
- Inject a never-answering version probe and assert that the enclosing hook can report its fallback and finish enrollment without storing null as a successful cache entry.
- Run the regression on parent code first, record the cause and consult the routed design map before fixing it.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.

## Investigation (2026-12-01)

- Parent: `4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab`. Before changing runtime code, ran `node --test --test-name-pattern='a slow first Codex|a durable-plan version timeout' tests/durable-plan-codex-capability.test.mjs`: both new tests failed with `configured hook envelope expired`, status null, SIGKILL, empty stdout. The runner executes the emitted command and kills its process group at the configured 5 s limit.
- Root-cause hypothesis, recorded before the fix: `lib/durable-plan-codex-capability.mjs:13` gives the enclosing hook 5 s, but `discover()` at line 44 permits 15 s for the version probe and `readClientControls()` at line 60 permits another 2.5 s. The enclosing timer therefore kills the process before it can restore the plan or report the bounded timeout fallback. Confirmation: keeping both child bounds intact and budgeting their sum plus existing hook overhead should make both enclosing regressions pass. Refutation: either regression still cannot return with that budget.
- The clean-slate reconciliation retires the routed design map and Morse; neither is recreated. The current Claude plugin hooks do not invoke harness version discovery, so `plugin/hooks/hooks.json` needs no change.
- Sibling search: inspected the shared-bound callers in `lib/router/`, `lib/tools.mjs`, `lib/antigravity-adapter.mjs`, and the `plugin/` and `codex/` hook entry points. All three generated Codex events share this configuration; the native Router guard already uses its own 1.5 s bound. No additional enclosing-hook mismatch was found.

## Agent decisions

Agent decision (2026-12-01, yolo): Derive the Codex hook envelope from the unchanged 15 s version bound plus the 2.5 s app-server bound and 5 s for hook overhead, rounded up to 23 s. Why: permits first-launch discovery and explicit timeout fallback while retaining bounded execution. Alternatives: shorten the shared version bound (rejected: breaks slow first launches and violates scope); introduce a version cache or asynchronous discovery (rejected: adds state and lifecycle complexity beyond the timeout mismatch).

## Fix and verification

The hypothesis is confirmed: with only the outer budget increased and the existing app-server bound named for reuse, both enclosing regressions pass. The seven-second executable restores and attaches the authorized thread; the never-answering executable is killed by the unchanged 15 s child bound, emits an explicit fallback, leaves the plan and delivery cache byte-identical, and permits successful attachment on the next healthy probe. Codex does not maintain a version cache; the regression verifies no timeout result poisons delivery or subsequent discovery.

AC1's exact check passed (9 tests). Clock-coordination, child-status and static-safety checks passed (69 tests). The affected-file selection is run separately. AC2's local mark remains unset: closure is conditional on final-head `ci-ok`, whose run ID, SHA and result belong in the PR body. Per the operator-reviewed dispatch gate, the PR must remain open with auto-merge disabled for operator inspection. Full-suite merge-push evidence follows that inspection and merge.

The durable lesson is captured by the enclosing-hook tests: a bounded child probe still needs an outer envelope that leaves time to return its result or fallback.

## Found work and affected-test results

The 37-file affected selection completed: 915 tests, 913 passed and two failed outside the changed code. A serial recheck of `tests/plan-select.test.mjs` and `tests/router-child-request.test.mjs` completed with 81/83 passing and the same two failures. AC1 and both new enclosing-hook regressions passed in the affected run. These failures remain explicit local limitations; final-head CI is still required.

- BF-MX4E94DI6T9O — Return a bounded child concurrency verdict when parent requests race. The race test parses empty stdout as JSON. Direct subprocess reproduction exposed exit 1 and `state lock busy` on one parent request while the other succeeds; it is unrelated to the Codex hook envelope.
- BF-MX4E9H1DSRUS — Make the initial-fetch drain regression finish its held workers. The affected run hit the 90 s fixture envelope after a and b landed; the serial recheck instead timed out awaiting b at plan-select.test.mjs:377. This follows the completed initial-fetch retry fix and needs its own deterministic investigation.

Agent decision (2026-12-01, yolo): Record both reproduced concurrency failures as found work in this PR and keep the hook fix scoped to its proven cause. Why: parent-lock contention and drain worker progress are independent of the generated Codex timeout. Alternatives: alter unrelated concurrency code without a deterministic regression (rejected: broadens control-plane risk beyond the evidence); hide the failures by raising test timeouts or dropping selected files (rejected: loses verification evidence).
