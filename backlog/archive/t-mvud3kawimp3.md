---
id: T-MVUD3KAWIMP3
title: Investigate destination routing and discoverability across all agent launch modes
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
unblock: { kind: decision, effort: hard }
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-could-we-effectively-group-ghostty-tabs-together.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/research/launch-destinations-and-navigation.md contains a Launch inventory covering every
      executable launch family in docs/PROVIDERS.md and any additional callers found by the audit:
      fresh dispatch, continue/resume, same-shell and tab paths, provider background sessions,
      headless dispatch, BATCH and PROGRAM seats, persistent deck roles, and scoped research/planning
      tools. Each row identifies entrypoint/callsite, provider, root/helper ownership, assigned workspace,
      execution mode, identity source, current destination, discovery route, supported operator actions
      and exit/recovery behavior. Claims cite path and revision or dated primary documentation;
      observed, source-derived and unqualified behavior are distinguished. Review item: the command
      establishes document structure and representative source anchors only; inventory completeness
      and truth are reviewed in the pull request, not proven by heading matches.
    check:
      command: "grep -q '^## Launch inventory' docs/research/launch-destinations-and-navigation.md && grep -q 'command claude --bg' ops/agents.zsh && grep -q 'new tab in front window' ops/agents.zsh && grep -q 'ORBIT_HEADLESS' ops/dispatch_headless.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: >-
      The report's Identity and lifecycle section separates task/workstream, execution session,
      worktree ownership, presentation destination and attention state. It explains why independent
      Claude dispatches can share Agents view without sharing worktrees, includes the legacy-worktree
      launch exception, and distinguishes a session's child agents from independent task dispatches.
      A capability matrix for each provider/mode covers focus, inspect logs, attach, detach/background,
      suspend, stop, resume and restart, marking unsupported or unqualified transitions rather than
      equating them. It identifies how headless requests for operator input return to a visible owner.
      Review item: checks establish section presence and current source anchors; lifecycle conclusions
      and capability evidence are reviewed in the pull request.
    check:
      command: "grep -q '^## Identity and lifecycle' docs/research/launch-destinations-and-navigation.md && grep -q 'launch=$dir; inside=1' ops/agents.zsh && grep -q 'worktree: resolve(dir)' ops/dispatch_headless.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: >-
      The Options and recommendation section compares at least explicit per-launch placement,
      capability-aware defaults with explicit override, and automatic backgrounding/escalation.
      For each, explain who chooses, when a session changes presentation, how waiting/completed/failed
      work remains findable, and effects on permissions, focus, isolation, process lifetime and recovery.
      Compare native project/deck routing plus existing FOR YOU/WORKTREES navigation with tmux/Zellij
      only where they meet a requirement the native/provider routes do not. Use dated primary sources
      and existing decisions; avoid an unbounded multiplexer survey. Mark all unshipped interfaces
      proposed. Include the known exact-session navigation gap for background Claude and assess the
      documented session-list/attach APIs without claiming installed-version qualification from docs.
      Review item: section presence is machine-checked; option quality and recommendation are reviewed
      in the pull request. Unresolved policy choices are handed to the operator, not silently selected.
    check:
      command: "grep -q '^## Options and recommendation' docs/research/launch-destinations-and-navigation.md && grep -q 'proposed' docs/research/launch-destinations-and-navigation.md && grep -q 'Agent View' ops/agents.zsh"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: >-
      The Scenarios and delivery boundaries section evaluates a common scenario set against the options:
      focus changes during dispatch; two projects and many same-project tasks; Claude background and
      headless work alongside native tabs; input needed with no viewer; resume after exit; stale/missing
      terminal or provider identity; closed deck; and finishing one agent without terminating its peers.
      Record evidence, expected outcome, gap and follow-up for each, distinguishing fixture evidence
      from live qualification. Propose separately reviewable work packages and a dependency graph,
      explicitly answering whether reliable tab routing can ship independently and what minimum
      identity contract it needs. List coverage of all launch families, adoption/opt-out effects and
      acceptance scenarios for follow-ups. Do not implement defaults, a registry, mux support or a UI.
      Review item: the command checks presence only; scenario coverage and decomposition are reviewed
      in the pull request.
    check:
      command: "grep -q '^## Scenarios and delivery boundaries' docs/research/launch-destinations-and-navigation.md && grep -q '^## Operator decisions needed' docs/research/launch-destinations-and-navigation.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: >-
      Reconcile docs/PROVIDERS.md's launch map with executable callers and correct the stale Mirror
      refusal in docs/OPS-MENU.md's Headless dispatch section, so it matches current provider support.
      Keep operator-facing command examples executable; pair documentation checks with the relevant
      source/provider fixtures and add a narrow assertion to an existing docs/help suite where needed.
      Record any other discovered inventory inconsistencies in the research report with sources.
    check:
      command: "grep -q '^## Headless dispatch' docs/OPS-MENU.md && ! grep -q 'mirror.*is refused by name' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, including tests/scan.test.mjs and tests/operator-docs.test.mjs. Record final-head ci-ok evidence in the PR body; leave suite-green unset until that evidence exists.
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c91-bacf-7d42-b740-c54bb6e9e1bb, usage: { input: 156022, cache_read: 4446720, output: 26809 } }
---

