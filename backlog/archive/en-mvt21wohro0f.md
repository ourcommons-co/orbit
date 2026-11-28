---
id: EN-MVT21WOHRO0F
title: "Ledger cycle_minutes for Ops-dispatched tasks: dispatch session start to pull request merge"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs ledger` (ops/backlog_ledger.mjs) fills `cycle_minutes` for a closed task whose actuals carry a `session` but no `cycle_minutes` (an Ops or headless dispatch, not a BATCH unit): the start is the first timestamp in that session's transcript (Claude: the candidates ops/task_actuals.mjs already resolves for the session; Codex: its rollout), the end is the committer date of the commit that added `backlog/archive/<id>.md` to the current branch (`git log --diff-filter=A --format=%cI -- <archive file>`), and the row carries `cycle_source: landed`; a BATCH row keeps its `unit-start`→`unit-end` figure with `cycle_source: unit`. A missing transcript, an archive file not yet committed, or a start after the end leaves `cycle_minutes` null, never 0. Named tests in tests/backlog-cli.test.mjs over a scratch repository with a committed archive move and fixture Claude and Codex transcripts, including the three null cases, assert the JSON row and the text table's MIN column."
    check:
      command: "grep -q 'cycle_source' ops/backlog_ledger.mjs && grep -q 'ledger fills cycle_minutes for an Ops dispatch' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's ledger paragraph (the `cycle_minutes` definition, today 'from unit-start to unit-end, or to the close when the unit has not ended') names both sources and the `cycle_source` field, and backlog/README.md's actuals section says Ops dispatch rows get their cycle from the ledger, not from `done`."
    check:
      command: "grep -q 'cycle_source' docs/CONFIG.md && grep -q 'cycle_source' backlog/README.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.509142, session: 94387777-9a25-478f-98be-b7536e66a273, usage: { input: 101, cache_creation: 143375, cache_read: 7274588, output: 45341 } }
---

The routing ledger's `cycle_minutes` comes only from a BATCH unit's `unit-start`→`unit-end` (docs/CONFIG.md:222;
ops/backlog_ledger.mjs reads `a.cycle_minutes` and nothing else), so every task closed by an Ops `task` dispatch or
`orbit dispatch --headless` shows `?` in the MIN column. On 2026-10-29 the operator asked for Wave A's throughput
measured from the dispatch session's start to the pull request's merge, and it had to be computed by hand: a
one-off script read each session transcript's first timestamp and `gh pr list --json mergedAt`, giving cycles of
31/23/46/25/24/25 minutes (median 25) for six 1-to-3-point tasks. That measurement is what sizes a day's dispatch
waves and what compares the Ops path with BATCH's 1.24 units an hour; it should come from `ledger`.

Why the landing commit rather than `gh`: the archive move lands in the task's own pull request, so the commit that
adds `backlog/archive/<id>.md` to the base branch is the merge (or squash) commit, dated when GitHub merged it; it
is readable offline from the checkout the ledger already runs in, and it is the same instant `mergedAt` names.
A task closed without a pull request (an operator's local `done` committed by hand) gets that commit's date, which
is still when it landed. Why the transcript's first timestamp: it is the moment the dispatched session began, and
the Codex rollout and Claude project transcript both carry it; `done` does not record a dispatch time, and the
worktree's branch is gone after the merge.

Ops-dispatched Claude rows have no `session` today (BF-MVT21WI2VYV1); until that lands they stay `?`, as they do
now. Codex rows have one and gain a cycle at once. Not a dependency: the ledger change is testable with fixture
transcripts of either provider.

## Tests that prove it

- tests/backlog-cli.test.mjs: 'ledger fills cycle_minutes for an Ops dispatch', a scratch repository with a task
  closed in one commit that moves it to the archive, a temporary HOME holding a fixture Claude transcript (first
  line timestamped) in the projects folder for the task's worktree path and a fixture Codex rollout; asserts
  `cycle_minutes` and `cycle_source: landed` in `ledger --json` and the MIN column in the text table; a BATCH-style
  row with its own `cycle_minutes` keeps it with `cycle_source: unit`; the null cases: no transcript, archive move
  uncommitted, transcript dated after the landing commit.
- tests/operator-docs.test.mjs (or the docs greps in AC2): the definition names both sources.

## Agent decisions

Agent decision (2026-10-29, yolo): the landing date reads `git log --first-parent --no-renames --diff-filter=A` over the archive folder in one call, not the criterion's literal `git log --diff-filter=A -- <file>`. Why: verified on a scratch repository, without `--first-parent` git follows the merged branch and dates the agent's own close commit, before CI and the merge; with it, the merge (or squash) commit, the instant `mergedAt` names. Alternatives: the literal command (rejected: dates the close commit, not the merge); `gh pr list --json mergedAt` (rejected: needs the network and GitHub, where the task asks for the offline checkout).

Agent decision (2026-10-29, yolo): a Claude session's transcript is looked up in the folders closure reads (the main checkout's and the ledger's checkout's), then in any `~/.claude/projects` folder whose name carries the task id, as the task's worktree does (task_brief.mjs `branchNameFor`). Why: after the merge the worktree is gone and the ledger runs elsewhere, and the id in the folder name finds it without copying the branch slug rules. Alternatives: rebuild the exact worktree path from the title (rejected: a retitled task misses, and task_brief.mjs is a script that cannot be imported); check every projects folder (rejected: 4458 folders on the operator's machine).

Agent decision (2026-10-29, yolo): the evaluation gate's cycle-minutes median keeps counting unit cycles only (`cycle_source` other than `landed`). Why: the gate compared unit cycles before this change, and a landed cycle starts at the session rather than at `unit-start`, so mixing them would shift existing verdicts silently. Alternatives: let landed cycles feed the gate (rejected: compares two different measures and changes verdicts on old data); add a separate landed-cycle check (rejected: its threshold belongs in the research note first, outside this task).
