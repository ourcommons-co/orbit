---
id: NF-MWU197UTO06S
title: "Decide per feature whether Orbit forks Ghostty: tab groups, Dock icon and badge, phone and watch answers"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
unblock: { kind: decision, effort: hard }
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      Review item: docs/research/ghostty-fork-decision.md has a "## Requirements" section restating the operator
      decisions in this task by date, and a "## Feature by route" section scoring every feature (tab groups, Ops fixed
      first, tab colours, Dock icon, Dock badge or live status, phone and watch notify-and-answer) against every route
      (stock Ghostty plus Orbit, an upstream contribution, a maintained fork, an Orbit app embedding libghostty,
      adopting cmux, and a component outside the terminal). Each cell says possible, partly or not possible, what is
      missing and its evidence: a path in this repository, the installed Ghostty's dictionary or config reference with
      its version, or a dated primary URL. Observed, documented and inferred claims are told apart, and a proposed
      interface is marked **proposed**. A feature met only partly names the part left unmet. The substance is reviewed
      in the pull request, not proven by the check.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; test -f $f && for s in Requirements 'Feature by route'; do grep -q \"^## $s\" $f || exit 1; done; for r in 'libghostty' 'cmux' 'upstream' 'fork' '14562'; do grep -qi \"$r\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "## Cost of owning a fork" section gives dated figures, each with the command or URL that produced
      it: upstream commits and commits touching macos/ over a stated window, release cadence, build toolchain, signing,
      notarisation and update channel, and the licence of Ghostty (MIT), libghostty and cmux (GPL-3.0-or-later, with
      its server parts under BSL 1.1) and what each means for a redistributable Orbit. It lists the Orbit code bound to
      Ghostty that a fork or another terminal app would have to keep working: ops/agent-deck.applescript,
      ops/agents.zsh, ops/tab_status.mjs, ops/aristotle_bar.mjs, ops/morse_console.mjs, chain/start.mjs, ops/ops_menu.zsh,
      ops/macos_runner_check.mjs, ghostty/config.ghostty and the Brewfile. No fork is built. A cost that only a trial
      build could settle is listed as unknown. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; grep -q '^## Cost of owning a fork' $f && for p in ops/agent-deck.applescript ops/agents.zsh ops/tab_status.mjs ops/aristotle_bar.mjs ops/morse_console.mjs chain/start.mjs ops/ops_menu.zsh ops/macos_runner_check.mjs ghostty/config.ghostty Brewfile; do test -f $p && grep -q \"$p\" $f || exit 1; done"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "## Tab groups and colour" section specifies, for the recommended route, three groups (drain
      loops, interactive Codex, interactive Claude), Ops always in slot 1, and a colour per group. It says where
      headless runs, Claude background dispatches, Mirror, seedlings and tabs of a second project go; what decides
      a tab's group (never its title); and what holds Ops first when a tab is dragged, opened or restored, against
      what Agent Deck recovery does today. Colours keep red for "your input is needed" (T-MVUDZLMXLPOP). It builds
      on docs/research/launch-destinations-and-navigation.md, T-MVZTP6F5SCN1 and T-MW2WDMVWCOUE rather than repeating
      them. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; grep -q '^## Tab groups and colour' $f && for t in T-MVUDZLMXLPOP T-MVZTP6F5SCN1 T-MW2WDMVWCOUE launch-destinations-and-navigation.md; do grep -q \"$t\" $f || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "## Phone and watch" section compares at least three delivery routes, including a hosted push
      service with reply actions, a companion iOS and watchOS app over APNs, and cmux's phone app. Each is judged on
      working away from the local network, setup for a new adopter, recurring cost, what question text leaves the
      machine and who can read it, and how a reply is authenticated. It states a proposed contract for an answer: it
      records through the same host calls as the answer picker (docs/MORSE.md, "Operator surfaces"), is refused when
      the question changed or is already answered, is idempotent, and can never approve a permission prompt or widen a
      grant. It covers a lost or stolen phone, an offline Mac and a host that is stopped, and says which process sends,
      since desktop notifications today come only from an open Ops menu. The substance is reviewed in the pull request,
      not proven by the check.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; grep -q '^## Phone and watch' $f && grep -q 'APNs' $f && grep -qi 'idempotent' $f && grep -q 'MORSE.md' $f && grep -qi 'stolen' $f"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: >-
      Review item: a "## Recommendation" section gives one verdict line per feature, "Verdict <feature>:", naming the
      route, and one overall "Verdict fork:" line saying yes, no or not yet, with the observable condition that would
      change it. It names what Orbit can do on stock Ghostty first. A choice that spends money, sends data off the
      machine, changes the terminal app or departs from a requirement above is listed for the operator under
      "## Operator decisions needed", not settled by the agent. docs/README.md indexes the page. The substance is
      reviewed in the pull request, not proven by the check.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; grep -q '^## Recommendation' $f && grep -q '^## Operator decisions needed' $f && grep -q 'Verdict fork:' $f && test \"$(grep -c 'Verdict [A-Za-z].*:' $f)\" -ge 7 && grep -q 'research/ghostty-fork-decision.md' docs/README.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: >-
      The same pull request mints the follow-up tasks the recommendation selects, each with its kind, points,
      dependencies and a body naming docs/research/ghostty-fork-decision.md. A task that waits on an operator decision
      is BLOCKED with a reason naming it. The page's "## Follow-up tasks" section lists each by id, or existing tasks
      that already cover the work; backlog lint passes. No product code, app, account or subscription is created.
    check:
      command: "f=docs/research/ghostty-fork-decision.md; grep -q '^## Follow-up tasks' $f && grep -rl 'docs/research/ghostty-fork-decision.md' backlog --exclude=nf-mwu197uto06s.md | grep -q . && node ops/backlog_cli.mjs lint"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: >-
      The final PR head passes the required ci-ok run, tests/scan.test.mjs (nothing project-specific) and
      tests/operator-docs.test.mjs included. Record the run id, head SHA and result in the PR body and leave this mark
      unset until that evidence exists. Unit agents do not run npm test locally.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.1593, session: 0fe8faed-1c5f-4e6a-90fc-a55e364a45be, usage: { input: 46, cache_creation: 356136, cache_read: 5383940, output: 61662 }, context_pct: 35.7 }