Orbit work appears in several places: native terminal tabs, Claude Agents view, headless run records,
and program/batch views. The operator loses work among those surfaces. Native tab launchers currently
target the front Ghostty window; fixing that helps, but does not address background or headless sessions.
Investigate a coherent launch/navigation model before building a grouped navigator or choosing when
to background work. Produce an evidence-backed option study and delivery decomposition, not a platform
rewrite. Five points reflects the cross-cutting source audit and option study, not implementation effort.

## Decisions carried from the seedling

Operator decision (2026-10-30): Start with reliable destination routing; frontmost-window placement is a major contributor to the pain. Investigate whether this is independent work or prerequisite work for later improvements.

Operator decision (2026-10-30): A grouped navigator built on existing FOR YOU/WORKTREES jump behavior is the right direction, but investigate how and when work is backgrounded, including Claude Agents view and headless launches, so the design covers all launches and does not bury work in unexpected places.

Operator decision (2026-10-30): Do design, investigation and ideation of the available options before implementation; the launch and navigation design must account for workspace isolation as well as where sessions appear.

Agent decision (2026-10-30, yolo): Capture one research task that inventories launch routes, separates task/session/worktree/presentation identity, compares backgrounding and navigation options, and proposes an implementation dependency graph. Do not select automatic backgrounding, adopt a multiplexer, change launch defaults or mint implementation work before that investigation. Why: the operator requested design across all launches, and native tab routing addresses only part of that scope. Alternatives: mint routing and navigator implementation tasks immediately (rejected: cross-mode behavior and transition policy are not settled); investigate only tmux and Zellij (rejected: excludes existing provider background sessions and headless launches).

## Start from what already exists

Source anchors at the seedling snapshot (6450d342); reverify against the task's current base:

- `ops/agents.zsh:1690-1728`: Claude task worktree creation/reuse, reservation and named `claude --bg`.
  New tasks start inside their linked worktree. The legacy outside-directory case starts from main and
  asks Claude to enter the assigned worktree. `:2111` reserves against live holders and pending launches.
- `ops/agents.zsh:1913`, `chain/start.mjs:78`, `ops/aristotle_bar.mjs:90`: front-window tab launch paths.
  Fresh Claude background dispatch does not use this path; resume can (`ops/agents.zsh:1483`).
- `ops/agent-deck.applescript:53,114,170`: project role recovery and validated terminal identities.
  `ghostty/config.ghostty:23`: deliberate no-window-restoration policy and ordered role tabs.
- `ops/agents.zsh:1435,1464`, `ops/for_you.mjs`, `docs/OPS-MENU.md:558`: existing navigation/attention;
  background work currently gets an Agent View pointer rather than exact-session attachment.
- `ops/dispatch_headless.mjs:36,64,165-185,261`: provider capabilities, headless environment, detached
  monitor, run identity/worktree and output records. `docs/PROVIDERS.md:27`: launch-family checklist.
- `ops/agents.zsh:202,926` and `ops/tab_status.mjs:342`: identity, terminal cleanup and title/focus
  coupling; `ops/aristotle_bar.mjs:75,105`: native parent/split control. A mux cannot simply replace argv.
