---
id: T-MVZTP6F5SCN1
title: Show every worktree and agent pair across providers in one WORKTREES view
type: EN
kind: ops-view
status: DONE
owner: agent
stream: implement
points: 8
depends_on: [T-MVZTP5WF8AWN, T-MVZTP6AGE4NH]
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md", session: 34e87158-bc49-442e-ac9a-0cca7c7de2d5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function in ops/clean_view.mjs (or a new ops/agent_rows.mjs it calls) builds WORKTREES rows from fixture inputs covering every launch route in docs/research/launch-destinations-and-navigation.md's inventory: a Claude Agent View row (from `claude agents --json --all`, joined to its worktree by cwd, state working/blocked/done/failed/stopped), a Codex daemon task (from `codex agents` output, format recorded in the PR body after running it on the installed CLI), a Claude/Codex/Mirror tab session (agent_holds), a headless run (dispatch_headless run.json), a BATCH unit under its supervisor, and a worktree with no agent. Each row names provider, worktree, task id, state and the one action available to the operator (attach, focus tab, resume, stop, remove row, clean). A blocked or waiting row is flagged distinctly from working and done. Tests over the fixture rows, ANSI stripped."
    check:
      command: "grep -q 'WORKTREES rows cover every launch route' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='WORKTREES rows cover every launch route' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "Row actions dispatch per provider and mode, pinned at source level and behind { skip: NO_ZSH } against a throwaway checkout with stubbed `claude`/`codex`: Enter on a Claude background row runs `claude attach <id>`; on a Codex daemon row opens `codex agents` (or `codex resume <thread>` when the thread id is known); on a tab row focuses the recorded terminal (`_wt_agent_go`, unchanged); on a headless row prints `orbit dispatch status` for it; `x` stops (`claude stop` / existing Codex and Mirror stops, never the daemon or the main checkout); `d` removes a finished Claude row (`claude rm`, refused with Claude's reason when it says not deleted). A row never offers an action its mode cannot do (the study's capability table)."
    check:
      command: "grep -qF 'claude attach' ops/agents.zsh && grep -qF 'codex agents' ops/agents.zsh && zsh -n ops/agents.zsh && grep -q 'WORKTREES row actions dispatch per provider and mode' tests/ops-tooling.test.mjs && node --test --test-name-pattern='WORKTREES row actions dispatch per provider and mode' tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "The view never writes to the repository or to any provider state: a digest of the fixture tree and of the stubbed provider call log before and after rendering are equal (as tests/ops-backlog.test.mjs 'view writes nothing' does), and a provider listing that fails or times out renders the rows it has with an 'unavailable: <provider>' band rather than an empty view (OKF/for_you freshness rule: never silently healthy)."
    check:
      command: "grep -q 'WORKTREES writes nothing to the repository or to a provider' tests/ops-worktrees.test.mjs && grep -q 'WORKTREES shows an unavailable band for a provider it cannot read' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='WORKTREES writes nothing to the repository or to a provider|WORKTREES shows an unavailable band' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section describes the per-provider rows, the state flags, the keys (enter, r, R, c, n, x, d) and what each does per provider, names the new tests in 'Behaviour the tests pin', and the deck section says ⌘3 opens this view (not a 'Codex' tab); docs/PROVIDERS.md's launch table says where each mode shows up."
    check:
      command: "grep -qF 'claude attach' docs/OPS-MENU.md && grep -qF 'claude attach' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The final PR head has a passing required ci-ok run (zsh -n on changed zsh files included), recorded with run id and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/clean_view.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/agent_labels.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: doc, ref: docs/research/launch-destinations-and-navigation.md }
  outputs:
    - { kind: path, ref: ops/clean_view.mjs, ac: [AC1, AC3] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/clean_view.mjs, ops/agent_rows.mjs, ops/agents.zsh, tests/ops-worktrees.test.mjs, tests/ops-tooling.test.mjs, tests/agent-deck.test.mjs, docs/OPS-MENU.md, docs/PROVIDERS.md, changelog.d/t-mvztp6f5scn1.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a236dd-2c5b-73c2-9acf-dcd64f262abc, usage: { input: 125943, cache_read: 2579200, output: 6906 }, context_pct: 55.7 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; the main work is not done. A spec block was added and all four checks rewritten: two of them passed
with nothing done.

**Landed:** both prerequisites. The background-session reader reads `claude agents --json --all` with each
session's folder, and the provider labels exist (ops/agent_labels.mjs, #1052). **Not landed:** no `claude attach`
anywhere; no `x` or `d` key in the view; no rows for headless runs; no "unavailable" bands. The line references
below have moved: find `_wt_view`, the deck roles and `_bg_sessions` by name.

**The checks.**

- AC1 ran the whole test file, which passes today. It now names the test 'WORKTREES rows cover every launch
  route'.
- AC2 used `rg`, which a CI runner may lack, and its name pattern "WORKTREES" already matched existing tests. It
  now uses `grep` and names 'WORKTREES row actions dispatch per provider and mode' in tests/ops-tooling.test.mjs.
- AC3's pattern matched an existing test and passed today. It now names 'WORKTREES writes nothing to the
  repository or to a provider' and 'WORKTREES shows an unavailable band for a provider it cannot read'.
- AC4 used `rg`; its grep for "codex agents" in docs/OPS-MENU.md already passed; and it required the Codex role
  title to be gone from ops/tab_status.mjs, which is now the standing title of every Codex role tab and must stay.
  It now requires `claude attach` in docs/OPS-MENU.md and docs/PROVIDERS.md. How ⌘3 is titled is the
  implementer's, as the text below says.

All four fail today. tests/ops-worktrees.test.mjs takes about two and a half minutes whole on this machine: run
named tests. AC1 needs the output format of `codex agents` recorded from an installed CLI, so the worker needs
both CLIs on its machine. ops/agent_rows.mjs is created if the pure function is split out. No write is on a
severity list: `consequence: low`.

Overlaps, none a prerequisite: T-MVZTP65OSH7B (the same background-session code); EN-MWEN51J3RT79 (key `a` in the
same view; it keeps this task's keys if this lands first); EN-MWEN51TV9MXR (failed states: read the same reader);
the clean-up chain in ops/agents.zsh. The retirement line about PROGRAMS below is history.

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: the unified WORKTREES view still needs every worktree/agent pair; treat PROGRAMS as historical navigation and coordinate retained run history and live BATCH tiles with EN-MW3FCB8KN4CU.

## What is wanted

One place that lists every (worktree + agent) pair regardless of provider (Claude, Codex, Mirror/Beam) or mode
(tab, background, headless, BATCH unit), says what state each is in and who needs the operator, and offers the
one action that mode supports. The operator asked for this on 2026-11-03 after seeing Agent View pile up, a deck tab
titled "idle main" whose Agent View said new sessions would start in a worktree, and a "Codex agents command
centre" that turned out not to exist (the deck's "🟣 Codex" ⌘3 tab runs the `wt` picker: `ops/agent-deck.applescript:170-177`,
`ops/tab_status.mjs:62`).

Operator decision (2026-11-03): mint the lifecycle bugfixes (T-MVZTP5WF8AWN, T-MVZTP613F46M, T-MVZTP65OSH7B,
T-MVZTP6AGE4NH) and this unified view together; the view extends WORKTREES rather than adding a new dashboard.

## What already exists (verified in the seedling)

No single view lists every pair. Closest:

- WORKTREES (`_wt_view`, `ops/agents.zsh` ~:1522; rows from `ops/clean_view.mjs`): worktrees grouped under the
  live agent holding each, chain units under their supervisor, a trunk band; providers Claude, Codex, Mirror
  processes, the Codex daemon, chain runs; keys enter → agent's tab (`_wt_agent_go`), r resume / R fresh (claude,
  codex, mirror via `ops/stranded_resume.mjs`), c clean, n dry run, ctrl-r reload. Gaps: shows only live processes;
  cannot attach to a Claude background session or a Codex daemon task; no headless run history; `bg` rows
  mislabelled (T-MVZTP6AGE4NH).