---

## Summary

The operator wants Orbit's terminal to do more: grouped tabs, an Orbit Dock icon with live status, and an iPhone and
Apple Watch integration. They asked whether forking Ghostty is feasible and worthwhile. This task answers that feature
by feature, with evidence, and mints the work that follows. It builds nothing: no fork, app, account or purchase.

The mint's working view is "do not fork now": a fork may help one of the three. Test that view, do not assume it.

## Operator decisions

Operator decision (2026-11-24): the deliverable is a decision plus follow-ups. Considered: a trial fork build as well,
and committing to the fork (neither chosen).

Operator decision (2026-11-24): tab grouping: "I want drain tabs to live in a group, Codex sessions not running headless
in another, claude not running headless in their own. Then OPS to always be permanent in number 1 spot, ideally with a
colour system too".

Operator decision (2026-11-24): "app icons" means Orbit's own Dock icon and a Dock badge or live status. An icon per tab
or agent was offered and not chosen.

Operator decision (2026-11-24): the phone and watch side starts with notify and answer: a push when an agent needs the
operator, and a Morse question answered by a tap or dictation. Considered: notify only, and a full terminal on iPhone.

## What is already known (2026-11-24; recheck before citing)

- Installed Ghostty is 1.4.0 (MIT). `ghostty +show-config --default --docs` lists `macos-icon`, `macos-custom-icon` and
  the `macos-icon-*` colours, so a Dock icon for Ghostty itself probably needs no fork. Orbit also has its own app,
  Agent Deck, compiled with `osacompile` and given Orbit's mark (lib/adopt.mjs `deckApp`, ops/icon.mjs, assets/). A
  badge could live there or in another Orbit app; whether an applet can hold one is unverified.
- Ghostty 1.4's AppleScript exposes window, tab and terminal IDs and a `new tab` with a window target
  (docs/research/launch-destinations-and-navigation.md). So separate windows per group are within reach on stock;
  groups inside one window are not a known stock feature.
- Ops takes slot 1 only when recovery runs: ops/agent-deck.applescript reorders with the `move_tab` action, and
  `window-new-tab-position = end` keeps new tabs after it (ghostty/config.ghostty). Nothing is known to hold it there
  after a drag.
- Drain workers are headless and have no tab; the drain loop has its own Ghostty tab, and whether it stays there is an
  open DRAIN-TRIAL question (docs/DRAIN.md, "In Ops"). "Drain tabs" therefore means the loops' tabs.
- Tabs are titled `<badge> <state> <label>` by ops/tab_status.mjs, and titles are presentation only.
- Upstream: https://github.com/ghostty-org/ghostty/pull/14562 ("macos: optional vertical tab sidebar") is open since
  2026-10-06, reworked in review to `macos-titlebar-style = vertical-tabs`; its groups and colours are unchecked.
  https://github.com/ghostty-org/ghostty/discussions/9179 asks for second-level tabs.
- GitHub's commit search counted 1351 upstream commits since 2026-08-24, a search estimate and not a git count.
- cmux (https://github.com/manaflow-ai/cmux) says it is not a fork: it embeds libghostty in its own macOS app, with
  vertical tabs and agent notifications. Its README describes an iPhone app in beta on TestFlight, and licences it
  GPL-3.0-or-later, with server parts under BSL 1.1.
- Phone and watch answers do not come from the terminal. Questions, the answer picker and the grant are Morse's
  (docs/MORSE.md, lib/morse/). Desktop notifications come from the Ops menu's ten-second collection over OSC 777
  (ops/for_you.mjs `notifyMorse`, `morse.notify.*`), and cover Morse questions only, so nothing is sent while Ops is
  closed, and a question outside Morse is not covered.
- Design map: SEAG-01-FORK_VERSUS_DEPEND and SEAG-21B-FORKS_BECOME_EXPENSIVE (forking trades scalability for control).

## Scope and related work

- Orbit stays general (AGENTS.md): no personal account, team id, device or push topic in this repository. What a machine
  needs goes in configuration.
- Use extracts and links for outside code; read licences before any reuse.
- Related, none a prerequisite: T-MVUD3KAWIMP3 (done: launch destinations), T-MVZTP6F5SCN1 (one WORKTREES view),
  T-MW2WDMVWCOUE (session identifier), T-MVUDZLMXLPOP (red means input), T-MWM592452M7Z (live-qualify the console split).
- If evidence needs a live Ghostty action or an operator judgement, ask or record it as unqualified; do not guess.

## Tests

Evidence checks are the criteria's greps, which prove sections and anchors only. tests/operator-docs.test.mjs and
tests/scan.test.mjs cover the docs index and privacy. Add a tests/ file only if the page records figures worth pinning.
