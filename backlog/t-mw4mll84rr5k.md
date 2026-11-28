---
id: T-MW4MLL84RR5K
title: "Compile the ready set into a capability-grounded plan: models parse, code compiles and searches, shown beside the drain order"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW4MLL4CUE1K
  - T-MW4MLKKS4DL3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ops/plan_compile.mjs turns the ready subgraph, task specs and the catalogue into propositional actions (pre = Available(inputs) ∪ Success(deps) ∪ no live write-set overlap; add = Available(outputs) ∪ Success(task)), runs breadth-first search with a 2,048-expansion budget, and returns an order, NOPLAN naming the missing fact, or LIMIT; it writes domain and problem text for inspection; `orbit drain <id> --check` prints the compiled order beside the current one and launches nothing differently.
    check:
      command: test -f tests/plan-compile.test.mjs && node --test tests/plan-compile.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DRAIN.md documents the compiled order in --check.
    check:
      command: grep -q 'NOPLAN' docs/DRAIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.369516, session: 16e9a2de-a419-4177-81a7-121769581769, usage: { input: 24, cache_creation: 153455, cache_read: 1302099, output: 44068 }, context_pct: 17.1 }
---

**Why.** CGAP (2610.41040): letting the model plan instead of the search cost 16.8 points on average (27.7 on
state-dependent tasks), and model-written plans were invalid 4–23% of the time; with the model only parsing, gpt-oss-20b
went from 52.3 to 81.2 on ToolSandbox at 1.3–1.6× tokens. Orbit's catalogue is about ten actions, so the search is cheap.
§9 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** The compiler and search in code; cheap-model proposers (parse only, with evidence spans) are optional here and
may come in EN-3. Tasks without a spec compile with their `depends_on` only and say so. Shadow only.

Agent decision (2026-11-08, yolo): one compiled action per task, its dispatch through its landing, with no `del` effects. Why: the criterion's pre and add name nothing the other catalogue operations (ci, repair, review) would change, and a pair of actions per task would multiply the states the 2,048 budget covers. Alternatives: separate dispatch and land actions (rejected: three states per task, and LIMIT at about eight independent tasks); section 9's del over effects.changes (rejected: no input reads a surface, so a delete would never change an order).
Agent decision (2026-11-08, yolo): plain breadth-first search, reporting LIMIT at twelve independent tasks. Why: the largest initiative in the backlog has 600 reachable states, and the criterion names breadth-first search with that budget. Alternatives: prune by applying any applicable action, since facts are only added (rejected: the search would become a topological sort and LIMIT unreachable); raise the budget (rejected: the criterion fixes it).
Agent decision (2026-11-08, yolo): the search breaks ties by the launch order's priority, most-unblocking then mint, and lands live runs as late as it can. Why: with the same priority a difference between the two orders can only come from a declared fact, so a difference means something. Alternatives: mint order alone (rejected: every initiative would differ on tie-breaks); live runs first (rejected: a wait on a live run would not show in the order).
Agent decision (2026-11-08, yolo): --check writes domain.pddl and problem.pddl to <state>/plan/<drain-id>/ on every run, and the docs now say it launches nothing rather than writes nothing. Why: the criterion and section 9 ask for the text, there, and the drain's own state folder stays unmade. Alternatives: a --write-plan flag (rejected: adds a flag the criterion does not ask for, and the text would be missing when wanted); the drain's state folder (rejected: --check creating it reads as a started drain, and existing tests pin that it does not).
