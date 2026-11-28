---
id: EN-MUXHG8MVXT5C
title: Return to the Ops menu at once on success and show the last result in its header
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: [BF-MUXHG4A4GP49]
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: >-
      After an action whose outcome is completed, cancelled or not-performed, `_ops_run` prints the completion line
      and returns to the menu at once: no countdown, no "back to the menu in N · any key now", no wait, and
      `_OPS_TOAST_SECS` is gone from ops/ops_menu.zsh. A failure (non-zero exit or outcome failed) keeps today's
      behaviour: the red FAILED line, "press any key for the menu", then `_ops_drain`. In tests/ops-ui.test.mjs the
      pty case "a success returns to the menu by itself after about 3 s" becomes "a success returns to the menu at
      once" and asserts the menu is back within well under a second, the failure case still waits for a key, and
      the arrow-key drain case still leaves nothing behind.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: >-
      The menu header gains a second line with the last action's outcome, built by `ops_view.sh last <label> <rc>
      <seconds> <result> <outcome> <HH:MM>` (beside `toast`, same marks and colours, tested over the same fixture
      arguments as `toast` is) and ending with a dim `a: history` hint, for example `✓ PULL main · pulled 2
      commit(s) · 1s · 12:04   a: history`. `_ops_run` records the arguments in a shell variable and
      `_ops_cache_start` writes the line under the main-checkout line in `<cache>/header`; a fresh `ops` (a new
      call of the function, not the loop reopening the menu) starts with no result line. The header is otherwise
      unchanged: the yolo badge and the BATCH and MERGE QUEUE watchers never redraw it, as today.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: >-
      `_ops_terminal`'s second line points at the activity viewer instead of the log file: "Type ops to come back,
      a in the menu for every action's output." (the `less -R <log path>` hint goes; the TERMINAL pane still names
      the log path). The source assertion in tests/ops-ui.test.mjs "terminal row" follows.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md: the "Daily work" paragraph that says "Success returns after three seconds, cancellation
      after one; failures wait for a key" and the section "The completion toast and auto-return" say instead
      that success, cancellation and not-performed return at once with the result on the menu's header line,
      and failures wait for a key; the TERMINAL section names the `a` hint. Its "Behaviour the tests pin" list
      names the changed tests.
    check:
      command: "! grep -q 'three seconds' docs/OPS-MENU.md && grep -q 'a: history' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/ops_menu.zsh` and `shellcheck -S warning ops/ops_view.sh` included.
    check:
      command: npm test
      expected_exit: 0
---

Every Ops action ends in a completion toast and a 3-second countdown before the menu comes back (1 second
for a cancelled pick); the operator either waits or presses a key (docs/OPS-MENU.md, "The completion toast
and auto-return"). The operator's ask (2026-10-07): on success, route straight to where I am going; only
stop in the terminal when something failed. Entering a row is already immediate (Enter opens the view with
no toast); it is the way back that waits.

The result line still prints into the scrollback and the activity log, so removing the wait loses nothing
there, but with the menu redrawn over it at once the outcome would go unseen. So it moves into the menu
itself: one line under the main-checkout line in the header, with the same mark, result and seconds the
toast prints, the time it finished, and a dim `a: history` hint, which is also the link to the activity
viewer that already holds every action's output (the operator's "faded older commands" ask is what the
viewer gives, per action, without fading anything). The TERMINAL footer's `less -R` hint points at that
viewer too.

Constraint for the whole batch (BF-MUXHG4A4GP49, EN-MUXHGC0OJ7ZQ): no added latency, poll or token cost.
This task removes a wait and adds one `sh ops_view.sh last` call per menu open, inside `_ops_cache_start`,
which already runs `ops_view.sh` for the rows; nothing new runs in the background.

Depends on BF-MUXHG4A4GP49 because both edit `_ops_run`; EN-MUXHGC0OJ7ZQ (the output gutter and rule)
follows this one for the same reason.