- FOR YOU (`ops/for_you.mjs:47-74`): only WAITING root sessions, Claude and Codex, Mirror excluded; focus only.
- ⌘3 `wt` picker (`_wt_pick`, ~:454-483): every worktree with ● if an agent; Enter cds and pre-types a command.
- ⌘2 `claude agents`: Claude only, Claude's own controls. PROGRAMS: supervisors/units. `orbit status`,
  `orbit dispatch status`: read-only, no agent rows.
- `_bg_sessions` (~:346-354) already parses `claude agents --json` (pid, id, state); T-MVZTP5WF8AWN adds `--all` and
  cwd. The join Claude row ↔ worktree is by `cwd` (rows carry `id`, `sessionId`, `cwd`, `state`, `pid`, `status`,
  `waitingFor`, `name`; https://code.claude.com/docs/en/agent-view). Claude's verbs: `attach`, `logs`, `stop`,
  `respawn`, `rm`. Codex's: `codex agents`, `resume`, `fork`, `queue`, `archive` (codex-cli 0.166.0 `--help`).
- The launch study docs/research/launch-destinations-and-navigation.md (T-MVUD3KAWIMP3) inventories every route
  (:64-107), lists five identities that must not be conflated (task, execution session, workspace ownership,
  presentation destination, attention; :143-167), gives the per-mode capability table (:169-203: which modes can
  attach, detach, stop, resume), and proposes this view as package N after R (tab routing) and Q (identity joins);
  it rejects automatic backgrounding (:242-245). R and Q are unminted; this task takes only what N needs from Q
  (the cwd join and `--all`) and does not change launch routing.

## Design to follow

Design map, consulted 2026-11-03 (routed domains: architecture-and-boundaries, interfaces-and-apis,
process-and-delivery; also reliability-and-operations entries that fit):

- BVC-11-CENTRAL_AGENT_VISIBILITY (rule): "a single dashboard or inbox showing each task's status, progress,
  results and pending requests for input". Check to satisfy: "list every active agent task, its state, and which
  ones await human input from one place". Anti-pattern: status scattered across logs, Agent View and PRs.
- AAEG-20-DASHBOARD_DESIGN_PRINCIPLES (rule): primary signals on one screen without scrolling; colour for severity
  only (waiting/failed stand out, working/done do not compete); only columns that change what the operator does.
  So: extend WORKTREES, do not add a second view beside it, and keep the band compact.
- DAI-06B-MULTIAGENT_AGGREGATE_STATUS (pattern): compressed aggregate with blocked agents flagged distinctly;
  drill-down (the preview pane, `claude logs`, `orbit dispatch status`) for detail, never interleaved logs.
- DAI-06A-MULTIAGENT_ABSTRACT_UNTIL_FAILURE (trade-off): task-level progress while fine; on failure, which provider
  and which session, with a recovery choice.
- AAEG-20-OPERATOR_QUICK_ACTIONS_AND_DRILLDOWN (pattern): one-key stop / remove / attach per row; a per-session
  timeline is out of scope here (the transcript and run logs are the drill-down).
- BAAA-03B-ASYNC_STATUS_TRANSPARENCY (rule): background work must show stage and when it last reported; a silent
  row is a defect to show, not hide.
- OKF-S001-ABSOLUTE_STALE_AFTER_INSTANT and FOR YOU's freshness rule (NF-MVOFH3VEHZ2E): a provider listing older than
  its window or failed is 'unavailable', never silently healthy.
- PHDE391E17FBC34F7534C7-S1-INTERRUPT_AND_IDLE_SHOWN_AS_DONE (incident): interrupted, idle, waiting, done and
  failed are distinct states; none alone claims the task is complete.
- PH434CC6E8227FF24B5DF8-S1-READ_ONLY_STATUS_VIEW and PHD39BF924A29D703089F2-S1-VIEWS_NEVER_WRITE_REPO: the view
  reads; actions are explicit keys.
- PHDAAC59DA6EE5DF231B84-S1-NO_CD_INTO_OTHER_WORKTREE_HOLDS: the view must not cd into or run git -C against another
  session's worktree when gathering rows (read records, `git worktree list` from main, provider listings).
- PH4E5C87E72DFF89E1B6B6-S1-BG_JOB_REPARENTED_ESCAPES_TREE_WALK: stopping a daemon-hosted task is not a parent-tree
  kill; use the provider's stop verb, never signal the daemon.
- AGR-02A-HARNESS_SIX_SURFACES, BRAS-S022-HARNESS_OWNS_CONTROL_PLANE: the row ↔ worktree ↔ task join is Orbit's
  inspectable state; providers' lists are sources, not the authority. The study's "Finish one agent without ending
  peers" scenario (:290): a root stop never kills another root, the daemon, or another task's worktree.

Decisions left to the implementer, to record in the PR: the exact `codex agents` output format and whether it is
machine-readable (if not, the Codex daemon row shows state unknown with the `codex agents` action only); whether ⌘3
is retitled to the view's name (the deck's three roles are `ops:ops:ops|claude:claude:'claude agents'|codex:codex:wt`
at `ops/agents.zsh:299`; `docs/OPS-MENU.md:47-48`); whether to keep ⌘2 `claude agents` once this view attaches.

