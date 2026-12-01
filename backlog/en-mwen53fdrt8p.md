---
id: EN-MWEN53FDRT8P
title: "Worktrees stop piling up and a failed lane is recorded when it fails"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
tags: [initiative-closure]
points: 1
depends_on: 
  - BF-MWEN50MPNDHM
  - EN-MWEN50VCZALS
  - EN-MWEN512Z6MB7
  - EN-MWEN51901J5P
  - EN-MWEN51E12LR1
  - EN-MWEN51J3RT79
  - EN-MWEN51OK3GDY
  - EN-MWEN51TV9MXR
  - EN-MWEN51ZEEU2R
  - BF-MWEN526G3FJC
  - BF-MWEN52EPWI92
  - BF-MWEN52QGNT8O
  - BF-MWEN52YWDK7D
  - BF-MWEN534LX6K8
  - T-MWEN53A00OFP
  - BF-MWEN652B2DJD
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own."
    check:
      command: "for f in bf-mwen50mpndhm en-mwen50vczals en-mwen512z6mb7 en-mwen51901j5p en-mwen51e12lr1 en-mwen51j3rt79 en-mwen51ok3gdy en-mwen51tv9mxr en-mwen51zeeu2r bf-mwen526g3fjc bf-mwen52epwi92 bf-mwen52qgnt8o bf-mwen52ywdk7d bf-mwen534lx6k8 t-mwen53a00ofp bf-mwen652b2djd; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit backlog delivery-map EN-MWEN53FDRT8P" }
  outputs:
    - { kind: path, ref: backlog/en-mwen53fdrt8p.md, ac: [AC1] }
  effects:
    writes: [backlog/en-mwen53fdrt8p.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23154-0d42-7482-a046-4567f4797f78, usage: { input: 23693, cache_read: 138240, output: 871 }, context_pct: 14.3 }
---

## Closure (2026-12-01)

All 16 members have a final status. Fifteen are DONE. The operator closed BF-MWEN52QGNT8O as WONTFIX
after 13 Codex drain runs without a missing final record. Its task file calls for reopening if a confined
Codex lane again ends without a valid final record.

## Review note (2026-11-27, checked at the head after #1583)

Still open: 6 of its 16 members are DONE and 10 are TODO, every one an agent's, none blocked or routed. A spec
block was added; no check was changed. AC1 reads the members' statuses and fails today, as it should.

Free to start now: EN-MWEN50VCZALS, EN-MWEN51ZEEU2R, EN-MWEN51TV9MXR, BF-MWEN52QGNT8O, BF-MWEN652B2DJD and
T-MWEN53A00OFP. Waiting on a sibling: EN-MWEN51901J5P (after EN-MWEN50VCZALS), EN-MWEN512Z6MB7 (after
EN-MWEN50VCZALS and EN-MWEN51ZEEU2R), EN-MWEN51E12LR1 (after EN-MWEN51901J5P) and EN-MWEN51J3RT79 (after
EN-MWEN51E12LR1).

**One ordering the edges do not hold.** The text below says the clean-up members run in sequence because all of
them edit `_wt_clean` in ops/agents.zsh. But EN-MWEN512Z6MB7 and EN-MWEN51901J5P both become free once
EN-MWEN50VCZALS lands, and both write ops/agents.zsh and tests/ops-tooling.test.mjs. That is an overlap, not a
prerequisite, so no edge was added: launch them one after the other, or the second merges `origin/main` and
repairs the conflict.

One possible WONTFIX for the operator: EN-MWSZHBCBGL0T records that the failure BF-MWEN52QGNT8O guards against
was not seen across thirteen Codex workers, each of which left a valid record.

An agent session in an adopting project spent a day clearing sixteen leftover worktrees and found two drain lanes
that had failed without the failure reaching their tasks. Checked against Orbit at e16a617b:

- Nothing removes a worktree after an Ops dispatch, a headless dispatch or a drain lands; clean-up is manual by a
  documented decision. On one machine's copy of that project, 25 of 43 leftover worktrees were clean and merged.
- Clean-up keeps a detached HEAD and any dirty tree for ever, even when everything in them is on the base.
- 14 of the 43 were clean with one or two unlanded commits: clean-up can never remove them and nothing asks the
  operator to decide.
- A lane's failure lives only in its launcher's state folder; no view joins it to its task.

## Members

Clean-up, in sequence (all edit `_wt_clean` in ops/agents.zsh):

