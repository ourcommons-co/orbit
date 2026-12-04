# Editing a multiline Seedling draft

Reproduction: obtained in a headless terminal on 2026-12-04, not yet compared with a Ghostty window. On 2026-11-04 the operator saw earlier text disappear on advancing to a new line in a recalled prompt, then saw the full text submit (RS-MW1GTTRI4WX2). In the zsh line editor behind MINT's description and the no-fzf Seedling topic, the prompt's row is erased when the first line reaches the edge: 59 of 70 typed characters left the screen and all 70 were returned. The loss comes at a wrapped screen line, not at a line break, and whether it is what the operator saw is unverified.

Selected: reuse MINT's synchronous local-editor handoff for long-form Seedling input, and repair the line editor's display, which stays the route when no editor opens. The **proposed** implementation gives New seedling an editor before any text goes through fzf, offers an already-installed nano-compatible editor when no preference is set, and requires a separate Send after editing. Keep the recent-note picker and short-topic shortcut.

Follow-up: EN-MX5EV8RBHH6L — Edit multiline Seedling intake in a local editor before sending.

Follow-up: BF-MX88WSZ3IS4W — Keep typed text visible in the Ops line editor when a line wraps.

## Which prompt owns the text?

| Entry at Orbit revision `7bf4b641` | What accepts input and where it goes |
| --- | --- |
| New Seedling | In `_wt_brainstorm`, a recent note resumes from its saved topic and note path. An unmatched query in the recent picker becomes a new topic. Choosing New seedling or starting without recent notes opens `ops_fzf --mode input` when fzf is available. Enter prints its query. Without fzf, `_ops_vared` returns the topic in `REPLY`. Blank topics cancel. The shell asks for Claude or Codex **after** capture, then passes the topic to the launcher. Resuming a note does not open its text in an editor. |
| MINT | The task name is a separate short field. For the description, `_wt_mint_desc` opens `VISUAL`, then `EDITOR` by precedence. It waits, takes text above the scissors marker, and deletes the temporary directory even on editor failure. With neither editor, `_ops_vared` uses ZLE, starting a fresh zsh on the controlling terminal when the menu pipeline has disabled ZLE. Enter accepts, Ctrl-V then Ctrl-J inserts a newline. Blank descriptions are optional. The nonblank description becomes one argument to the mint brief. |
| Recalled MINT description | Historically Morse’s “Mint it” decoded the proposal into title, description and type and passed the description as the second argument of `_wt_mint_desc`. Today `_wt_mint` initializes that value to empty. The helper still accepts starting text. The fixture calls it directly with two lines. The former menu action is retired. |

The entry points are in [agents.zsh](../../ops/agents.zsh), [the fzf input binding](../../ops/fzf_style.sh), [the launcher](../../ops/brainstorm.mjs) and [the Ops guide](../OPS-MENU.md). Read the former caller with `git show c4051fac:ops/agents.zsh` and its original proposal flow with `git show c4051fac:docs/MORSE.md`. [Morse retirement](../MORSE.md)

## What reached the caller

Captured on 2026-12-02 using the repository's Python PTY driver, macOS 26.6.2 arm64, zsh 5.9, fzf 0.75.0, Vim 9.1 and the system nano executable (Pico on this host). The investigating client was Codex CLI 0.172.0. A second run on 2026-12-04, at revision `7bf4b641`, returned the same bytes for every case. No provider or Ghostty window ran inside the fixture. Each case starts a fresh zsh with a temporary home, `TERM=xterm-256color` and an 80-column, 24-row terminal. The recorder waits for each prompt, sends the listed keys, then writes the helper’s returned value to a separate file without appending a newline. Status below is the field/helper status before the caller decides whether to proceed.

| Case | Input | Return |
| --- | --- | --- |
| Seedling, fzf | Bracketed paste of `north\nsouth`, Enter | 0, `northsouth`, 10 bytes. The LF was removed. |
| Seedling, fzf | Esc / empty Enter | 130 / 0, both zero bytes. Both cancel at the Seedling caller. |
| Seedling, zsh fallback | Type north, Ctrl-V then Ctrl-J, type south, Enter | 0, `north\nsouth`, 11 bytes |
| MINT, zsh fallback | Bracketed paste of three lines, middle line 1,120 bytes | 0, all 1,132 bytes including both internal LFs |
| MINT, zsh fallback | Paste `top\n\nbottom\n`, Enter | 0, `top\n\nbottom`, 11 bytes. The internal blank line survived. Command substitution in the child-shell branch strips terminal LFs. |
| MINT, zsh fallback | Empty Enter | 0, zero bytes. The caller skips the optional description. |
| Prefilled MINT helper | From end of second line, Ctrl-A, Ctrl-B, insert `!`. Resize to 36 columns × 12 rows, then Enter. | 0, `first line!\nsecond line`, 23 bytes |
| MINT, configured editor | Enter two lines in Vim, save and exit. Repeat with local Pico as editor. | Both returned 0 and `upper\nlower`, 11 bytes. Vim was selected via VISUAL with a failing EDITOR beneath it. |
| Prefilled MINT, editor cancel | Open two-line draft in Vim and quit with `:cq` | 1, zero returned bytes |

