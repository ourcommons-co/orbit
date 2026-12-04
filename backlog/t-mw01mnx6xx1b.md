---
id: T-MW01MNX6XX1B
title: Trial GitHub merge queue on main to end manual merge-main catch-up rounds
status: WONTFIX
owner: operator
stream: implement
points: 2
depends_on: []
blocked_reason: null
unblock: { kind: decision, effort: easy }
created: 2026-11-03
origin: { by: operator }
kind: docs
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/merge-queue-trial.md records, before the switch, the baseline and the rollback thresholds (CI minutes per landed PR, landing latency from green to merged, queue ejections), the ruleset change and dates; after a bounded trial it records the same measures with the reproducible queries used, the count of `Merge remote-tracking branch 'origin/main'` commits during the trial versus the 48 in the nine days before 2026-11-03, every ejection and its cause, and states plainly that a queue removes BEHIND catch-up rounds and re-tests the merge commit but does not resolve a DIRTY (textually conflicting) PR, which GitHub removes from the queue."
    check:
      command: "f=docs/research/merge-queue-trial.md; test -f $f && grep -q 'DIRTY' $f && grep -qE '^Trial result: (kept|rolled back)' $f"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "AGENTS.md step 5 and docs/AGENT-REFERENCE.md describe landing under the queue as it works once enabled (queue with `gh pr merge --auto --merge`, no `--delete-branch`, no manual `merge origin/main` round for a BEHIND branch; a DIRTY branch still merges main by hand), or, if the trial is rolled back, say why."
    check:
      command: "grep -q 'DIRTY' AGENTS.md && grep -q 'merge queue' docs/AGENT-REFERENCE.md && grep -q 'merge-queue-trial.md' docs/AGENT-REFERENCE.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "gh api repos/{owner}/{repo}/rules/branches/main" }
    - { kind: interface, ref: "orbit pr audit" }
    - { kind: doc, ref: docs/plans/pr-pipeline.md }
    - { kind: doc, ref: docs/LAND.md }
  outputs:
    - { kind: doc, ref: docs/research/merge-queue-trial.md, ac: [AC1] }
    - { kind: doc, ref: docs/AGENT-REFERENCE.md, ac: [AC2] }
  effects:
    writes: [docs/research/merge-queue-trial.md, AGENTS.md, docs/AGENT-REFERENCE.md, docs/LAND.md, docs/plans/pr-pipeline.md]
    changes: [ci-workflow]
  capabilities:
    required: [gh-api, node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1582)

The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added and both checks tightened.

