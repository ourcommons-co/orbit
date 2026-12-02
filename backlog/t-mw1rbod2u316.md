---
id: T-MW1RBOD2U316
title: Research whether backlog lifecycle state should move to an off-branch event log
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/backlog-state-log.md has the measurements with their sources, a section per need, the prior art with URLs and evidence quality, and a recommendation with what would change it; it is listed in docs/README.md. Review item: the substance is reviewed in the pull request; the structural checks establish presence only."
    check:
      command: "f=docs/research/backlog-state-log.md; grep -q '^## Recommendation$' $f && grep -qE '^Recommendation: ' $f && grep -q '^## Measurements' $f && grep -q '^## Prior art' $f && [ \"$(grep -c 'https://' $f)\" -ge 4 ] && grep -q 'backlog-state-log' docs/README.md && grep -q 'pendingMints' $f && grep -q '^function pendingMints' ops/drain.mjs && grep -q 'statusLandings' $f && grep -q '^export function statusLandings' ops/backlog_cli.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: doc, ref: backlog/README.md }
    - { kind: interface, ref: "gh pr list --state merged" }
  outputs:
    - { kind: doc, ref: docs/research/backlog-state-log.md, ac: [AC1] }
  effects:
    writes: [docs/research/backlog-state-log.md, docs/README.md, "backlog/*.md"]
  capabilities:
    required: [gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23450-9878-71b3-a411-deb15de80175, usage: { input: 168198, cache_read: 1614848, output: 15743 }, context_pct: 47 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added and AC1's check tightened.

The reason it was held has gone: it was to wait until a real drain had run, and several have. Its "derive first"
sibling, T-MW1RBO3DWZX6, is still open; neither waits on the other.

The prior art it is to weigh was named only in a note outside the repository. So a worker need not find it again:

- git-bug's data model: https://www.github.com/MichaelMure/git-bug/blob/master/doc/model.md
- Beads: https://pkg.go.dev/github.com/steveyegge/beads@v0.21.9
- grite: https://arxiv.org/pdf/2606.19616
- AgentRoom: https://icml.cc/virtual/2026/78012

These were not re-read by the review: check each still resolves and says what the note claims.

AC1 failed today only because the file is missing, and a file with one heading and an index line would have
satisfied it. It now requires a `## Measurements` and a `## Prior art` section, a line starting `Recommendation:`,
and at least four links. The recommendation goes to the operator: the text below says they decide. Complex: it
weighs a change to where every task's state lives.

Decide on evidence whether backlog lifecycle state (status, criterion marks, claims) should leave the branch for an append-only log; do not migrate anything. Output: docs/research/backlog-state-log.md.

The case for: a task closes in its own PR before that head's `ci-ok` can exist; a drain's mint is invisible until its PR lands (T-MW1M7LR0RHTS) and it needs restart-safe attempts; claims are per machine. The case against: backlog-only PRs land in a median of 3 min (n=57, 2026-10-25 on), closes no longer conflict (T-MW07I8PZ6KTR), a close landing with its work is atomic today, and a log adds a second source of truth and touches every reader of task files.

Answer: how much each need actually costs, measured; whether smaller fixes cover it (a close derived from the merge; local operational events under `.orbit/`); whether the other adopted project still piles up, which this session did not confirm; git ref versus sync branch, including whether GitHub accepts custom ref namespaces and how rulesets and CI treat them; what a compare-and-swap push gives claims. Prior art to weigh, with its evidence quality: git-bug, Beads, grite, AgentRoom (URLs in the note). Name a recommendation and what would change it. The operator decides; mint any follow-up.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Derive first, research the log. Dependency waits become computed, other waits become typed, REFRESH becomes a manual audit; a separate research task tests an off-branch event log against real needs (the drain loop, claims, closing after CI), with no migration until there is evidence. Considered: move lifecycle state off-branch now (large migration, a second source of truth, loses close-lands-with-work, and backlog PRs already land in about 3 minutes); keep the state and schedule REFRESH (rows waiting on free text still need judgement).
- Operator decision (2026-11-04): Do not choose among automating REFRESH's piles. "The fact that its piling up says to me its not being run frequently enough, or maybe its not the right solution at all. The answer may well be that there is a better way to accomplish what REFRESH does." Examine git + PR as currently structured; "Speed vs reliability may not be mutually exclusive." Considered: both piles opt-in, unblock only, notify only.

## Agent decisions

Agent decision (2026-12-02, yolo): Use merged PRs, completed local drains and fixed-revision adopter snapshots as the evidence for the recommendation. Why: each observation has a reproducible population and clock. Alternatives: include the active drain (rejected: its outcomes are still changing); infer adopter staleness from PR titles (rejected: they omit rows that were never picked).