Here `\n` denotes one LF. The fzf result and the terminal-LF case are byte changes at identifiable boundaries. Neither is the visibility symptom: the next section shows text that left the screen while every byte was returned. For the earlier truncation, newline-key and disabled-ZLE fixes, the named MINT tests also exercise the downstream brief and failure to acquire a terminal. [MINT integration cases](../../tests/ops-backlog.test.mjs) · [Key sequences](../../tests/ops-ui.test.mjs) · [Seedling routing](../../tests/ops-brainstorm.test.mjs)

To repeat on a host with the capture tools above, run `node tests/fixtures/seedling-composer/record.mjs` from the repository root. It prints the helper status, length and hex for each case. The Pico case waits for the prompts from the recorded binary. The portable evidence test compares the saved bytes with the expected strings. [Recorder](../../tests/fixtures/seedling-composer/record.mjs) · [Captured returns](../../tests/fixtures/seedling-composer/returned.json)

## What the screen showed

Rendered on 2026-12-04 at revision `7bf4b641` with GNU screen 4.00.03 as the terminal: each scenario runs the real prompt in a detached 80-column, 24-row screen window, types its keys and saves the rows screen displays. Same host as above. The menu route pipes the helper's output into `node ops/activity.mjs record`, as `_ops_run` does for every Ops action. The direct route calls the helper with nothing reading its output. The typed text is `1 2 3 …` cut to length, so a surviving row says which part it is. Screen's emulation is not Ghostty's, and nobody watched a Ghostty 1.4.0 window.

| Scenario | Rows on screen below the hint, before Enter | Returned |
| --- | --- | --- |
| 70 characters, menu route | One row: ` 24 25 26 2`. The prompt and characters 1 to 59 are gone. | 70 bytes, all typed |
| 70 characters, direct route | The same single row. | 70 bytes |
| 70 characters, direct route, bold marked zero-width (**proposed**) | `description: 1 2 3 … 25 2`, then `6 2`. Everything is visible. | 70 bytes |
| north, new line, south, up, X; menu route | `north`, 21 blank columns, `X`; then `south`. The edit is drawn away from its line. | `northX\nsouth` |
| The same keys, menu route, bold marked (**proposed**) | `north`, 13 blank columns, `X`; then `south`. | `northX\nsouth` |
| Two-line starting draft, new line, third; menu route | `description: first line`, then `second line` with the hint's timestamp and text joined to it, the rest of the hint, a blank row, `third`. | all 28 bytes |
| Paste of three lines, the middle one 200 characters; menu route | `north`, the middle line across three rows, `south`. All visible. | 212 bytes |
| Two lines, window resized to 36 columns and 12 rows, X; menu route | The screen is cleared and redrawn as `description: north`, `southX`. | `north\nsouthX` |
| Three lines, the last 70 characters, terminal description not found | One row starting `<`, showing part of the last line. Neither `north` nor `south` is on screen. | 82 bytes |
| Seedling topic in fzf, 120 characters | The field shows the last 68 characters with no mark that 52 are hidden to the left. | 120 bytes |

Two faults in the line editor's display explain the first six rows.

**The prompt's bold codes count as columns.** The callers pass `_ops_vared` a prompt wrapped in `OPS_BOLD` and `OPS_RESET`, raw four-byte escape sequences, and zsh counts those eight bytes as printed columns. A byte trace of the same helper on a PTY, one key at a time in 80 columns, shows zsh writing a space, a carriage return and erase-to-end-of-line after the 59th character, where it believes the row is full. The cursor is at column 72 and has not wrapped, so the carriage return goes back to the start of the same row and the erase removes the prompt and the text. With the bold written as `%B` and `%b`, the sequence follows the 67th character, at the real margin. The trace is identical under the `xterm-256color` description and Ghostty's own `xterm-ghostty`. A carriage return and an erase mean the same in any terminal, so the loss is not specific to screen. It hides one screen row once, on the prompt's row: later lines wrap correctly, as the paste row shows.

**The hint arrives after the prompt.** `_wt_mint_desc` prints its two hint lines into the menu's pipe, then starts the line editor, which draws directly on the terminal. In each of the five menu-route renders that kept their first screen, the prompt was drawn first and the hint landed after it, on the prompt's row or on the end of a starting draft. The cursor then sits at column 0 several rows below where zsh believes it is, which is why an edit to an earlier line is drawn 13 columns from its text, or 21 with the first fault. The order depends on how fast the recorder starts and could differ on another host.

The last two rows are separate. Without a terminal description zsh uses a one-line editor that scrolls sideways and shows a line break as `\n`. On this host Ghostty's description is found only through the `TERMINFO` variable Ghostty sets, and no Orbit runtime code clears it, so this is a condition to rule out, not an observed Ops failure. The fzf topic field is one line by design and scrolls the same way.

