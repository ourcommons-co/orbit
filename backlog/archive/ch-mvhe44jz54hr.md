---
id: CH-MVHE44JZ54HR
title: "Agent brief: a member unit polls its pull request's checks and merge state every 30 seconds instead of every minute"
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/AGENT.md section 3 step 6 says a member run's agent (`run.json.program`) that has queued auto-merge on a base with required checks polls `gh pr view <pr> --json state,mergeCommit,statusCheckRollup` once every 30 seconds (`sleep 30` between one-shot polls) until `state` is MERGED or a check has failed, and says why 30 is safe for the account's GitHub allowance: `gh pr view` is a GraphQL query, so the pool it draws on is the GraphQL one (`gh api rate_limit --jq .resources.graphql`), not the core REST pool `orbit chain headroom` reports; a seven-minute run costs about fourteen points of its 5,000 an hour. Before the wait the agent reads that GraphQL remaining; under 500 it keeps the once-a-minute poll, and on a rate-limit error it waits until the pool's `reset` before polling again, so no poll loop spins on a refused read. The `gh pr checks <pr> --watch --interval 60 --fail-fast` wait stays for a base without required checks and for standalone runs, with its reason, and the Codex cap rule (check the remaining time before each poll and sleep) stays. tests/batch-briefs.test.mjs's once-a-minute case names the member exception (the 30-second poll, the GraphQL pool read, the floor and the reset wait) and still pins the `--interval 60` watch in the agent, planning and mint briefs. Review item: the pins prove the wording; the recipe's execution is reviewed in the pull request, and the stage's next unit is its executable check."
    check:
      command: grep -q 'sleep 30' chain/briefs/AGENT.md && grep -q 'gh pr checks <pr> --watch --interval 60 --fail-fast' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-1-turnaround-0-2, unit: 4, model: gpt-6.1-sol, pr: 503, cycle_minutes: 12, ci_attempts: 1, first_pass: true }
---

Minted by RS-MVHCE7UMTBQU as unit 4 of the unit-turnaround program (batches/2026-10-21-1/PROGRAM.md): the task's
candidate 2, seeing green sooner, in its cheapest form.

**Why.** A member unit queues `gh pr merge --auto` and then polls for MERGED once a minute (chain/briefs/AGENT.md
section 3, step 6; program 2026-10-20-2's Codex units polled `gh run view` every 60 to 75 s). GitHub merges
within seconds of `ci-ok`, so the agent learns of the merge 0 to 75 s late, about 30 s on average. Halving the
interval halves that. The other form, the supervisor watching the run and telling the agent, has no channel: the
supervisor's only writes are run-log events, and the agent reads the log only at its gate.

**The pool.** The 60 s interval exists because every session on the account draws on the account's GitHub
allowance. `gh pr view` is a GraphQL query, so the poll draws on the GraphQL pool (5,000 points an hour), which
`orbit chain headroom`'s `github.remaining` does not read (chain/headroom.mjs reads the core REST pool): the brief
reads `gh api rate_limit --jq .resources.graphql` instead. One unit's CI wait is about seven minutes: fourteen
reads at 30 s against seven, under one per cent of the pool either way; under 500 remaining the agent keeps the
minute, and a rate-limit error waits for the reset. The brief says so, and keeps the once-a-minute rule for the `--watch` wait that
standalone runs and bases without required checks use, so the repository's other briefs (planning, mint) keep
their pinned interval.

**What changes.** Only chain/briefs/AGENT.md section 3 step 6 and the test that pins the interval rule. The change
is small on purpose: it is one unit so the stage report reads it as its own observation of phase A.

**Reach.** A brief change: read by each unit agent from the run root's main checkout, fast-forwarded before every
launch (chain/launch-agent.sh, step 1), so the units launched after this one lands poll at 30 s, within the stage.

## Tests that prove it

- tests/batch-briefs.test.mjs: the once-a-minute case keeps its `--interval 60` pins and adds the member exception
  (`sleep 30` beside the MERGED poll, with the pool reason); tests/yolo-briefs.test.mjs unchanged.
