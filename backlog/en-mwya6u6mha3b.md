---
id: EN-MWYA6U6MHA3B
title: Design a lean mint path for a session that already holds the context
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "Review item: docs/research/lean-mint-path.md records the spike, with sections Evidence, Options, Decisions, Recommendation and Limits. Evidence gives the measured cost of today's Ops MINT path against the lean landing of T-MWY9KF0B9GJ4 (Orbit PR #1568): its steps, wall-clock time and the CI jobs each ran, including the one failed backlog round. Options compares at least a new command (`orbit backlog land <file>`, proposed) against extending ops/seedling_land.mjs. The substance is reviewed in the pull request; the check proves only that the sections exist."
    check:
      command: "f=docs/research/lean-mint-path.md; grep -q '^## Evidence' $f && grep -q '^## Options' $f && grep -q '^## Decisions' $f && grep -q '^## Recommendation' $f && grep -q '^## Limits' $f && grep -q 'T-MWY9KF0B9GJ4' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report names the code a lean path would reuse or meet, as the repository has it: ops/backlog_mint.mjs (cutMintWorktree, a bare `git worktree add` with no install), ops/seedling_land.mjs (lint, PR, merge and consent for a backlog-only branch), plugin/lib/rule-guard.mjs (the guard that refused the cross-repository Write), ops/agent_holds.mjs (the hold scan), plugin/lib/generality.mjs (scanText) and the backlog job in .github/workflows/test.yml. docs/README.md indexes the report. Every command, key or flag that does not exist yet is marked proposed."
    check:
      command: "f=docs/research/lean-mint-path.md; for p in ops/backlog_mint.mjs ops/seedling_land.mjs plugin/lib/rule-guard.mjs ops/agent_holds.mjs plugin/lib/generality.mjs .github/workflows/test.yml; do test -f $p && grep -qF $p $f || exit 1; done; grep -q 'cutMintWorktree' $f && grep -q 'scanText' $f && grep -qi 'proposed' $f && grep -q 'research/lean-mint-path.md' docs/README.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: Decisions answers each open question with its reason: (a) how a session in one project lands a task in another without owning that project's worktree, and what plugin/lib/rule-guard.mjs sees when it does; (b) which session, if any, owns the worktree the command cuts, so that ops/agent_holds.mjs does not block dispatch, and how a CI repair finds the branch once the worktree is removed; (c) how a target project declares the checks its backlog-only CI runs, so the command runs them before the push (for Orbit: `backlog lint`, tests/scan.test.mjs and BACKLOG_INTEGRITY_TESTS from chain/base-verdict.mjs, noting which need node_modules), and whether `orbit backlog lint` should run scanText itself; (d) how the operator's consent decision below fits AGENTS.md's 'push, open a pull request, merge only when the operator asks'; (e) when a session mints in place and when it hands the idea to Ops MINT. The check proves only that each topic is named."
    check:
      command: "s=$(sed -n '/^## Decisions/,/^## Recommendation/p' docs/research/lean-mint-path.md); for k in rule-guard agent_holds node_modules BACKLOG_INTEGRITY_TESTS AGENTS.md 'Ops MINT'; do printf '%s' \"$s\" | grep -qF \"$k\" || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The Recommendation turns into work. Its pull request mints, as found work, at least one Orbit build task (a feature for the lean command with its preflight, and a docs change saying when to use which path, as one task or several) whose body names EN-MWYA6U6MHA3B as its source and carries this task's operator decisions. Adopter-side changes (a mint worktree with no dependency install, a backlog-only CI path that still reports every required check and keeps the merge-queue rerun short for backlog-only changes) are written in the report as proposals for the operator to mint in that adopter's own backlog, naming no adopter, since Orbit holds nothing project-specific."
    check:
      command: "grep -l 'EN-MWYA6U6MHA3B' backlog/*.md | grep -v 'backlog/en-mwya6u6mha3b.md' | grep -q . && grep -qi 'adopter' docs/research/lean-mint-path.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_mint.mjs }
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: path, ref: plugin/lib/generality.mjs }
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: chain/base-verdict.mjs }
  outputs:
    - { kind: doc, ref: "docs/research/lean-mint-path.md", ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: "docs/README.md, the research index", ac: [AC2] }
    - { kind: path, ref: "backlog/<follow-up build tasks>", ac: [AC4] }
  effects:
    writes: ["docs/research/lean-mint-path.md", "docs/README.md", "backlog/*.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 30.517661, session: ea61ac98-eca9-48bb-9ac7-dd2e7817cdf0, usage: { input: 144, cache_creation: 323856, cache_read: 17298951, output: 134803 }, context_pct: 35.4 }
---

Minting through Ops MINT is slow, and most of the cost is the cold start: a fresh agent session that rediscovers from
a title and an interview what the session that found the problem already knew. On 2026-11-27 a session that had just
diagnosed a failed headless dispatch wrote T-MWY9KF0B9GJ4 itself, and it landed as Orbit PR #1568. The landing took
seconds and CI ran only the backlog job. This spike works out how to make that path a first-class way to mint, and
mints the build tasks it recommends. It changes no code.

## Decisions

Operator decision (2026-11-27): Spike first: an RS task that settles the open questions and then mints the build
tasks, rather than building the command now.
Operator decision (2026-11-27): Session's push grant is enough: outside yolo the lean command pushes and opens the
pull request without a separate consent prompt, and merges only under yolo or a standing grant.
Agent decision (2026-11-27): the task names no adopter. Why: Orbit's generality scan (`scanText` in plugin/lib/generality.mjs) refuses the name of the adopter the idea came from, the failure the lean path hit on #1568. Alternatives: name the adopter (rejected: tests/scan.test.mjs fails); mint the adopter half here too (rejected: it changes another repository, so it belongs in that adopter's backlog).
Agent decision (2026-11-27, yolo): the lean path is a new command, `orbit mint --from <file>` (proposed), run by the installed Orbit, with its landing step shared with ops/seedling_land.mjs. Why: `orbit backlog` hands every argument to the project's own CLI resolved from the current checkout, so a `land` verb would be missing under a custom CLI, could not target another repository, and in the dev copy would run unmerged code to push and merge. Alternatives: `orbit backlog land <file>` (rejected: those three faults); extend ops/seedling_land.mjs alone (rejected: it lands what a session already wrote into the worktree, and that write is what the guard refuses).
Agent decision (2026-11-27, yolo): no check in plugin/lib/rule-guard.mjs changes, and the mint worktree is cut unlocked and owned by no session. Why: the command is a process and not a tool call, so the guard never judges it, and an unlocked worktree keeps the guard refusing hand edits. Alternatives: teach the claim hook to claim across repositories (rejected: it makes the session a worker in a project whose rules it was not started with, and leaves holds on that worktree); a foreign lock as a brainstorm's (rejected: `place` does not refuse a foreign worktree, so any session could edit it).
Agent decision (2026-11-27, yolo): the first version lands only under the target repository's yolo, and with `--repo` (proposed) even the push needs the target's yolo. Why: no existing grant names a session's own mint, and the session's push grant is a grant under its own project; the `--repo` half narrows the operator's decision for that one case and is theirs to widen. Alternatives: read batches/STANDING-GRANT.md as covering mints (rejected: its terms set `authorisation.mint` to `none`); push into any repository on the session's grant (rejected: a command the guard cannot see would carry one project's grant into another's).
Operator decision (2026-11-27): Let the session's push grant carry across repositories: with `--repo` the lean command pushes and opens the pull request in the target on the session's own grant, with no prompt, as it does in the session's own repository. This supersedes the `--repo` half of the agent decision above; landing still needs the target's yolo.
Agent decision (2026-11-27, yolo): the generality scan goes into `orbit backlog lint` behind an opt-in key, and a project declares its other backlog-only checks in `backlog.preflight` (both proposed). Why: every mint path runs lint, and a seedling hit the same failure on 2026-11-13. Alternatives: scan only inside the lean command (rejected: Ops MINT, seedlings and found work would still spend a CI round); scan in lint for every project (rejected: the denylist is Orbit's own).
Agent decision (2026-11-27, yolo): five build tasks are minted, smallest first, and the command is split into a same-repository version and a later extension. Why: two independent critiques (ops/socrates.mjs, one Claude turn and one Codex turn) found the single eight-point command task bundled separable risks and that another repository carries its own consent question. Alternatives: one task for the whole command (rejected: those findings); leave the slow CI scan as a note (rejected: 138 s of every backlog-only job is measured work, minted as CH-MWYB95RERCKA).

## What happened (the evidence to start from)

1. **The research was already done.** The finding session had read ops/dispatch_headless.mjs,
   lib/router/activation.mjs, lib/router/project-guards.mjs, docs/ROUTER-ADOPTING.md and docs/PROVIDERS.md, and found
   the blocker by calling `requireProjectGuards` directly. Minting itself added about six greps and one written file.
2. **The worktree cost nothing.** A bare `git worktree add -b chore/mint-<slug> <path> origin/main`, then
   `orbit backlog new`, `lint`, `ready` and `lint --run-checks` with the installed Orbit. No `npm ci`.
   `cutMintWorktree` in ops/backlog_mint.mjs already cuts Ops MINT's worktree this way, so for Orbit the saving is the
   session, not the install.
3. **The guard stopped the session at the repository edge.** Its Write into the Orbit worktree was refused ("a
   worktree no session owns", plugin/lib/rule-guard.mjs), and so were EnterWorktree on another repository's path and
   removing the stub. The operator copied the file in and ran `git add`, `commit`, `push -u` and
   `gh pr create --fill`. An earlier attempt had cut the worktree in the installed copy, where the installed-copy
   guard refused it.
4. **CI was cheap.** The `scope` job classified the PR backlog-only, so only the `backlog` job ran (about 2.5
   minutes): `backlog lint`, `node --test tests/scan.test.mjs` and the doc-to-task integrity tests
   (`BACKLOG_INTEGRITY_TESTS` in chain/base-verdict.mjs).
5. **CI still failed once.** The generality scan flagged three lines that named the adopting project. Nothing local
   ran it: `.githooks/pre-commit` refuses only installed-copy and `main` commits, and `orbit backlog lint` does not
   scan generality. The fix was rewording, proved with `scanText(text)`.
6. **The merge was direct.** Once `ci-ok` was green, `gh pr merge 1568 --merge --delete-branch` merged in about a
   second: Orbit's `main` has no merge queue, so nothing reran. The speed is not the `gh` CLI; it is that no queue and
   no second CI run sat behind it. An adopter that lands through a merge queue repeats its required checks on the
   queued commit in a `merge_group` run. That is worth keeping for code, but for a backlog-only pull request it buys
   little (proposal 4).

Facts checked while minting: tests/scan.test.mjs imports only `node:` modules and plugin/lib/generality.mjs, while
tests/design-map-retrieval.test.mjs, one of the integrity tests, imports `yaml` and so needs node_modules.
Run from a fresh worktree of this repository with no `npm ci`, `orbit backlog lint` fails with "Cannot find package
'yaml'" (ops/backlog_cli.mjs imports it), so the lean path depends on running the installed Orbit's CLI against the
worktree, as #1568 did. ops/seedling_land.mjs already lints, opens the PR, queues or waits for the merge and asks consent, but only for a
`chore/mint-brainstorm-*` branch inside the same repository (`prepare`).

The adopter the idea came from mints today through its own script. It cuts a worktree that runs a full package
install, launches a fresh interviewing session, and lands through several required checks and a merge queue: 6 to
25 minutes from PR to merge, with no backlog-only CI path. That half of the proposal belongs in the adopter's backlog
(AC4). Its merge queue reruns those checks on the queued commit, which Orbit's direct merge does not (evidence 6).

## Proposal to evaluate (from the operator's idea)

1. A command, `orbit backlog land <file>` or `orbit mint --from <file>` (both proposed), that takes a finished task
   file, cuts `chore/mint-<slug>` from the target's fresh base with no install, allocates the id, writes the body,
   runs lint, ready, `--run-checks` and every check the target's backlog-only CI runs, then commits, pushes, opens
   the PR and queues the merge where the grant allows. `--repo` names the target, `--check` previews.
2. Minting in place becomes the default when a session has just diagnosed the problem; Ops MINT, with its interview,
   stays for ideas that come with no research behind them.
3. Adopters cut mint worktrees with no dependency install, keeping their git hooks.
4. Adopters gain a backlog-only CI path modelled on Orbit's `scope` job, which still reports every required check
   name, and which also keeps the merge queue's `merge_group` rerun short (or skips the queue) for a backlog-only
   pull request, while code still lands through the full queue.
5. The checks the backlog-only CI job runs are run locally before the push, so no mint spends a CI round on what a
   local check catches.

## Open questions the Decisions section must answer

See AC3. Answer each one from the code, not from this description. Where the answer is that a guard should trust
the command, say exactly which check in plugin/lib/rule-guard.mjs changes, and why that does not reopen what the
guard exists to stop.
