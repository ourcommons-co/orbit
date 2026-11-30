---
id: EN-MWYQJ5VS8AMC
title: Isolate remaining brainstorm test subprocess environments
type: EN
kind: refactor
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: agent, run: bf-mwrsqzb0k6sp-20261127T084203Z-7332, unit: 1 }
spec:
  inputs:
    - { kind: path, ref: tests/ops-brainstorm.test.mjs }
    - { kind: path, ref: tests/helpers/hermetic-env.mjs }
  outputs:
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/ops-brainstorm.test.mjs]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "Remaining brainstorm agent-guard and seedling metadata Node children construct environments with hermeticEnv; existing status, path-safety and diagnostic assertions pass unchanged, including with inherited conflicting color settings. A source-level pin prevents these calls from losing their explicit env."
    check:
      command: "env NO_COLOR=1 FORCE_COLOR=1 node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cd2-df15-7ea3-a996-c9b6165a0f8a, usage: { input: 60798, cache_read: 1147392, output: 3899 }, context_pct: 15.3 }
---

Sibling search for BF-MWRSQZB0K6SP found agent-guard and seedling metadata Node test children without explicit env in tests/ops-brainstorm.test.mjs. Build their environments with hermeticEnv and pin isolation without changing runtime behavior.


## Evidence and scope

BF-MWRSQZB0K6SP's sibling search found `agent-guard`'s spawnExited call and the
seedling metadata race test's Node script call without env. Other child calls in this file also omit env;
audit these and distinguish shell-only utilities from Node invocations while keeping runtime code unchanged.
This is follow-up isolation work, not a demonstrated change in the runtime guard's decisions.

## Tests that prove it

Keep tests/ops-brainstorm.test.mjs's existing guard refusal, success and seedling metadata safety assertions
unchanged. Add a source-level pin for explicit child environments, using tests/ops-backlog.test.mjs's
one hand-out rule pattern as the refactor template suggests. Run the complete file under inherited
NO_COLOR=1 and FORCE_COLOR=1, plus the affected tests; the whole suite is verified through CI.

## Agent decisions

Agent decision (2026-12-01, yolo): isolate all three remaining direct Node children with hermeticEnv and pin their callers in a source test. Why: the write-trace child has the same inheritance gap as the guard and metadata race children. Alternatives: isolate only the two named children (rejected: leaves the same gap in the write trace); change every utility subprocess (rejected: expands this Node isolation refactor beyond its scope).

## Subprocess audit

The agent-guard, seedling backlog write trace and seedling metadata race Node calls now explicitly use hermeticEnv. Other direct Node callers already supply fixture or hermetic environments. The remaining implicit environments belong to command-v availability probes, Git setup and host Git/xcrun probes, shell-only argv inspection and shell cleanup/status checks; those do not launch Orbit Node entry points. The Node forwarding stub inherits its deliberately supplied fixture environment from the enclosing zsh child. Existing guard, status, diagnostic and path-safety assertions are unchanged. Closure is conditional on final-head CI; AC2 remains locally unset.