## Tests that prove it

- tests/ops-worktrees.test.mjs: rows as a pure function over fixture inputs for each route; state flags; action
  per mode; 'writes nothing' digest; 'unavailable' band on a failed listing; ANSI stripped before matching.
- tests/ops-tooling.test.mjs: zsh wiring pinned at source level (keys → verbs) and behind `{ skip: NO_ZSH }` with
  stubbed `claude` and `codex` recording their argv.
- tests/agent-deck.test.mjs: the ⌘3 role change if made.

## Related

Seedling: ~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md. Depends on
T-MVZTP5WF8AWN (`_bg_sessions --all` + cwd, rm on clean) and T-MVZTP6AGE4NH (provider labels). Related, not
blocking: T-MVZTP613F46M, T-MVZTP65OSH7B. Archived: T-MVUD3KAWIMP3 (study; packages R, Q, N), EN-MV3G8PS98Q9W
(WORKTREES go-to/resume), NF-MVOFH3VEHZ2E and EN-MVOFH45QHRNO (FOR YOU), T-MVPWSPLKQS3X (infrastructure layer),
EN-MVOFH5ALM0M1 and T-MUV6RM12EGSO (deck), BF-MVT21WI2VYV1 (background session process identity). Open:
EN-MVZ2GQPWX1P7 and T-MVYYJT2CVD48 (durable plan progress per agent tab; the same rows could carry it later),
BF-MVUYYW0JIX5K (Mirror activity for headless rows).

## Agent decisions

Agent decision (2026-12-02, yolo): Show Codex daemon roots with unknown state and open `codex agents`. Why: codex-cli 0.173.0 provides a terminal UI without a machine listing. Alternatives: parse terminal output (rejected: unstable presentation); resume every detected thread (rejected: opening the UI preserves the operator's choice of session).

Agent decision (2026-12-02, yolo): Title new ⌘3 tabs WORKTREES and retain native Claude Agent View at ⌘2. Why: the third tab serves every provider and the second retains Claude-specific controls. Alternatives: keep the Codex title (rejected: implies provider-specific contents); replace ⌘2 (rejected: removes direct access to the provider's session manager).