- `docs/OPS-MENU.md:1052` contradicts current Mirror headless support. Correct it as part of this audit,
  using executable source and `docs/PROVIDERS.md:50`, not the stale claim, as the current behavior.

Primary references to recheck with retrieval date and applicable versions:

- https://ghostty.org/docs/features/applescript
- https://ghostty.org/docs/help/macos-tiling-wms
- https://github.com/ghostty-org/ghostty/discussions/9179 (request/community prior art, not supplier support)
- https://code.claude.com/docs/en/agent-view (background conversations, identity, list/attach, isolation)
- https://github.com/tmux/tmux/wiki/Getting-Started
- https://zellij.dev/documentation/session-manager-alias.html

The seedling inspected the installed Ghostty 1.4.0 bundle dictionary, but did not launch, move or attach
to live sessions. Vendor docs are not installed-version proof. Use source reading, existing fixture
tests and safe read-only capability checks. No provider calls, operator-session manipulation or changes
to installed tooling are required to complete this study; record unqualified capability as a follow-up.
If a proposed UI design is developed, use the applicable design research skill and its reference process.

## Boundaries, related work and tests

Do not change dispatch eligibility, grants, worktree ownership, provider choice, execution permissions,
launch defaults or lifecycle behavior. No persistent schema or extra registry is selected; first assess
existing identity records and classify missing fields. Keep grouping separate from ownership. Distinguish
root task sessions from helpers so helpers do not become duplicate operator obligations, while exposing
parentage where useful. A missing terminal must not make a live headless/background run disappear.

Related landed work: T-MUV6RM12EGSO (project deck identity), EN-MVOFH5ALM0M1 (deck recovery),
NF-MVOFH3VEHZ2E (attention rows), EN-MV3G8PS98Q9W / EN-MV3G8PNPWKN9 (navigation/resume),
EN-MVOFH50MV0LE / NF-MVFZLFHGDP7F (titles/cues), BF-MV3K4HKXAPYN (project environment inheritance),
BF-MVT21WI2VYV1 (background Claude identity), EN-MVOJ0ANQA7FO / EN-MVOJ0ATHSDVY (Mirror paths).
RS-MVTJFCX9YM0O is open for live Aristotle/Ghostty qualification; consume its evidence if available,
but this source-based study can proceed without it. BF-MVU5JZH9IK5G concerns config compatibility;
consider it if proposing configuration changes, not as a prerequisite to this study. No dependencies.

Use `tests/agent-deck.test.mjs`, `tests/agent-deck-recovery.test.mjs`, `tests/ops-ui.test.mjs`,
`tests/ops-tooling.test.mjs`, `tests/ops-tooling-agent-holds.test.mjs` and
`tests/dispatch-headless.test.mjs` as existing evidence/fixture entry points, not a mandate to run all
of them locally. Pair changed operator documentation with source/fixture assertions in the existing
docs/help suites. Heading checks are review gates only, never proof of a correct design. Run
`orbit test affected` after the last change and the listed tests; required final-head CI supplies
suite-green. Do not run the full suite locally as a unit agent. Propose follow-up task scopes and
dependencies in the report; return unresolved policy decisions to the operator before implementation.

## Investigation delivery

Agent decision (2026-10-30, yolo): Recommend reliable native routing as an independent first package, using existing identity records, and defer presentation-policy adoption to the operator. Why: routing can preserve current execution and ownership contracts while cross-mode navigation needs separate capability qualification. Alternatives: implement automatic backgrounding now (rejected: lifecycle and input transitions are unqualified); adopt a multiplexer for grouping (rejected: it adds hosting and cleanup semantics without joining provider or run records).

The report at `docs/research/launch-destinations-and-navigation.md` inventories the launch families,
compares three placement policies, and proposes R/Q/N/AW/P/M packages with dependencies and acceptance
scenarios. Those packages are proposals, not minted implementation tasks. Source base:
`7376b532005b292321191aa8bfc310febbae5dd7`; primary references retrieved 2026-10-30. No provider or
live-session qualification was performed; only the installed Ghostty 1.4.0 dictionary was read.

Local AC1–AC4 structure/source checks passed; substantive conclusions are review items, not proved
by the section checks. AC5 documentation/provider evidence and final-head CI are recorded in the PR.
AC6 remains locally unset; closure is conditional on final-head ci-ok and merge. Lesson: none.
