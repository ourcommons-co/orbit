---
id: BF-MV8ZQSFVSX1Y
title: MEMORY's actions answer only Option chords, and a waiting proposal turns consolidate into a silent review dump
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In the MEMORY browser (`_ops_memory`, ops/ops_menu.zsh), consolidate, review and swap each have a key that a terminal delivers without an Option-as-Alt setting, beside the existing alt-c, alt-r and alt-s. Per BF-MV8PYLJ9WKRV the browser filters on typed text, so the new keys are chords (ctrl- or a function key) that no other binding in that picker uses, never bare letters. The `--keys` footer names them. tests/ops-memory-view.test.mjs asserts the new bindings and footer; it fails on the code before the fix."
    check:
      command: node --test tests/ops-memory-view.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "With a proposal waiting (MEMORY.proposed.md present), the consolidate key no longer re-prints the whole summary and diff. It prints one line saying a proposal is waiting and naming the swap and review keys, and its result reads `proposal waiting: swap or review it`. The MEMORY row's preview (`__memory__` in ops/ops_menu.zsh) says what Enter does (opens the browser) and names the action keys, instead of 'Enter: consolidate (a Claude tab), review ..., or swap'. While a proposal waits, the preview's first line says so and names the swap key. tests/ops-tooling.test.mjs's waiting-proposal case (beside the existing `_ops_memory_consolidate` cases) asserts the one-line message and the absence of the diff; it fails on the code before the fix. docs/OPS-MENU.md's MEMORY section lists every action key, including the non-Option one, and says what consolidate does when a proposal waits."
    check:
      command: "node --test tests/ops-tooling.test.mjs tests/ops-memory-view.test.mjs && grep -q 'proposal waits' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Reported by the operator on 2026-10-15: "the shortcut is definitely broken". In Ghostty with
`macos-option-as-alt = left`, the operator pressed Option+C in the MEMORY browser to act on a waiting proposal.
The activity log shows the binding did fire, four times (13:55 and 13:57). Each press ran
`_ops_memory_consolidate` (ops/ops_menu.zsh:858-868), which finds MEMORY.proposed.md and calls
`_ops_memory_review --plain`, re-printing the summary and the diff in full. Nothing said that the action wanted was
swap (alt-s, :812). From the operator's side the key did nothing. The operator finished with `orbit memory swap`
from a shell.

Three defects:

- The browser binds its actions only to Option chords (:802-812). A terminal without Option-as-Alt, or the right
  Option key in Ghostty's `left` mode, types a character instead (`ç`), which fzf ignores. No other Ops view relies
  on Option chords alone (the only other `alt-` use is alt-enter in MINT's description prompt).
- Consolidate with a proposal waiting dumps the review instead of pointing at swap.
- The MEMORY row's preview (:192-193) says "Enter: consolidate (a Claude tab), review the waiting proposal (read
  only), or swap it in on a typed confirmation". Enter opens the topic browser, and the actions are its chords.

Root-cause hypothesis: the actions were added as chords to the topic browser (`_ops_memory`) after the row's
preview text was written for an earlier Enter-to-choose flow; the no-fzf fallback still offers
`consolidate) review) swap)` as typed words (tests/ops-tooling.test.mjs:1241), which matches the preview text.
Confirm by `git log -L` on the preview lines and the bindings.

Constraint: BF-MV8PYLJ9WKRV (9fa6db4) made pickers that filter on typed text bind chords, not bare letters. Keep
that rule.

Related: BF-MV8ZQSK1SVY2 (the swap refuses a memory folder that is not a git repository).

## Root cause (confirmed 2026-10-16)

`git log -L192,193:ops/ops_menu.zsh` shows the preview text unchanged since 607c1cd (2026-10-05, stage 2), when
`_ops_memory` was an Enter-to-choose picker listing consolidate, review and swap as rows. `git log -L802,812` shows
the topic browser replacing that picker in dbfc1c3 (2026-10-12) with bare c, r and s bindings, and 9fa6db4
(2026-10-15, BF-MV8PYLJ9WKRV) turning them into alt-c, alt-r and alt-s with no second chord. Neither commit touched
the preview, so it kept describing the 2026-10-05 flow. `_ops_memory_consolidate`'s waiting branch has called
`_ops_memory_review --plain` since 607c1cd, when the operator had just chosen "consolidate" from a list and a full
review on the same screen was a fair answer; under fzf's `execute` the browser redraws over that output the moment
the function returns, so the dump was never seen and the key looked dead.

Evidence: the regression tests fail on the parent commit 4b06e1a. `node --test tests/ops-memory-view.test.mjs`:
`ctrl-t:trigger(alt-c)` missing from `_ops_memory`. `node --test --test-name-pattern=MEMORY tests/ops-tooling.test.mjs`:
the pane opens on "Enter: consolidate (a Claude tab), review ...", and consolidate prints 54 lines (the summary and
the diff) with a proposal waiting. Both pass after the fix. A pseudo-terminal run of `_ops_memory` with the installed
fzf 0.74.4 delivered ctrl-t to the alt-c binding (fzf's `trigger`, since 0.65.0), ran consolidate with no proposal,
and with one waiting printed the one line, paused on "press any key for the browser" and returned to the browser.

Fix: each action keeps its alt chord and gains a ctrl chord bound with `trigger` (ctrl-t consolidate, ctrl-v review,
ctrl-s swap: keys fzf leaves unbound that no other binding in the picker uses; ctrl-c aborts fzf and ctrl-r is the
rescan). The waiting branch prints one line naming the swap and review keys, waits for a key when stdin is a terminal
so the line outlives the redraw, and records `proposal waiting: swap or review it`. The preview says Enter opens the
browser, names the keys, and puts a waiting proposal and the swap key on its first line. docs/OPS-MENU.md lists both
chords per action and says what consolidate does while a proposal waits.

## Agent decisions

Agent decision (2026-10-16, yolo): ctrl-t consolidate, ctrl-v review, ctrl-s swap. Why: fzf leaves them unbound, no other binding in the picker uses them, every terminal delivers them, and t (a Claude tab), v (view) and s (swap) read as mnemonics; ctrl-c aborts fzf and ctrl-r is the rescan. Alternatives: function keys f1-f3 (rejected: Mac keyboards send brightness and volume for them unless a system setting changes, and no Ops picker uses one); ctrl-o for consolidate (rejected: Orbit's ctrl-o means open a file or session in the seedlings and BACKLOG pickers, and a topic opener here would want it).
Agent decision (2026-10-16, yolo): the waiting branch pauses for a key when stdin is a terminal. Why: fzf redraws over an execute's output at once, so a one-line message alone would reproduce "the key did nothing"; `_wt_view_key dry` and `_ops_toast` already pause this way, and the tty guard keeps tests and piped runs from hanging. Alternatives: no pause, the result in the toast only (rejected: visible only after leaving the browser); the message in the browser header (rejected: the refresh that follows the action rewrites the header from memory_view.mjs).
Agent decision (2026-10-16, yolo): the ctrl chords trigger the alt bindings (`ctrl-t:trigger(alt-c)`) instead of repeating each execute chain. Why: one definition per action; trigger exists since fzf 0.65.0 and Ops already needs 0.73. Alternatives: duplicate the chains (rejected: two copies of each action to keep in step); ctrl chords only, alt dropped (rejected: the task keeps alt-c, alt-r and alt-s beside the new keys).

## Found work

- BF-MV9K6KI91DJR: MINT's description prompt names only alt-enter for a new line (`_wt_mint_desc`, ops/agents.zsh), the same Option-only pattern.
