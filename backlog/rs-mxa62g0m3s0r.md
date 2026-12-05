---
id: RS-MXA62G0M3S0R
title: Research how a Seedling mints and edits tasks in a project whose backlog CLI is its own
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-brainstorm-can-t-mint-see-issue-263.md", session: 9f16512a-333d-4e0b-a8e3-00c36bb0b615 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/seedling-adapter-backlog.md has a `## Needs` section listing what a Seedling session in an adapter-backlog project must be able to do: mint new tasks, and apply the operator's decisions on existing rows (resume, place, unblock, acceptance criteria), as issue #263 reports. Each need is mapped to what Orbit can call today: the backlog CLI contract's read verbs (docs/CONFIG.md, 'The backlog CLI contract'), `commands.mint`, `commands.mintBrief` and `commands.newWorktree` (docs/CONFIG.md:605-607), and `wt mint` (ops/agents.zsh `_wt_mint`). Every path and command it names exists as written. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/seedling-adapter-backlog.md; test -f $f && grep -q '^## Needs' $f && grep -q 'commands.mintBrief' $f && grep -q '_wt_mint' ops/agents.zsh"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: a `## Options` section compares at least these paths. (a) An opt-in in-session backlog worktree for adapter projects, cut through `commands.newWorktree` or `commands.mint`, locked as `backlogWorktree()` does for the built-in backlog (ops/brainstorm.mjs:256-262), with a stated sandbox-compatibility contract for the project CLI's mutators. (b) Changes the session records in the note and the host applies outside the sandbox after exit. (c) Guidance only: the brief and the Ops SEEDLING preview name `wt mint` as a terminal command run with the note's draft, or a MINT row comes back for custom backlogs. For each option the note gives what the seedling sandbox must allow (`sandboxFilesystem`, `markdownOnlyDenies`), what the adapter contract gains, how the host lands it (the built-in landing lints with ops/backlog_cli.mjs), its failure modes and its relative size. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/seedling-adapter-backlog.md; test -f $f && grep -q '^## Options' $f && grep -q 'sandboxFilesystem' $f && grep -q 'markdownOnlyDenies' ops/brainstorm.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "Review item: a `## Evidence` section tests each option against a fixture adapter project built the way tests/helpers/ops-fixture.mjs builds projects. It has a non-built-in `backlog.cli` with its own `new` and status verbs and `commands.mint`/`commands.mintBrief`. One variant locks with `.lock` files under the git common dir, as a real adopter's CLI does. A second variant locks with directories under `backlog.dir`, as ops/backlog_cli.mjs does (`prepareTaskLock`). The section records, with the commands that reproduce it, which writes the seedling sandbox refuses for each variant. No adopting project is named (tests/scan.test.mjs). Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/seedling-adapter-backlog.md; test -f $f && grep -q '^## Evidence' $f && grep -q 'prepareTaskLock' $f"
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "Review item: a `## Decision rule` section, written before `## Evidence`, states how the verdict is chosen. Then a `## Verdict` section picks a path and says whether the guidance-only fix (c) lands first as an interim. The pull request mints the follow-up build tasks as found work. The build task for the chosen path carries the issue's test: an adopted project with `commands.mint` and `commands.mintBrief` and a non-built-in CLI gets a mint path in Seedling, and no brief or menu text names a command or menu entry that does not exist. The verdict also says what an adopting project must change in its own brainstorm brief, which still names Ops → MINT; that change is the project's, after Orbit lands. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/seedling-adapter-backlog.md; test -f $f && grep -q '^## Decision rule' $f && grep -q '^## Verdict' $f && awk '/^## Decision rule/{d=NR} /^## Evidence/{e=NR} END{exit !(d && e && d<e)}' $f"
      expected_exit: 0
  - id: AC5
    covers: docs-accurate
    text: "Before opening the pull request, run `node \"$ORBIT_HOME/ops/socrates.mjs\" panel --file docs/research/seedling-adapter-backlog.md --context <checkout>` on the research findings. Write the write-up's `## Adversarial review` section from the record: each reviewer and how it ran, each challenge with its Accepted, Rejected or Deferred disposition and reason, who raised it and where reviewers disagree. Re-test a challenge that would change the verdict. Fill `**Synthesis:**` with what changed in the findings and verdict after weighing all reviewers. Run `node \"$ORBIT_HOME/ops/socrates.mjs\" panel check --file docs/research/seedling-adapter-backlog.md --require antigravity`; Carbon must have run on `gemini-4-carbon-high`. The synthesis is reviewed in the pull request."
    check:
      command: node "$ORBIT_HOME/ops/socrates.mjs" panel check --file docs/research/seedling-adapter-backlog.md --require antigravity
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. The final PR head's required ci-ok run is the evidence: record its run id, head SHA and result in the PR body, and leave local suite-green unset until it passes."
    check:
      command: npm test
      expected_exit: 0
