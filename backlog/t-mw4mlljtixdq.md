---
id: T-MW4MLLJTIXDQ
title: "Lander landing path behind landing.authority: test land/** once, fast-forward main, classify reds, and stop agents merging"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW4MLLFP8W73
  - T-MW4MLJTS6TRQ
  - T-MW4MLJH39HEM
  - T-MW4MLK980RH3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: 'With landing.authority: lander (off by default), orbit land pushes the batch tip to land/<id>, test.yml runs the Linux matrix and Darwin subset on push to land/**, a green run is landed by one fast-forward push of the tested tip to main (a rejected push rebuilds next tick, nothing partial), landed PRs get a comment with batch id, tip SHA and run id and their branches are deleted; a red batch reruns the failing files on the batch tree and on the base and asks the ci-failure-class and macos-only-class gates, evicting only a confirmed culprit; the rule-bypass guard refuses gh pr merge and yolo rule 4 says "apply ready-to-land" while the setting is on. Tested on scratch repositories; tests/rule-guard.test.mjs gains a case naming landing.authority.'
    check:
      command: test -f tests/land-path.test.mjs && grep -q 'landing.authority' tests/rule-guard.test.mjs && node --test tests/land-path.test.mjs tests/rule-guard.test.mjs tests/autonomy.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/LAND.md documents landing.authority and the red-batch rules; docs/CONFIG.md names the key.
    check:
      command: grep -q 'landing.authority' docs/LAND.md && grep -q 'landing.authority' docs/CONFIG.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.26602, session: 2c0a39e6-a9e8-4257-8d33-11f9a5cdde52, usage: { input: 46, cache_creation: 219605, cache_read: 3261879, output: 92831 }, context_pct: 23.4 }
---

**Why.** The landing half of §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md): the only landing action is one fast-forward push, so a crash lands nothing
by halves and a moved main is a rejected push (compare-and-set for free). Red base, one rule: pause while main's last
judged run is red unless the failure is pre-existing on the base and every failing test is quarantined.

**What.** Workflow trigger (`push: land/**`, `cancel-in-progress: false`), the landing step, oracle and eviction, guard
and yolo text conditional on the setting, queued-handover as the default brief path (no polling). Everything off unless
`landing.authority: lander`; turning it on for Orbit is EN-3 and needs the operator's fast-forward decision. CHANGELOG line.

Agent decision (2026-11-08, yolo): the oracle reruns failing files locally, in a throwaway shared clone on the lander's machine. Why: it is free, needs no new workflow, and a Linux failure a Mac cannot reproduce still only reruns once and then holds, so nothing lands or is evicted wrongly. Alternatives: a workflow_dispatch oracle on Linux and macOS runners as the plan sketches (rejected: a new workflow and billed runs before the path has landed once); git worktree add for the checkout (rejected: registers a worktree the hold scan and guards read).
Agent decision (2026-11-08, yolo): a gate's flake verdict lands only in enforce, and a confirmed culprit is evicted by the code's oracle whatever the gate says. Why: docs/GATES.md says callers act on a verdict only in enforce, and the plan makes the oracle code first. Alternatives: acting on the gates in audit (rejected: contradicts docs/GATES.md); evicting only on the gate's regression verdict (rejected: it abstains when an existing test breaks, the common case).
Agent decision (2026-11-08, yolo): on the landing path a pin counts only from a writer, a fork is no candidate, and a moved head loses the label instead of being relabelled at the new SHA as §4.2 sketches. Why: docs/LAND.md warns a comment is not an authorisation, and relabelling would vouch for a head nobody pinned. Alternatives: keep shadow's reading of any pin (rejected: an author could pin an untested head); relabel automatically (rejected: same hole).
Agent decision (2026-11-08, yolo): the lander sets ORBIT_ALLOW_MAIN_PUSH=1 on its one push child, and batches/STANDING-GRANT.md stays unchanged. Why: the operator's landing.authority setting is the request for that action, and widening a grant is the operator's. Alternatives: a new hook exemption variable (rejected: a second override for the same act); pushing through the Git data API (rejected: not testable on a scratch bare origin); editing the standing grant to name lander (rejected: an agent does not widen its own grant).
