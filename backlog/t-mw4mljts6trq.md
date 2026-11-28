---
id: T-MW4MLJTS6TRQ
title: Reuse CI evidence by exact SHA on main, and fold the control jobs into ci-ok
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLJPKIKXI
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: chain/base-verdict.mjs proves a main push when main's new head SHA itself already has a successful run of this workflow with the required jobs (looked up by head_sha), before trying the merge-tree path; scope and reuse-verified fold into ci-ok so control jobs bill one runner where they billed several.
    check:
      command: test -f tests/ci-reuse-sha.test.mjs && node --test tests/base-verdict.test.mjs tests/ci-reuse-sha.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/REVIEW.md describes exact-SHA reuse and its precedence over tree reuse.
    check:
      command: grep -q 'exact-SHA' docs/REVIEW.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.478673, session: 898ee14a-4b1d-43bc-8ca0-d2b8f9db8a0a, usage: { input: 38, cache_creation: 200599, cache_read: 3176743, output: 61919 }, context_pct: 21.6 }
---

**Why.** `chain/base-verdict.mjs` proves a main push only from the newest pull-request run on `main^2` whose merge tree
equals main's tree, with all four platform jobs (`:96, :100, :116`); with macOS off PRs (previous task) no PR run is
proof any more. A run on the exact SHA main received is strictly stronger evidence and needs no tree reconstruction.
It is what makes a fast-forward landing free on main (EN-2's lander). The control jobs (`scope`, `ci-ok`,
`reuse-verified`, `backlog`) billed ≈ $40 a month as whole minutes. Levers 4 and 7 of the report; §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** In `scope`: if `GET /repos/{o}/{r}/actions/runs?head_sha=<sha>&status=success` has a run of this workflow whose
required jobs (Linux matrix + Darwin subset) succeeded, mark `proven` with that run id; else the current tree path.
Fold `scope`/`reuse-verified` into `ci-ok` where the dependency graph allows. Record the proving run id in the job summary.
CHANGELOG line.

**Writes.** `chain/base-verdict.mjs`, `.github/workflows/test.yml`, tests. **Depends on** macOS placement (same file).

Agent decision (2026-11-07, yolo): `reuse-verified` folds into `ci-ok` as a step, and `scope` stays its own job, so reuse bills one runner fewer and scope plus ci-ok remain two. Why: every gated job's `if:` reads scope's outputs and `ci-ok` needs those jobs, so the graph cannot hold scope inside ci-ok, which the task allows for with "where the dependency graph allows". Alternatives: skip `ci-ok` on a proven push so scope alone bills (rejected: a skipped required check reads as success and ends the one always-reported verdict); fold `backlog` into scope too (rejected: outside the named jobs, and the reader's backlog walk reads that job's name).
Agent decision (2026-11-07, yolo): only `push` and `merge_group` runs count as exact-SHA evidence, and the reader sees the folded marker through ci-ok's step list. Why: a pull request's `head_sha` is not the merge ref it tested, and the project map records reuse resting on a marker. Alternatives: accept any green run on the SHA as the task's lookup is worded (rejected: a fall-open pull-request run would prove a tree it did not test); treat any run with ci-ok and no shards as reused (rejected: a project whose run holds only ci-ok would read as green).
