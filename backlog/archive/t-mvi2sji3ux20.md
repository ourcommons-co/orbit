---
id: T-MVI2SJI3UX20
title: zshFixture does not stub _agent_holds, so ops tests run the real agent_holds.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 6 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Under tests/ops-ui.test.mjs's zshFixture, opening the menu's clean-up pane (which runs `_wt_probe`, ops/agents.zsh:874-879) never runs the real ops/agent_holds.mjs: `_agent_holds` is stubbed through the OPS_TEST_STUBS file beside the five probes already there, and the stub holds across ops re-sourcing agents.zsh. A named case (beside `zshFixture stubs: they hold across ops re-sourcing agents.zsh ...`) records whether agent_holds.mjs ran, for example through a logging stand-in at OPS_DIR's agent_holds.mjs path or a marker the real one would leave, and asserts it did not; it fails on the code before the stub is added."
    check:
      command: node --test --test-name-pattern "zshFixture stubs" tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 632, cycle_minutes: 18, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 6 of run 2026-10-21-2-affected-loop-0-1 (BF-MVHDYJN6V8F4, PR #539), recorded in its unit-end:
"zshFixture stubs five live-agent probes but not _agent_holds, so _wt_clean's _wt_probe (the menu's clean-up pane
builds it) still runs the real ops/agent_holds.mjs on the fixture's main checkout under every ops test; adding it
to the OPS_TEST_STUBS file would close it."

Verified at the program boundary on 4be4b71: the fixture writes `_agent_roots`, `_bg_sessions`, `_agent_jobs`,
`_wt_signal` and `_ops_merged_refresh` stubs (tests/ops-ui.test.mjs:253), and `_wt_probe` also runs
`_agent_holds` (ops/agents.zsh:879), which pipes `git worktree list` into ops/agent_holds.mjs. That script reads
the machine's processes through ps and lsof unless OPS_PROCS is set (ops/agent_holds.mjs:26-29), so every ops
test that builds the clean-up pane depends on, and spends time scanning, the operator's live processes.

The fix is one more stub line (`_agent_holds() { return 0; }`, or one printing no records), plus the test that
proves the real script no longer runs. Check whether other `_agent_holds` callers under the fixture (resume,
take-over, backlog.zsh:24) want the same stub; list any that need a different answer as found work.

## Tests that prove it

- A named case in tests/ops-ui.test.mjs that builds the clean-up pane under zshFixture and asserts the real
  agent_holds.mjs did not run; run it red before the stub is added.
- The failure mode: with the stub in place, a caller that refuses on a failed `_agent_holds` (for example
  `resume: cannot verify live agents`) still behaves as the existing tests expect.

## Investigation

Root-cause hypothesis: zshFixture's OPS_TEST_STUBS omits `_agent_holds`, so the menu's clean-up pane reaches
the real helper through `_ops_preview __worktrees__` → `_wt_clean --summary` → `_wt_probe`. A logging node
wrapper that delegates to the real executable should record agent_holds.mjs before the stub and no calls
afterward, including after ops re-sources agents.zsh.

The recorded process-scan premise is narrower on this base: zshFixture already writes `OPS_PROCS=[]`, so
the real helper currently reads that fixture instead of ps/lsof. The missing stub still starts the helper.

Confirmed on parent c2095ab: `env -u ORBIT_MAIN node --test --test-name-pattern "zshFixture stubs"
tests/ops-ui.test.mjs` failed the new named clean-up-pane regression at `no real agent_holds.mjs ran`,
recording four helper calls. With the successful-empty stub beside the existing five probes, both named
stub tests pass and the detector records no helper calls. The node wrapper delegates to the real executable;
the pane is built synchronously before and after an explicit re-source, so background scheduling cannot hide it.

Sibling review: resume, take-over and `_backlog_live_records` all accept empty successful holder records.
The independent fixtures in tests/ops-tooling.test.mjs and tests/ops-backlog.test.mjs already supply controlled
`STUB_HOLDS` records; none needs a different default here. Existing ops-tooling controls pass for stranded
resume's failed holder probe, R8's refused cleanup and dispatch's refusal after cutting a worktree (3/3).

Lesson: none; the fixture isolation invariant is covered by the regression.
