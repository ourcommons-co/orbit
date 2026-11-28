# Implementing T-MWRO4WZKCKM5

1. **Mint the task.** In Ops, MINT a new backlog task: "Morse console, conversation first, and the MORSE row", tag `ui`.
   Note the id it gives (e.g. EN-MX…). Rename this folder from T-MWRO4WZKCKM5 to that id, and replace T-MWRO4WZKCKM5
   in HANDOFF.md, SPEC.md and this file.
2. **Dispatch it** to an attended Claude Code session (Claude Design exports are consumed there; docs/UI-DESIGN.md).
3. **Place the pack** in the task's worktree at `design/handoffs/<id>/` (this zip's `design/handoffs/T-MWRO4WZKCKM5/`).
4. **Record the selection**:
   ```sh
   orbit ui-design handoff init --task <id> --title "Morse console, conversation first, and the MORSE row" \
     --input notes:design/handoffs/<id>/SPEC.md --input map:AAEG-16-THREE_UX_SURFACES
   orbit ui-design handoff select --task <id> --artifact "Morse Ops Panel.dc.html" --revision 2026-11-22 --export MorseConsole.html
   orbit ui-design handoff check --task <id>
   ```
   `init` writes its own HANDOFF.md: merge the inputs and evidence from the one in this pack into it.
5. **Apply the enter fix first**: `patches/morse-enter.patch` (hand-written against main at a438c73; apply by hand or
   with `git apply --3way`, then run tests/ops-morse*.test.mjs and fix what moves).
6. **Build in this order**, each with its tests from SPEC.md section 8:
   1. key model: letters never start a message; `t` types (ops/morse_console.mjs onKey)
   2. view bar and the grant view (`p`)
   3. NOW strip, heartbeat and budget (ops/morse_home.mjs consolePane; the same strip in the row's preview)
   4. stream rendering: bubbles, event bands, receipts, scroll and `↓ latest`
   5. rail: NEEDS YOU flash, SESSIONS attach, KEYS
   6. answer and guidance reviews as specified (reusing respond and newGuidance)
   7. `w`, `?`, `n`, since-you-were-away, suggested questions, session timeline, evidence links
   8. the transfer-wait notification
   9. Ghostty spacing keys (confirm names against the Ghostty reference)
7. **Compare** the terminal at 100 and 160 columns against MorseConsole.html 2a and 1b, and fill in the evidence block in HANDOFF.md
   (states, comparison, functional, accessibility: keyboard only, NO_COLOR, narrow width).
8. **Before finishing**, run `orbit ui-design handoff check --task <id>` again.

Open questions for the implementer, also marked **confirm** in SPEC.md: the journal fields behind NOW, the
since-you-were-away gap rule, the transfer-wait threshold, and Ghostty's exact key names.
