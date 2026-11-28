---
id: EN-MV3M1YA48GO5
title: Give /unblock its own Ops row and full-screen view, with a dry run
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A new module, ops/unblock_view.mjs, builds what the row and view show as pure functions over unblock_queue.mjs's `queue()`: the row label (\"UNBLOCK · <N> holds · frees <M>\", or \"UNBLOCK · nothing held\" for an empty queue) and the pane: every cluster in rank order, each item with its kind (blocked, decision, prerequisite), its blocked_reason or owner, what it frees and its tree. That is everything the /unblock session shows before its first question. Tests run it over fixture ledgers, with ANSI stripped before matching."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "`node ops/unblock_view.mjs --repo <dir> --dry-run` prints what /unblock would do and runs nothing: (a) the day's branch chore/refresh-unblock-<date>, and whether the session would cut it from origin/<base> or reuse the branch or worktree that exists. That decision comes from a pure function factored out of unblock.mjs's cutDayWorktree, which cutDayWorktree then uses too, so the dry run and the real cut cannot disagree. (b) For each cluster in rank order, the question per item with its options by kind. (c) For each option, the change it would apply: status TODO, WONTFIX and a move to archive/, owner to agent, a depends_on edit, or the decision line alone. (d) The landing: one backlog-only PR to <base>; with yolo on, the dry run says the session takes the recommended option without asking. A test pins that the option names match plugin/commands/unblock.md step 3. Another runs the dry run on a fixture repo and asserts that it fetches nothing and leaves the tree digest, branches and `git worktree list` unchanged."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "The Ops menu has an UNBLOCK row (`__unblock__`, 🔓) with no number key, after LOAD and before NOT LANDED, so rows 1-10 keep their numbers. Its label comes from <cache>/unblock.row, written when the cache builds its pane through _ops_preview __unblock__, so the preview computes nothing. Where the project has no backlog, _ops_capabilities lists `__unblock__<TAB>backlog` and the row reads unavailable. tests/ops-ui.test.mjs updates ROW_KEYS and pins the row's place, its label and its unavailable form."
    check:
      command: "node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: "Enter on the row opens _ops_unblock_view, a full-screen view (ops_fzf --mode view, as _ops_load_view does) of the ranked queue. In it, u starts /unblock through _backlog_unblock, the same function BACKLOG's ctrl-u calls (it is not copied, and ctrl-u stays); n shows the dry run; ctrl-r reads the queue again; esc goes back to the menu. The wiring is pinned at source level, plus a run of the real function on a throwaway checkout behind `{ skip: NO_ZSH }` that shows the row, the view and n leave that checkout's branches and worktrees as they were."
    check:
      command: "node --test tests/ops-ui.test.mjs && zsh -n ops/ops_menu.zsh && zsh -n ops/backlog.zsh"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md has a section `## UNBLOCK: what holds the backlog back`. It covers the row, the pane, the view's keys (u, n, ctrl-r, esc), what the dry run prints, and how the row relates to BACKLOG's ctrl-u and to REFRESH. The menu table and the row list mention UNBLOCK, and its \"Behaviour the tests pin\" list names the new tests. plugin/commands/unblock.md step 1 names Ops → UNBLOCK as a way to start a session. The header comments in ops_menu.zsh and ops_view.sh list the row."
    check:
      command: "grep -q '^## UNBLOCK' docs/OPS-MENU.md && grep -q 'Ops → UNBLOCK' plugin/commands/unblock.md && grep -q 'UNBLOCK' ops/ops_view.sh && grep -q 'UNBLOCK' ops/ops_menu.zsh"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes, with zsh -n on the changed zsh files and shellcheck on ops/ops_view.sh."
    check:
      command: "npm test && zsh -n ops/ops_menu.zsh && shellcheck -S warning ops/ops_view.sh"
      expected_exit: 0
actuals: { run: 2026-10-11-3-ops-surfaces-0-4, unit: 7, model: gpt-6.1-sol, pr: 220, cycle_minutes: 59, ci_attempts: 1, first_pass: true }
---

/unblock (plugin/commands/unblock.md) is reachable only from BACKLOG's ctrl-u or by hand, and nothing shows what it
will do before a Claude session starts. Its queue (ops/unblock_queue.mjs) is not on the menu at all. Give it a row
like the other features: an UNBLOCK row that shows how much is held at a glance, and a full-screen view of the ranked
queue that can start /unblock. Add a dry run that prints, without starting a session, the worktree it would cut or
reuse, each question with its options, the change each answer would make, and how the answers would land. The
operator can then judge a session before spending one.

Out of scope: changing what /unblock asks or writes, or the queue's ranking.

Related, not dependencies: EN-MV3G8PJ55TNX adds a `found` cluster to the queue, and once it lands the view and dry
run show it with no further change. NF-MV3G8ORUXYLF changes how /unblock asks under yolo; the dry run's yolo line
should follow it. NF-MV3GJ01WXBJB adds another key-less EINSTEIN row (whichever lands second keeps NOT LANDED last).
EN-MV3IAFFWEXJ0 and EN-MV3IAG6AWQ82 restyle every Ops view. /unblock itself came from T-MUV5RY7D8T3N (archived).

Agent decision (2026-10-11, yolo): the row has no number key and sits after LOAD, before NOT LANDED. Why: rows 1-10
keep their numbers and ops_view.sh pick's key list stays as it is; this is the place TOKENS and LOAD were added.
Alternatives: insert it after REFRESH and renumber the rows below; give it key 0 in place of MEMORY.

Agent decision (2026-10-11, yolo): "its own dedicated page" means a full-screen Ops view plus its own docs/OPS-MENU.md
section, as LOAD and TOKENS have. Why: that is the pattern the other features follow. Alternatives: the preview pane
alone; a standalone HTML page.

Agent decision (2026-10-11, yolo): the dry run is a read-only `--dry-run` flag on ops/unblock_view.mjs, shown by the
view's n key, as WORKTREES' n is the dry run of its clean-up. Why: it is deterministic, costs no Claude session, and
can be tested. Alternatives: a `/unblock --dry-run` argument, which would cost a session and depend on the model.

Agent decision (2026-10-11, yolo): BACKLOG's ctrl-u stays, and both entry points call _backlog_unblock. Why: there is
one launch path and existing habits keep working. Alternatives: move the launch to the new row only.

Agent decision (2026-10-12, yolo): the deterministic dry run shows the command's protocol options by kind;
for decisions it names the task-specific recommendation step and possible write effects. Why: step 3 reads
both the task and relevant code before recommending concrete options, so a read-only queue preview cannot
truthfully preselect them. Alternatives: invent decision choices from titles; start a model session for a dry run.
The view's n key replaces the full-screen queue with the dry run; ctrl-r returns to a fresh queue.
