---
id: T-MW4MLLFP8W73
title: "orbit land in shadow: a single-writer lander that builds and records batches and lands nothing"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit land --shadow` takes a local lock and a refs/orbit/land-lease compare-and-set lease (TTL 10 min); reads open PRs labelled ready-to-land with green ci-ok and a pinned head SHA; drops a PR whose head moved; builds the batch tip on main with git merge-tree in plan order then age; hands back a conflicting PR with the exact tip SHA; bounds the batch to [1, 6] (start 3) with a 20-minute maximum wait and barrier files alone; writes <state>/land/<batch-id>.json; pushes nothing. Tested on scratch repositories with a fake gh."
    check:
      command: test -f tests/land-shadow.test.mjs && node --test tests/land-shadow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/LAND.md documents the lander, its lease, batch record and shadow mode, linked from docs/README.md.
    check:
      command: grep -q 'orbit land' docs/LAND.md && grep -q 'LAND.md' docs/README.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.086423, session: 91dd1e12-dfd2-43de-8c28-85359e2f46ad, usage: { input: 34, cache_creation: 169966, cache_read: 2139397, output: 64934 }, context_pct: 18.6 }
---

**Why.** No coordinator process exists: `authorisation.merge: coordinator` is a BATCH term for the unit agent itself,
and drained workers self-merge under four instructions that disagree. The Actions cost plan's one requirement: land each
tested batch so main's tip is the tested SHA (fast-forward), because per-PR merges put untested prefix trees on main
and forfeit exact-SHA reuse. The independent review's items C.3–C.11 (moved main, moved PR head, crash, two landers,
time-to-land) are answered by the lease, the pinned head and the batch record. §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** `ops/land.mjs` (tick loop like `ops/drain.mjs`), the record, the lease, Ops visibility optional. Shadow: compute
and record what it would have landed; this is the replay test (L-1) running live.

Agent decision (2026-11-08, yolo): The pin is a comment line, `ready-to-land: <sha> [plan=<n>]`, whose time is the age. Why: agents rewrite pull request bodies for CI evidence, and a comment keeps one read and one timestamp. Alternatives: a marker in the body (rejected: lost on a rewrite, and it has no time); a separate lander state file (rejected: it would not cross machines, and §4 keeps cross-machine state to the lease).
Agent decision (2026-11-08, yolo): The lease moves by `git push --force-with-lease=<ref>:<expected>` onto a parentless commit, not the Git data API. Why: an exact expected value is a true compare-and-set that real git proves on a scratch origin, it costs nothing from the shared API pool, and renewing grows no history. Alternatives: PATCH /git/refs with force:false (rejected: it checks fast-forward rather than a value, so it needs a growing commit chain and three API calls a tick); a plain fast-forward push of a chain (rejected: 1440 more commits a day on a hidden ref).
Agent decision (2026-11-08, yolo): Plan order is the optional `plan=<n>` on the pin. Why: nothing else ties a pull request to a plan position, and whoever applies the label knows it. Alternatives: reading batch plans under batches/ (rejected: drained tasks have none); backlog dependencies (rejected: a dependent task's pull request is not ready before its dependency lands).
Agent decision (2026-11-08, yolo): The barrier files are a constant in ops/land.mjs, with no config key. Why: shadow changes nothing, the sibling task adds the `landing` config section, and a key is easy to add then. Alternatives: `landing.barrierFiles` now (rejected: a config contract before anything lands on it); passing them by flag (rejected: every run would have to repeat them).
Agent decision (2026-11-08, yolo): In shadow, a dropped or conflicting pull request is only recorded; no comment or relabel. Why: a comment asking an agent to merge a tip it cannot fetch would misdirect it, and the criterion says nothing is pushed. Alternatives: comment on the pull request (rejected: the tip exists only in the local object store); a dry-run flag on comments (rejected: shadow is already the dry run).
