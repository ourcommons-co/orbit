# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-11-04 10:40 UTC, 1.6 min, read-only in the worktree.

1. **The problem is real for operators running unattended backlog work; the speed advantage remains a hypothesis.** T-MW1F5Q4L989S records repeated-request failures, and headless dispatch invokes the affected guard on every launch. The comparison task explicitly acknowledges that earlier throughput figures used different providers, task mixes and denominators. This supports a trial, not a conclusion that programs should retire. ([scan evidence](backlog/t-mw1f5q4l989s.md), [dispatch](ops/agents.zsh:1876), [T-MW1M7LVN3VRQ](backlog/t-mw1m7lvn3vrq.md))

2. **Much of the foundation exists.** T-MW1M7LKNZNLS supplies dispatch evidence; T-MW01MM8NMOZQ supplies delivery-map membership, including body links as well as dependencies. Actions billing also partially exists: `ops/tokens.mjs` already calls `usage/summary`, caches results, and exposes billed amounts. BF-MVWZRR37RAYF’s claim that the current reader still calls the dead `/billing/actions` endpoint is stale. Rebase its acceptance criteria on the current implementation and specify compatibility for existing `github.billing` configuration. ([evidence writer](ops/dispatch_headless.mjs:313), [delivery map](ops/delivery_map.mjs:14), [billing implementation](ops/tokens.mjs:337))

3. **Correct these claims and acceptance gaps before landing.**

   - The current fresh socket deadline is **10 seconds**; five seconds bounds reconciliation. Label the five-second measurements as historical. ([client](lib/backlog-state.mjs:92))
   - Landing stages does not activate their fixes. The observer task explicitly says its process survives `orbit update`; add an operator activation/restart checkpoint before claiming the dispatch path is repaired. ([T-MW1F5Q4L989S](backlog/t-mw1f5q4l989s.md))
   - The dispatch-stage checks cover ping responsiveness, reply shape and diagnostics, but do not demonstrate the promised reliability under repeated launches. Add a reproducible repeated-fresh-request check with representative worktree counts, failure counts and latency measurements. ([stage plan](batches/p15-dispatch-path/PLAN.md))
   - T-MW1M7LVN3VRQ is recorded as `owner: agent`, although its execution and final decision require the operator. Correct the exclusion’s ownership claim. ([task front matter](backlog/t-mw1m7lvn3vrq.md:6))

4. **The biggest risk is an incomplete scheduler contract.** The drain promises one retry, yet filters through `handOut`, which rejects IN_PROGRESS, IN_REVIEW and held tasks—the states an unfinished attempt can leave. Its four report outcomes also omit ordinary unlaunched TODO members after STOP, operator-owned members and deferred members. “Bounded fold-in” has no explicit membership bound, while time and spending limits only warn. These gaps can produce premature termination or expanding unattended scope. ([drain AC1–AC3](backlog/t-mw1m7lr0rhts.md:18), [hand-out rule](ops/hand_out.mjs:37))

   The smallest worthwhile trial uses one worker, explicit membership, restart-safe attempts, STOP and exhaustive outcomes. Define retry eligibility separately; test interrupted launch recording, existing worktrees/open PRs, and STOP with unlaunched members. Require a finite, approved fold-in rule.

5. **Revise before marking ready; retain the staged trial.** Study-before-build and postponing retirement to the matched comparison are justified. However, “every task closes or is routed” does not guarantee that prerequisite functionality exists. Require a dependency-success gate before drain construction, and report routed prerequisites as an incomplete program outcome. The drain plan currently permits routing while promising the feature. ([drain plan](batches/p15-drain/PLAN.md))