1. BF-MWEN50MPNDHM: re-check a worktree's lock and processes just before removing it (an existing race, fixed first).
2. EN-MWEN50VCZALS: the unattended mode: removes only what no one is in, ends no session, makes no GitHub call.
3. EN-MWEN512Z6MB7: run it after each launch and at a drain's start and end.
4. EN-MWEN51901J5P: remove a detached or dirty worktree when everything in it is on the base (after EN-MWEN50VCZALS).
5. EN-MWEN51E12LR1: count commits as landed by content, or by a merged pull request's head.
6. EN-MWEN51J3RT79: list worktrees that need a decision; archive and remove; `orbit wt drop`.

Failure recording:

7. EN-MWEN51OK3GDY: classify each task's last lane run from the run records.
8. EN-MWEN51TV9MXR: show it in BACKLOG, FOR YOU, `orbit status` and `orbit dispatch status` (after EN-MWEN51OK3GDY).
9. EN-MWEN51ZEEU2R: the drain keeps its report current and routes once-failed and interrupted tasks.

Small defects found on the way, each independent:

10. BF-MWEN526G3FJC: `orbit update` warns about runs their program already ended.
11. BF-MWEN52EPWI92: a by-path hold never lapses while a long session lives.
12. BF-MWEN52QGNT8O: a sandboxed lane cannot write its state record.
13. BF-MWEN52YWDK7D: in yolo a session strands a worktree it unlocked itself.
14. BF-MWEN534LX6K8: the merged pull request lookup ignores its cache.
15. T-MWEN53A00OFP: the ops-view template says CI has no zsh.
16. BF-MWEN652B2DJD: a topic naming a project makes a seedling task's origin fail the scan.

## The failure modes the design was reviewed against

1. A launch takes a lock after clean-up judged the worktree, and clean-up removes the lock anyway (BF-MWEN50MPNDHM).
2. A branch whose commits were never pushed is deleted (EN-MWEN51E12LR1: a local ref first; an empty branch never counts).
3. Staged-only changes are lost under the dirty rule (EN-MWEN51901J5P: the index is compared too).
4. A just-cut or reused worktree is removed under a launch (EN-MWEN50VCZALS: a 15-minute floor, any launch lock blocks).
5. A stale local base after a rewritten base calls unlanded work landed (EN-MWEN50VCZALS: fetch, or skip the run).

## Related, not members

T-MVZTP6F5SCN1 (one WORKTREES view across providers; plans the `x` and `d` keys), T-MW3W8O4LV17O (the DRAIN row
after blocked tasks land), BF-MWAO0VMWZM6W (a mid-rebase worktree's task hold), T-MW1F5PVE5ZHM and BF-MW2VZTLJ070M
(stale worktrees in backlog observations: fewer stale worktrees shrinks both), BF-MWAOFV7Z8OAT.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Operator decision (2026-11-13): automatic clean-up is triggered by every launch and at a drain's end, "to make the most of intervals like that without increasing chron job load and potentially unnecessary github actions or tokens". Options considered: a schedule; a trigger when a pull request lands.

Operator decision (2026-11-13): automatic clean-up is on by default for every adopting project, with a config opt-out. Options considered: off and opt-in per project; on but report-only for a first release.

Operator decision (2026-11-13): a worktree the automatic clean-up removes is deleted at once, as the manual clean-up does; no rest period in the trash. Options considered: 24 hours minus node_modules (the agent's recommendation, to rescue an ignored file); 7 days.

Operator decision (2026-11-13): keep the wider rule: commits that never merged count as landed when every file they changed is identical on the base, or a merged pull request's head equals HEAD, with the commits kept reachable under a local ref before the branch is deleted. Options considered: only merged commits count, the rest go to the needs-a-decision list.

Agent decision (2026-11-13, yolo): a lane's failure is derived from the run records that already exist and shown on its task at once; the task file still changes only through the drain's batched routes pull request. Why: a derived verdict cannot be lost in a crash, costs no pull request or CI run per failure, and works in an adopting project whose own backlog CLI has no `route` verb (docs/CONFIG.md, the required contract). Alternatives: write a failure field into the task file per failure (rejected: a pull request and a CI run for each failure, and it needs a verb the adopter contract does not require); a new outcome log written at failure time (rejected: one more write that a crash can lose, when the run records already hold the facts).

Agent decision (2026-11-13, yolo): the unattended mode fetches the base unless it was fetched in the last 10 minutes, and skips the run when the fetch fails. Why: a design review showed a stale local base is unsafe after a rewritten base, and a drain's end run would otherwise see none of what the drain landed; a git fetch uses no GitHub API allowance. Alternatives: judge against the local ref with no fetch (rejected: unsafe after a rewritten base, and blind to what a drain just landed); fetch on every run (rejected: a launch has just fetched, so it would repeat the same network call).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.
