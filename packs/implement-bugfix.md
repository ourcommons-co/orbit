# implement-bugfix

Something that worked wrongly, or failed, and now does what it should. Also remediation: a review finding fixed.

## Pinned

- R-aw4i (source: templates/kinds/bugfix.md) A test reproduces the bug as it was reported, fails on the code before the fix and passes after it.
- R-s34a (source: templates/kinds/bugfix.md) The whole suite passes.
- R-p476 (source: templates/kinds/bugfix.md) **Reproduce first.** Write the smallest failing test for the reported inputs and run it against the parent commit before any fix. Record the command and the observed failure; a test that already passes proves nothing.
- R-ngbq (source: templates/kinds/bugfix.md) **Localise with evidence.** Trace to file:line or log line; read `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md` for boundary/multi-process bugs (Claude, Codex, Antigravity).
- R-imdf (source: templates/kinds/bugfix.md) **State one root-cause hypothesis** in the task before changing code (confirm/refute evidence); read `systematic-debugging` mandatorily before any 2nd hypothesis attempt.
- R-lc6c (source: templates/kinds/bugfix.md) **Fix** the cause with the smallest change supported by that evidence.
- R-o8tt (source: templates/kinds/bugfix.md) **Run the regression test.** Confirm it fails on the code before the fix and passes after it, with the test files the fix touches; the whole suite runs once, at the end of the unit (the unit brief's rule), not after each edit. Keep the regression test with the fix.
- R-skv6 (source: templates/kinds/bugfix.md) **Record the cause in the task body,** with the evidence that confirmed it and why the fix addresses it.

## Guidance

- R-rq1a Good: the first criterion restates the bug as the condition that now holds, with the inputs that triggered it.
- R-0yhi `covers: regression-test`: "With CHAIN_REPO_ROOT and CHAIN_RUNS_DIR set to other folders, tests/plan-check.test.mjs passes." Check: the same command with those variables set.
- R-xkn7 `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-l60n Bad: "The bug is fixed" (which inputs?), a regression test that passes on the old code too (it proves nothing: run it against the parent commit once before you commit the fix).
- R-sjix **Search for siblings** of the same pattern in callers and nearby code. List any siblings as found work through the repository's found-work process; finding them does not expand this task's scope.
- R-w87a The smallest input that triggered the bug, as its own named test (or a named case in a table), next to the tests of the code it fixes: the `R7: ...` and `R16: ...` cases in tests/ops-backlog.test.mjs and tests/review-inventory.test.mjs.
- R-netm A failure mode, not only the happy path: a failed query, a missing file, a malformed config, asserting the code refuses or reports it rather than carrying on (tests/state-safety.test.mjs, tests/path-safety.test.mjs).
- R-sdbg Cross-harness debugging skill: on Claude, Codex, and Antigravity, read `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md` (linked into `~/.agents/skills/systematic-debugging` by `orbit update` and `install.sh`, and into Router worker homes) for cross-process/hook/Seatbelt boundary tracing, minimal hermetic git/worktree repro harnesses, deterministic lock/race isolation, and the 2-refuted-hypothesis stop rule.