What is not shown: that the operator's terminal drew the same rows, and that the operator's text reached the edge before disappearing. A line break alone did not hide anything in any scenario. To repeat the render on a host with screen, run `node tests/fixtures/seedling-composer/render.mjs` from the repository root, and `node tests/fixtures/seedling-composer/wrap.mjs` for the byte trace. [Render recorder](../../tests/fixtures/seedling-composer/render.mjs) · [Rendered rows](../../tests/fixtures/seedling-composer/rendered.json) · [Wrap trace](../../tests/fixtures/seedling-composer/wrap.mjs) · [Traced wraps](../../tests/fixtures/seedling-composer/wrap.json) · [Line editor and callers](../../ops/agents.zsh) · [Colour codes](../../ops/style.sh) · [Action pipeline](../../ops/ops_menu.zsh) · [Recorder echo](../../ops/activity.mjs)

## Composer choices

| Route | Reading, editing and recovering a long draft | Operator effort, compatibility and cost |
| --- | --- | --- |
| Reuse the configured editor | Opens the actual document on a private file, clear of both display faults above. Navigation, paste, wrapping and resize come from the editor. A saved file can be reopened. The current MINT cleanup needs changing for retry. | Familiar to someone who set an editor. A novice needs a discoverable route and guidance on returning. Works before either provider starts. Reuses existing launch and wait logic with no purchase. GUI editors need a blocking invocation. |
| Use a lightweight local editor | An installed nano-compatible binary uses the same file contract. A novice can navigate lines and use the on-screen shortcuts for writing and exiting. The Pico save round-trip above exercised the existing handoff. | Low acquisition and maintenance cost when already present. OS distributions can supply different programs under the same name. Read the editor’s help strip and check for a usable executable. Bundling or requiring a second editor would add packaging and support work. |
| Build an Orbit/Ghostty composer | Orbit would have to own the editable buffer, selection, wrapping, viewport after resize, persistence and Send. Ghostty’s screen export copies the *screen* to a file. Its actions open the file or copy/paste its path. They supply no documented edited-buffer return. | Could offer a uniform key legend, at the cost of building and testing those behaviors across hosts. A Ghostty-only integration would narrow terminal support. There is no purchase or live embedded round-trip supporting this option here. |

Orbit's Markdown opener detaches the viewer after spawn. Opening a preview supplies neither a completion status for the editing session nor submitted text. Codex documents Ctrl-G **inside its own running composer** for a save-and-return editor round-trip. That is a precedent for explicit Send, not a shortcut usable at Orbit’s earlier shell prompt. For all three options the first structured feedback can arrive from the chosen provider after Send. Vendor documentation was checked 2026-12-02. [Viewer implementation](../../ops/open_file.mjs) · [Codex prompt editor](https://learn.chatgpt.com/docs/cli-customization) · [GNU nano shortcuts](https://www.nano-editor.org/dist/latest/cheatsheet.html) · [Ghostty screen export](https://ghostty.org/docs/config/keybind/reference#write_screen_file)

Orbit’s UI guidance calls for independent functional and accessibility evidence. The design-map retrieval engine has since retired. The existing adaptive Seedling brief assigns intent coverage to the agent after freestyle input. This favors visible editor and Send instructions over a form or suggestions while typing. [UI design](../UI-DESIGN.md) · [Design map status](../DESIGN-MAP.md) · [Adaptive Seedling intake](../../lib/seedling-intake.mjs)

## Proposed handoff contract

- **Open.** The caller supplies the field kind and optional initial UTF-8 text, and retains the original. New seedling opens a private, editable plain-text draft. The recent picker advertises New seedling for long text before a paste. Keep resumed notes intact. MINT keeps its task-name and optional-description contracts. Teach save/close, Edit again, Send and Cancel in the host.
- **Edit and send.** Enter inserts a line in the editor. Save/close returns to Orbit for review. Edit again reopens the same file and Cancel launches nothing. Only Send returns accepted text to the caller. Keep indentation, Unicode, blank lines, trailing LFs and literal marker-like lines. Keep instructions outside the payload. For Seedling, derive a short single-line display label from the first nonblank line and deliver the whole body once to the initial brief. For MINT, pass a nonblank body as one description argument. A whitespace-only Seedling stops, while an empty MINT description may be skipped explicitly.
- **Recover.** Prefer the configured foreground editor, then offer the installed lightweight editor if no preference exists. A missing editor, immediate nonblocking return, failed save/read or nonzero exit must never imply Send. Explain how to retry, reopen the last saved content or choose the existing short-input path explicitly. Preserve the original prefill and any saved edits until confirmed send or discard. Unsaved changes inside a crashed editor may be unavailable. With no TTY, return without launching a session. Clean up private drafts on send or explicit discard.
- **Keep the fallback readable.** The line editor remains for a short answer and for a host with no editor. Its prompt must not hide text at the first wrap, and its hint must precede it (BF-MX88WSZ3IS4W).
- **Verify visibility.** In a narrow terminal type and paste a draft taller than the pane, scroll to the first line, edit it, resize, edit the last line, reopen and send. Check the visible first/last lines and cursor against an observed or rendered screen as well as the returned bytes. Report terminal, editor and provider coverage separately. A byte assertion alone cannot close a readability claim.