---

Issue #263 (opened 2026-12-05 by the operator): since e73779d ("Route WORK task intake through Seedling",
EN-MW1GTTDN5FST, 2026-12-03) removed the Ops MINT row, Seedling is the operator's task intake. Seedling can mint only
on Orbit's built-in backlog, though. In an adopted project whose `backlog.cli` is its own, a Ready idea ends as a
draft in the idea note. The operator's decisions on existing rows (resume, place, unblock, acceptance criteria) have
no path from the session at all. The issue's example was a pull-forward review in an adopting project: one new task,
acceptance criteria for an existing plan row and a list of resume, place and unblock changes. None of it could be
applied from the session.

What the seedling verified, 2026-12-05 (sources in the idea note):
- `backlogWorktree()` returns null unless `builtinBacklog(main, backlog)` (ops/brainstorm.mjs:256-257), and
  `--backlog-wt` is refused for any other backlog (:810). `builtinBacklog` accepts only `backlog_cli.mjs` or a shim
  under 4 KB that names it (plugin/lib/builtin-backlog.mjs).
- The seedling sandbox lets the session write only `.md` files, in the ideas folder and the backlog worktree's backlog
  dir (ops/brainstorm.mjs:278-296, `markdownOnlyDenies`). Orbit's own CLI locks with extensionless directories to fit
  this (ops/backlog_cli.mjs:149-182).
- The issue's suggested fix ("the session then runs the project's backlog CLI there") does not work unchanged for the
  adopter in the issue. Its CLI's mutators lock with `.lock` files in `<git common dir>/backlog-locks`, which that
  sandbox refuses. This is why the operator chose research before building.
- Correction to the issue: `wt mint` was not removed. It is a shell command (ops/agents.zsh `_wt_mint`, dispatched in
  `wt()`, present in the installed copy and on origin/main since 8dc50aa). Only the Ops `__mint__` row went. The brief
  (ops/brainstorm_brief.mjs:162) and the SEEDLING preview (ops/ops_menu.zsh:118) say "use wt mint with the note path",
  which the operator read as the removed menu entry. `wt mint` creates one new task per run; it does not edit
  existing rows.
- The backlog CLI contract (docs/CONFIG.md:130-160) has read verbs only, so Orbit has no portable way to call a
  project CLI's write verbs today.
- On the built-in backlog the seedling mint path works: this seedling minted, set a kind, set status (the locked path)
  and linted a probe task in its backlog worktree, each with exit 0.

Out of scope: building any option (the verdict's found-work tasks do that), and changing an adopting project's files.

Operator decision (2026-12-05): Research first: mint an RS task that compares the paths for adapter-backlog Seedlings against the sandbox and adapter contracts before anything is built. Options put to the operator: an opt-in backlog worktree plus a guidance fix (recommended by the agent), host-applied changes after the session exits, a guidance fix only, research first.
Agent decision (2026-12-05, yolo): The RS task also settles whether the interim guidance fix (brief and Ops SEEDLING preview naming `wt mint` as a terminal command, or restoring a MINT row for custom backlogs) lands before the larger change. It mints the follow-up build tasks as found work. Why: the operator chose research before building, and the guidance fix is one of the compared options. Alternatives: mint the guidance fix now as its own task (rejected: the operator chose research before building anything); leave follow-ups for a later seedling (rejected: the verdict would strand without tasks).

Related: EN-MW1GTTDN5FST (the 2026-12-03 decision this revisits: "Keep Seedling available for note-only intake and
offer wt mint from that note when a custom backlog configures both mint commands"), EN-MW2WV8NHSRBN (Edit/Write in a
seedling with no backlog worktree), EN-MX5F870DQCSN (Seedling child reconciliation; reads the same brief lines).
