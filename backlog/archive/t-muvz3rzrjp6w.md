---
id: T-MUVZ3RZRJP6W
title: Warn everywhere Orbit runs when the installed copy is behind origin
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      One shared check reports how far the installed copy ($ORBIT_HOME) is behind its origin's default branch, for
      example `node plugin/lib/installed.mjs behind` printing `<behind> <ahead-or-dirty> <checked-at>`. It fetches
      at most once per 15 minutes (a stamp under the user's cache directory), with a short timeout, and never fails
      its caller: offline, no remote or a fetch error reads as "unknown", not as behind. Tested against a fixture
      installed copy and a fixture origin: 0 behind, N behind, local commits or changes (which make `orbit update`
      refuse), fetch failure, and a fresh stamp that skips the fetch.
    check: { command: node --test tests/installed-behind.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      The Ops menu, in every adopted project (the menu runs from $ORBIT_HOME, so this covers all of them), shows an
      `⬆  UPDATE Orbit · N behind` row only while the installed copy is behind, placed after the numbered rows like
      NOT LANDED so the numbered rows keep their places. Its pane lists the commits it is behind (`git log --oneline
      HEAD..origin/<default>`, capped) and says that `orbit update` brings them in; Enter runs `orbit update`, the
      operator's own action. When `orbit update` would refuse (local changes or commits), the row and pane say so
      and point at AGENTS.md's recovery steps instead. The background build reads the shared check, so opening the
      menu never waits on a fetch.
    check: { command: node --test tests/ops-ui.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      A Claude session in any repository on the machine is told at start when the installed copy is behind: a
      SessionStart hook (the installed-copy guard, or a new hook beside it in plugin/hooks/hooks.json) adds one line
      of context naming the count and telling the agent to ask the operator to run `orbit update`, never to run it
      itself (AGENTS.md). It reads only the cached result and starts the refresh in the background, so session
      start is not slowed; it says nothing when current or unknown.
    check: { command: node --test tests/hooks.test.mjs tests/installed-copy.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      `orbit update --check` reports the count in its pull step (`would   pull   ~/orbit is N commit(s) behind
      origin/main`), and `ok pull up to date` when current, so the check form answers "do I need to update?".
    check: { command: node --test tests/adopt.test.mjs, expected_exit: 0 }
  - id: AC5
    covers: [docs-updated, suite-green]
    text: >-
      docs/OPS-MENU.md documents the UPDATE row and its states, and its PULL section says plainly that PULL moves the
      project's main checkout while UPDATE (`orbit update`) moves the Orbit tools. The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The installed copy only moves when the operator runs `orbit update`, and nothing says when it should be run. On
2026-10-06 the operator's `~/orbit` was 71 commits (22 PRs) behind origin while the Ops menu, the `orbit` command
and the Claude plugin all ran that old code. The symptom was a MERGE QUEUE row on Orbit's own Ops menu that
T-MUV6RLHEOLBT had already hidden on `main`. The operator kept pressing PULL and saw "up to date". That was true of
the project checkout (`~/orbit-dev`) the menu had pulled, but not of the tools running it. Orbit already flags a
stale *project* checkout: the PULL row flashes, the Ops tab shows a "⬇ N" badge (ops/ops_menu.zsh, `_ops_badge`),
and launch-checkout-guard.sh warns new sessions. The same signal for `$ORBIT_HOME` is missing.

Make it visible wherever Orbit runs: every project's Ops menu, every Claude session's start, and
`orbit update --check`. Use one cached check so that none of them adds a network round-trip to the path it sits on.
A dev copy is not the subject: the check is always about the installed copy, whichever repository the menu or
session is in.

Out of scope: running `orbit update` automatically; detecting a plugin that is stale while its checkout is current
(an `orbit update` refreshes both together); notifications outside the menu and session start.
