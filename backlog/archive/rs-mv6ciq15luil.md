---
id: RS-MV6CIQ15LUIL
title: "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/test-reliability.md exists with the sections The record, Cost, Why the suite slows under a live session, Isolation rules, Recommendation and Repository claim checks. The record classifies every test, fixture and CI bug task (closed and open) by mechanism with the fix each took; Cost gives CI minutes on red and re-run attempts and the suite's wall time clean, with the inherited environment and under a live session, each from a named source or a dated measurement; the check proves the headings exist and the substance is reviewed in the pull request."
    check:
      command: "f=docs/research/test-reliability.md; test -f $f && for s in 'The record' 'Cost' 'Why the suite slows under a live session' 'Isolation rules' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: every isolation rule names at least one bug task it would have prevented and the guard test that enforces it (an existing one such as tests/chain-env-isolation.test.mjs, or the one to write), and the report defines a flake as a red run whose re-run went green with no change, so RS-MV6CIPWHJBYB can count it. At least ten bug ids are cited."
    check:
      command: "f=docs/research/test-reliability.md; test \"$(grep -oE '(BF|T)-[A-Z0-9]{12}' $f | sort -u | wc -l)\" -ge 10 && grep -q 'chain-env-isolation' $f && grep -qi 'flake' $f"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. The task changes research docs and backlog files only; no code, no test, no template. Rules that become work are minted as found work, not built here."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-project-map-0-1, unit: 5, model: "claude-fable-5-1[1m]", harness: claude, reason: "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)", pr: 689, cost_usd: 18.25, cycle_minutes: 126, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Eighteen of Orbit's 56 recorded bug tasks are test, fixture or CI failures, the largest class after the program layer,
and no research report studies it. docs/research/acceptance-evidence.md:11 and :64 attributed all eight red runs on
`main` in four days to macOS flakes and stopped there. Ten open tasks are fixture flakes (BF-MV3UXFSPDEY4,
BF-MV3UXFVZRZ6B, BF-MV3YEARP2C7F, BF-MV4TRZX0YARL, BF-MV4W0O4DCB86, BF-MV4Z6C15JNX9, BF-MV5ALKJGR946, BF-MV5HTLZP288V,
BF-MV61L4CHCQKC, T-MV46V1SL0M3S), and batches/p4-fixtures/PLAN.md fixes them one at a time while the class keeps
producing new ones. The suite runs inside the thing it tests: an agent Orbit launched runs it, under Orbit's shell
layer, with Orbit's exported environment, on a machine that shares one git object store and one CPU with other live
sessions.

What the bug bodies already show. Inherited environment: tests spawned Orbit's commands with the agent's
CHAIN_REPO_ROOT and acted on the real repository (T-MUVYS2RONGP4, "could act on the real repository or a live run");
tests joined a live program's lease and the suite took about 38 minutes instead of 3 (BF-MUZFXCGZSR2F); NO_COLOR and
CHAIN_PROVIDER from a Codex launcher failed colour and context fixtures (BF-MV4W0O4DCB86, BF-MV5ALKJGR946,
BF-MV3UXFSPDEY4). Shared state and detached writers: every fixture commit started a detached `git maintenance`
child still writing when teardown removed the directory (BF-MUZGHYVXR4BB) or a clone hard-linked the object store
(BF-MV4B83QN7SQY). Time as the coordinator: a terminal fixture sent keys at absolute times and a cancellation fixture
slept one second (BF-MV01GUS3CILT, BF-MV5HTLZP288V); watcher fixtures stall under suite load (BF-MV4Z6C15JNX9). An
indeterminate probe read as a verdict: pgrep exit 3 expected as 1, stderr dropped (T-MV46V1SL0M3S). A measurement
that includes what the test does not control: a brief length cap counting the checkout path (BF-MV61L4CHCQKC). The
cost is paid on every unit: each program unit runs the suite, each flake costs a pull request a CI round of 8 to 10
minutes and up to two automatic re-entries, and agents spend turns explaining a red local suite that CI never sees.

## What to do

1. **Classify the record.** Every test, fixture or CI bug task, closed and open, by mechanism (inherited environment,
   shared fixture state and detached writers, time-based coordination, indeterminate probes, uncontrolled
   measurement, other), with the fix each took and the rule that would have prevented it.