**Most of the problem this trial was to solve has gone.** T-MW4MLJH39HEM (#1155) stopped agents merging `main`
into a branch that is only behind: they do so only when GitHub reports a conflict. The ruleset on `main` does not
require an up-to-date branch and has no merge-queue rule. Catch-up merges fell from 45 in the nine days to
2026-11-03 to 5 in the last nine days. So the title's "end manual catch-up rounds" is mostly done, and what a
queue would still add is a retest of the merge commit before it lands, at the price of queue latency.

**A conflict to settle first.** The lander lands by pushing to `main`; a merge-queue rule would very likely block
that push (inferred from the rule, not tested). So a queue trial needs `landing.authority: agents`, which makes it
mutually exclusive with T-MWBO8P55M6AP (return landing to the lander).

**The operator's step:** decide whether to trial the queue at all, under the plan's condition
(docs/plans/pr-pipeline.md), and change the ruleset if so. An agent can re-measure the baseline with
`orbit pr audit` first, and write the record and the docs afterwards. Both checks fail today. AC1 now also
requires a line starting `Trial result:` that says kept or rolled back, and AC2 that the reference links the
record; the rest of the record's substance (baseline, rollback thresholds, the ruleset change) is reviewed in the
pull request. docs/research/merge-queue-trial.md is created by this task. A ruleset change on `main` cannot be
taken back silently, hence `consequence: high`.

Main has a ruleset requiring `ci-ok` and auto-merge, but no merge queue and `allow_update_branch` off. Every
agent catches its branch up by hand (`merge origin/main` into the branch, push, another CI run): 48 such
commits reached main in the nine days to 2026-11-03, out of 964. A GitHub merge queue runs `ci-ok` on the queued
merge commit (`.github/workflows/test.yml` already has the `merge_group` trigger), so a green BEHIND branch lands
without the manual round. `ops/seedling_land.mjs` and the yolo rules already omit `--delete-branch` when a
`merge_queue` rule exists, and `chain/run.mjs` treats a native queue separately.

Socrates (2026-11-03) qualified the claim: a queue does not resolve the adjacent-line conflict that started this
(GitHub removes a conflicting PR from the queue); it trades catch-up rounds for queue latency and its own CI
minutes. So this is a separate operator experiment with its measures and rollback thresholds set before the
switch, not a remedy for the conflict class; the hotspot work is T-MW01MM8NMOZQ and the no-move design
T-MW030MP5QK0K.

## Tests that prove it

- tests/operator-docs.test.mjs over the changed docs (paths, commands and anchors exist).
- No new code; the trial record quotes the queries it used and their dated output.

## Audit evidence (2026-11-11)

From docs/research/pr-pipeline-audit-2026-11.md, for the baseline and the thresholds:

- Orbit: 19% of the 482 pull requests merged 2026-10-26 to 2026-11-09 merged `main` in at least once (28% in the week
  of 2026-11-02); those took 49 minutes open to merge at the median against 15 for a pull request with no failure.
- A comparison repository that turned GitHub's merge queue on in September: pull requests that merged the base in
  fell from 42% (August and September) to 15% (October) while volume doubled. Of 990 queue exits, 948 merged, 35 were
  removed for failed checks and 6 for a conflict. Its merge-group run is green in 9 minutes at the median. Its open to
  merge time did not fall: 21 minutes at the median in August, 23 in October.
- The queue runs the checks once per queued pull request and does not combine builds (T-MW3D1IG4VN7T), so it costs a
  full run per landing. The lander is the only path here that can share a run, and on 2026-11-10 it started 9 batch
  runs to land 9 pull requests, 34 to 56 minutes from pin to landed.
- Since this task was written `landing.authority` was set to `lander`, and the lander has been stopped since
  2026-11-11 00:01 UTC. The trial now competes with that path; the report puts the choice to the operator.

## Batching queues evaluated (2026-11-11)

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". One of the other options was evaluating a third-party batching queue.

Read from the vendors' and GitHub's own documentation on 2026-11-11; nothing was installed and no setting changed.

| Queue | Tests several pull requests in one run | What triggers CI | Ruleset | List price |
|---|---|---|---|---|
| GitHub merge queue | No. "Merge limits do not combine `merge_group` builds": the group size limits merges, each entry still gets its own run | `merge_group` | A merge queue rule; a private repository needs Enterprise Cloud, which docs/plans/target-architecture.md records this organization as having | Included |
| Mergify | Yes: batches, and splits a failed batch | A draft pull request per batch | Its app must be exempt on every ruleset | Free up to 5 users; whether batching is on the free tier was not confirmed |
| Trunk Merge Queue | Yes, off by default: batches, bisects a failed batch in halves | A push to `trunk-merge/**` or a draft pull request | A second ruleset restricting updates with its app exempt; the `ci-ok` ruleset can stay as it is. Whether that second ruleset is mandatory was not confirmed | Free up to 5 committers; the paid price and the app's permissions were not confirmed |
| Aviator | Yes | A branch per batch | Fast-forward needs a bypass of required checks | $20 a developer a month |
| Graphite | Batching in private beta; no merge commits | | | $40 a user a month |

Not candidates: bors-ng is archived; Kodiak, Bulldozer and Zuul's GitHub mode do not batch; Prow's Tide needs a cluster.

What this means for the trial:

- **GitHub's own queue cannot lower runs per landing.** It is a trial of latency and of catch-up merges only, at one
  full run per pull request, which is what the comparison repository's numbers above show.
- **No vendor merges the tested commit.** Each merges the pull requests one by one after the batch passes, so the
  commit on `main` is not the one that was tested and exact-SHA reuse does not apply. The lander's fast-forward does.
- **No vendor has a spending governor**, a barrier-file rule or a red-base rule.
- **No independent measurement of what batching saves was found.** The one figure is a vendor's simulation (77.5%
  less CI per pull request and 54.9% longer to merge at a batch of 16).
- **Volume is the deciding fact.** On 2026-11-10 pull requests became ready at 0.8 an hour against a 27-minute run.
  Batching pays above about 2.2 an hour, whoever does it.

Agent decision (2026-11-11, yolo): trial no third-party queue now; fix the lander first and judge it with `orbit pr audit` (NF-MWBGD08LSJCB). Why: its two measured faults were a wait policy and runs it could not land, both of which are small changes (T-MWBJ84XK43LQ to T-MWBJ86O7B52P), and a vendor would add an app with write access for a queue that did not exist on the day measured. Alternatives: trial Trunk first, push-triggered, batching on, no wait, one run at a time (rejected: three points unconfirmed and no tested-commit landing; it is the first to try if the fixed lander still falls short); trial Mergify (rejected: an exemption on every ruleset; second to try, and the only one with a lane by path).

This task stays the operator's: installing an app or changing a ruleset is a repository setting. If the lander's
numbers after its fixes do not beat agents merging, the order to try is GitHub's queue for latency alone, then Trunk.

Operator decision (2026-12-04): close WONTFIX; keep landing.authority: agents auto-merge without a GitHub Merge Queue. Catch-up merges fell 45 -> 5 after #1155, and 6-worker drains land cleanly without pinned-PR stalls.