2. **Measure the cost.** CI minutes spent on red and re-run attempts from `gh run list` and the test.yml job
   durations, by cause where a bug names it; agent turns or tokens spent on a red local suite where unit cursors and
   bug bodies record them; and the suite's wall time in three conditions, three runs each, with per-file times from
   `node --test --test-reporter`: clean (a child environment with no inherited CHAIN_* or ORBIT_*), with the
   inherited environment of a dispatched session, and under a live program session holding a lease.
3. **Find why the suite slows under a live session.** Which test files contend, and on what (a lease, a lock, the
   shared .git, CPU, a watcher), with evidence from the per-file times and the processes observed.
4. **Write the isolation rules.** Each tied to the bugs it would have prevented and to the guard test that enforces
   it, as tests/chain-env-isolation.test.mjs enforces clearing CHAIN_* before any chain module loads, and define a
   flake as a red run whose re-run went green with no change, so the delivery baseline can count it.
5. **Write** docs/research/test-reliability.md with repository claim checks, and a Recommendation naming which rules
   become tasks (minted as found work through the repository's process) and which p4-fixtures units they change.

## Decisions

- Agent decision (2026-10-13, yolo): research before more fixes. Why: p4-fixtures fixes one flake at a time and the class produced seven new tasks in three days, so the rules and their cost come first. Alternatives: fold this into p4-fixtures (rejected: that plan is fixes, not a study); write the guard tests directly without the study (rejected: which rules, and what each flake costs, are the unknowns).
- Agent decision (2026-10-13, yolo): the three timing conditions are measured on one machine, three runs each, with per-file times. Why: the bug bodies give single observations (38 min, 780 s against 371 s) that cannot separate contention from scheduling. Alternatives: cite the bug bodies' figures only (rejected: no attribution); a CI-only measurement (rejected: CI has no live session to contend with).
- Agent decision (2026-10-25, yolo): the nine local full suites were run inside the side load slot although the unit brief runs no local full suite. Why: AC1 names the three-condition measurement as evidence and the handover says the task's explicit measurement wins; the slot and nice keep them off program work. Alternatives: cite only the recorded 2026-10-20 suites (rejected: no clean or program-session condition in them); run them in CI (rejected: CI has no live session to contend with).
- Agent decision (2026-10-25, yolo): the live-program condition is the unit's own environment carrying program 2026-10-23-1's lease, not a synthetic lease. Why: it is the condition a member unit runs in and no-chain-env.mjs is what protects the program from it; the result is the finding. Alternatives: fake lease values (rejected: measures nothing a unit sees); skip the condition (rejected: the task names it).
- Agent decision (2026-10-25, yolo): the taxonomy gained test-selection, ci-infrastructure and test-logic beside the task's five mechanisms. Why: 38 records fit none of the five and "other" would hide the second-largest class. Alternatives: fold selection into inherited environment (rejected: a different rule and guard); leave them as other (rejected: no rule could be tied to them).
- Agent decision (2026-10-25, yolo): the isolation rules are listed as found work, not minted. Why: the plan says mint none and the brief lists such work under found for the program boundary. Alternatives: a program mint-slot (rejected: the plan's narrower term wins); the report alone (rejected: the task asks for each as its own task).

Closed 2026-10-25 by run 2026-10-23-1-project-map-0-1 unit 5: docs/research/test-reliability.md and docs/research/test-reliability/ (classified.jsonl, ci-cost.json, ci-summary.md, suite-timings.json). 109 of 224 records are test, fixture or CI failures; 8 flakes and 41 fix rounds in 1,000 CI runs; suite medians 687/694/692 s clean/task/program; six found-work items (five guards, one run-checks fix) left for the program boundary.

## Related

- RS-MV6CIPWHJBYB (TODO): the delivery baseline, which counts flakes with this report's definition.
- batches/p4-fixtures/PLAN.md: the fixture fixes this report's rules would change.
- docs/research/acceptance-evidence.md: the eight red `main` runs; templates/kinds/bugfix.md: the regression-test rule the guard tests follow.
- NF-MV66KDY2QYDS (TODO): the design-map pilot, whose entries 1 to 5 are the rules this report grounds.
