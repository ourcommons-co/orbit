# Orbit Ops style

[Documentation index](README.md)

Ops uses two hand-maintained style modules: `ops/style.sh` for shell callers and `ops/style.mjs` for JavaScript.
The parity test in `tests/ops-ui.test.mjs` keeps their palette, roles, glyphs and spinner aligned. No generator or
Node process is needed to draw a shell row. Change both modules together; callers own content, not escape codes.

## Palette

TokyoNight Night is the reference theme. Shell exports `OPS_HEX_*` palette values and `OPS_*` style strings;
JavaScript exports `palette`, `roles`, `sgr(code)` and `paint(roleOrCode, text)`. These are the shared colours:

| Role / palette name | Hex | Use |
| --- | --- | --- |
| accent | #7dcfff | The thing the operator acts on: the pointer, prompt or active action. |
| ok | #9ece6a | A completed action or healthy progress; the marked-row check. |
| `input` | #f7768e | Red: the operator's input is needed, and nothing else. Pair with ✋. |
| fail | #ff9e64 | Amber: a failed action, blocked flow or stop. Pair with ✗ and the reason. |
| warn | #e0af68 | Yellow: caution or an action not performed. Pair with ⚠. |
| info | #7aa2f7 | Context, headings and labels. |
| dim | #737aa2 | Secondary facts, elapsed time, key hints and a child process's plain output; explicit RGB, without faint. |
| bold | inherits foreground | Emphasis on a phase, title or result; combine with an outcome role. |
| reverse | inherits foreground and selection | An active lens or an urgent flashing action; keep its text readable. |
| foreground | #c0caf5 | Ordinary text; preserve the pane's transparent background. |
| selected | #292e42 | Selected fzf row background. |
| spinner | #bb9af7 | Work whose duration is unknown. |
| border | #3b4261 | Frame, separators and preview divider. |

`OPS_FZF_COLORS` in `ops/style.sh` is the shared fzf palette. `ops/fzf_style.sh` applies it. Except for semantic
dim and the input/fail/warn roles, existing output keeps its original SGR codes (including bright and combined variants) through shared
compatibility strings and numeric `paint` arguments; their displayed RGB values come from the terminal theme.
The hex palette is the reference for new surfaces, not a forced true-colour rewrite of every role.

## Red is for input only

**This landing is a verified subset.** Orbit's screen roles, Ghostty's ANSI palette and Codex's decision
blockquote are included. Claude's theme selection and decision-format injection remain deferred: the retained
Claude Code 2.1.308 capture renders the untagged decision fence in built-in lavender despite custom overrides.
A source audit of installed Claude Code 2.1.309 on 2026-11-08 confirms the same path: Markdown calls
the permission colour helper with a theme-name string, and that helper resolves strings through a switch
containing only built-in themes (custom names fall back to dark). This is source evidence, not a new live capture.
The wider task stays open. Automated theme-file checks do not establish live rendering behaviour.

The retained Codex 0.165.0 capture shows its blockquote in input red with truecolour enabled.
`FORCE_COLOR=1` limited that client to 16 colours and made the quote neutral; normal Ghostty capability
detection or `FORCE_COLOR=3` supplied truecolour. These are historical client-version observations, not a
fresh qualification of later versions. The isolated captures show
[Claude's unresolved fence](research/input-colour/claude-2.1.308.png) and
[Codex's red decision block](research/input-colour/codex-0.165.0.png), alongside output from an intentional
failing Node test. Reply text came from a deterministic loopback fixture; neither client used a real model
account for this check.

Red means **your input is needed here**. It never means failure, deletion, capacity pressure or ordinary code.
Orbit emits explicit RGB for input (`38;2;247;118;142`), fail (`38;2;255;158;100`) and warn
(`38;2;224;175;104`), so these roles also work outside Ghostty. JavaScript exposes `roles.input` and
`roles.boldInput`; shell exposes `OPS_INPUT` and `OPS_BOLD_INPUT`. Failure compatibility names such as
`OPS_BOLD_FAIL`, `OPS_DIM_FAIL` and `OPS_REVERSE_FAIL` now resolve to amber. Numeric `OPS_SGR_*31` names
are retired. The colour-rule guard scans tracked production scripts and renderer tests distinguish waiting from
failure, including under `NO_COLOR`.

The chain watcher, main PROGRAMS and DRAIN menu rows, held programs, HOME waiting rows and FOR YOU use input red for pending operator actions. Failures retain ✗.
Native Ghostty tab titles are plain text, not terminal cells: they cannot display SGR colours. Waiting uses
🔴 ✋ there, and failure uses the plain ✗; no escape codes are sent in an OSC/window title. This is the native-title
exception to RGB text, not an extra meaning for red. Agents and Orbit reserve red emoji for input too.

The machine layer makes the same distinction:

- Ghostty's ANSI palette slots 1 and 9 become amber `#ff9e64` and yellow `#e0af68`. This also recolours hard-coded
  ANSI errors, git deletions and syntax highlighting in the clients. A program emitting its own RGB red is outside
  palette control. Other terminal applications need equivalent slot settings.
- Codex's Orbit tmTheme reserves `markup.quote.markdown` for input red. Ordinary strings are green, deleted
  syntax is amber, and inline code/links are cyan. Untagged fences have no dedicated theme scope in 0.165.0;
  the renderer normalizes an empty language to `None` (also confirmed in the 0.166.0 source) and renders plain text. Making the default foreground red
  would also redden ordinary text, so Codex uses a blockquote.

In Codex, when input is required, write **one decision block** containing the background summary, the
options with `(Recommended)` beside the recommendation, and exactly what to reply. Use **one blockquote**,
prefixing every line, including blank lines, with `>`; use plain text inside so nested Markdown cannot override
its colour. Use that carrier for nothing else. Every other code block has a language tag (`text` for plain
output). Never use 🔴 ❌ 🛑 ⛔ 🚨 for anything but input. This formatting rule does not change when the agent
is allowed to ask. Claude receives no new formatting rule from this subset.

`install.sh` and the next `orbit update` install and select the Codex theme, refresh the Ghostty slots and update
Orbit's Codex instructions. The common writer is `lib/input-theme.mjs`; `--check` reports without writing.
Codex gets `themes/orbit-input.tmTheme` and `tui.theme = "orbit-input"`. Its paths honour `CODEX_HOME`;
Ghostty honours `XDG_CONFIG_HOME`. The theme writer leaves Claude's settings and theme directory alone.
Unrelated settings and TOML comments survive. Unsupported/malformed config is reported without overwriting it.
A first replacement keeps the prior file beside it as `.orbit-before-input-theme`.

**Opt out:** export `ORBIT_INPUT_THEME=off` before install/update (put it in your shell config to persist it).
This leaves the current palette and selected Codex theme alone, including an operator's custom Ghostty config.
To revert an already selected theme, use Codex's `/theme` and your Ghostty local config, or the saved file.
The decision-format rule and Orbit's semantic screen colours remain; opting out means the client carrier may
no longer render red. Ghostty's `local.ghostty`, read last, can override its slots deliberately.

Audited against Claude Code 2.1.308's dark base and theme loader and
[Codex 0.165.0's renderer](https://github.com/openai/codex/blob/rust-v0.165.0/codex-rs/tui/src/markdown_render.rs).
The formats are documented in [Claude's terminal configuration](https://code.claude.com/docs/en/terminal-config),
[plugin theme discovery](https://code.claude.com/docs/en/plugins/components#themes-and-output-styles), and
[Codex's configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference).

### Explicit secondary text colour

Semantic dim uses RGB `115,122,162` (`#737aa2`) in both `OPS_DIM` and `roles.dim`, without SGR 2 faint.
Use `paint('dim', text)` for JavaScript secondary facts, or wrap shell text in `OPS_DIM` and `OPS_RESET`.
This is the deliberate exception to the legacy-SGR policy: faint depends on the terminal theme and would
darken the specified colour again. Fzf info, footer and ghost use the same hex; border, separator, scrollbar
and preview/footer borders remain `#3b4261`.

`paint` accepts a named role or a literal numeric SGR code. `sgr('2')`, `paint('2', text)` and `OPS_SGR_2`
still mean literal faint, not the semantic dim role. `sgr('22')` and `OPS_SGR_22` still clear bold/faint only.
Outcome colours and combined compatibility styles keep their meanings; `OPS_DIM_FAIL` now uses faint amber RGB.
End semantic dim with `reset`/`OPS_RESET` (SGR 0), or `undim`/`OPS_UNDIM` (SGR `22;39`): the latter clears
bold/faint and restores the default foreground without resetting other attributes. A bare SGR 22 does not
close the new foreground. Following ordinary text and partial child prompts must not inherit it.

The call-site audit moved raw faint secondary facts in BACKLOG, WORKTREES, chain/program watches, Einstein,
TOKENS, LOAD hints and preview scroll indicators to the named role. Markdown URLs, fences and rules, shell
rows/progress, and child-output gutters already consume the shared dim role. Gutters leave self-styled child
lines unchanged and close plain-line dim at each newline. Literal SGR helpers stay available for compatibility;
there are no remaining secondary-fact `paint('2')`, `sgr('2')` or `OPS_SGR_2` consumers.

The specified colour has approximately **4.1:1** contrast on the reference background. Measured separately
with the sRGB relative-luminance formula, using opaque foreground and background:

| Background | Hex | Contrast of #737aa2 |
| --- | --- | --- |
| TokyoNight Night | #1a1b26 | 4.097:1 |
| Ops tint | #161f1c | 4.038:1 |
| Claude tint | #221b17 | 4.069:1 |
| Codex tint | #1d1a2e | 4.062:1 |
| Selected row | #292e42 | 3.220:1 |

These measurements preserve the [reviewed handoff](../design/ops-menu-v2/README.md)'s colour. They do not
account for terminal translucency or unfocused-pane opacity and do not establish 4.5:1 contrast compliance.

A nonempty `NO_COLOR` disables every colour and emphasis role, including bold, dim and reverse, in both modules.
Glyphs and text remain. Fzf uses its monochrome `bw` palette. An empty value leaves styling available, following
[NO_COLOR](https://no-color.org/); disabling emphasis as well is Orbit's stronger plain-output contract. Terminal
line clearing for a spinner is a redraw control, not a colour role.

Both modules enable styling only when stdout is a TTY. Pipes and redirected files get plain text unless
the caller sets `FORCE_COLOR=1` (including producers feeding a terminal consumer through a pipe).
The shell module decides once, when it is sourced, so a shell producer sets FORCE_COLOR before it sources the style.
Ops pickers set that default within their own scope so cached panes, initial rows and fzf previews stay styled,
and `ops_fzf` sets it for every picker's reloads, previews and footers;
an explicitly supplied FORCE_COLOR is preserved, and the picker does not change the surrounding shell's preference.
`FORCE_COLOR=0` disables styling even on a TTY and any other value, empty included, enables it; a nonempty
`NO_COLOR` takes precedence over either setting.

Source `ops/style.sh` directly from any shell. Bash and zsh callers may source `ops/progress.sh` or
`ops/fzf_style.sh` by path; those helpers locate the style beside themselves. A plain sh script sourcing
`ops/progress.sh` supplies `OPS_DIR` (or `ORBIT_OPS`) with the Ops directory. The fzf helper requires bash or zsh.

## Glyphs

Shell exports `OPS_GLYPH_*`; JavaScript exports `glyphs`. These marks convey a state even with colour disabled:

| Name | Glyph | Meaning |
| --- | --- | --- |
| phase | ▸ | A numbered phase begins. |
| ok | ✓ | Completed successfully; a selected row in fzf. |
| fail | ✗ | Failed; show the exit code or blocking reason. |
| idle | ○ | Not performed or waiting without claiming success. |
| warn | ⚠ | Attention required; explain what needs action. |
| pointer | ▶ | The row currently under the operator's cursor. |

Cancellation keeps the existing ↩ mark. Provider badges, tree connectors and pane-specific icons remain content
owned by their views; they are not new outcome roles.

## Progress

`ops/progress.sh` owns shell progress. `ops_phase n N label` prints a bold `▸ n of N · label` heading.
`ops_count i total` prefixes an item with `[i/total pct%]`: the numerator is padded to the denominator's width,
and the percentage is a three-column integer, truncated by integer division. A zero total reads 0%.

`ops_spin label command…` uses the shared ten-frame cycle `⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏`, exported as
`OPS_SPINNER` and JavaScript `spinner`. `ops_frame index` wraps around that cycle. Frames redraw every 0.15 seconds
on the terminal, with elapsed whole seconds; they never fill the activity log. The completion line uses ✓ or ✗,
the label, elapsed seconds and, on failure, the exit code. Preserve the command's output and exit status.
`ops/ops_view.sh` uses the same cycle for an uncached pane's loader.

`ops/chain_watch.mjs` owns the shared unit-progress bar used by `ops/program_watch.mjs`: filled █ cells are green,
remaining ░ cells are dim. Clamp percentages to 0–100 and round the filled cell count to the requested width.
An unknown percentage fills no cells. Tile counters show `done/planned pct%`; unknown totals show `done/? units`.
Keep bars and labels within the pane's visible width; ANSI sequences consume no columns.

## Links

Orbit wraps its own ids in **OSC 8** hyperlinks (`ops/style.mjs`: `taskLink`, `prLink`, `pathLink`, built on `link`).
Ghostty opens one on Cmd+click and previews it on hover; its regex `link` setting cannot be set yet, so OSC 8 is the
way to make an id clickable.

- **What they point to.** A task id (`T-MWM592452M7Z`) goes to its file under `backlog/`: on the project's GitHub
  remote at the default branch (`https://github.com/<owner>/<repo>/blob/HEAD/backlog/<id>.md`), else a `file://` link
  into the main checkout. A pull request number (`#1336`) goes to its GitHub page. A repository path (a worktree, a
  file under the main checkout) becomes a `file://` link.
- **Only Orbit's own data.** Only https and file URLs are made, and only from an id matched by Orbit's own pattern or a
  path Orbit recorded. A URL in a task title, a worker's question or an agent's reply is never a link, and nothing a
  worker printed becomes a link target.
- **Terminal and fzf previews.** With colour enabled, `linksOn` draws links on a terminal. When Ops opens in
  Ghostty it sets `ORBIT_LINKS=1` for the HOME, FOR YOU and BACKLOG pane builders, whose output reaches fzf
  through pipes and cache files. Ops requires fzf 0.73 or later, which passes these links through. Ordinary
  pipes and files, `NO_COLOR`, `FORCE_COLOR=0` and `--json` output use plain link labels.
- **Width is unchanged.** A link adds no visible text: `textCols`, `ansiPattern` and `ansiTokens` count it as zero cells,
  and `fitRow` closes a link it cuts through, so every width rule and width test holds.

The views that carry them are named in [OPS-MENU.md](OPS-MENU.md) ("Links in the views").

## Copy

`y` copies a row's main value to the clipboard through **OSC 52** (`ops/style.mjs`: `clipboardText`,
`clipboardSequence`; `ops/copy.mjs` writes it), so nothing needs a mouse selection. Ghostty allows a program to
write the clipboard by default (`clipboard-write`).

- **Only to a terminal.** The sequence goes to `/dev/tty` (the Morse console: its own output), and only when that is a
  terminal; a pipe or a file gets nothing.
- **Bounded and clean.** At most 64 KB (`CLIPBOARD_MAX`, cut on a character boundary) with control characters removed;
  newlines and tabs stay.
- **Never a credential.** A value the activity log would redact (`redactActivity`: an api key, a token, a password, a
  URL with credentials) is refused.
- **The copy toast.** Every copy ends in one line: `✓ copied T-MW1Q` (the value's name), `✗ not copied: it looks like
  a credential`, `✗ not copied: no terminal to copy through`, or `○ nothing to copy on this row`. In a picker it leads
  the footer, ahead of the hints; in the Morse console it sits above the hints.

What each view copies is in [OPS-MENU.md](OPS-MENU.md) ("Keys and glossary").

## Layout

Terminal cell widths share `cpCols` in `ops/markdown_view.mjs`: the Unicode 17 East Asian Width W/F
ranges count two, combining marks U+0300–U+036F and U+200B–U+200F count zero, and other code points
count one. ANSI escapes take no columns in `textCols`. Text glyphs such as ●, ⏸, ▶ and → stay one cell.
U+FE0F itself takes zero columns and adds nothing after an already-wide base (✋️ stays two).
After a narrow base terminals differ: `textCols` retains the base's width, while FOR YOU's grapheme
measurement counts an emoji presentation cluster as two. FOR YOU keeps its grapheme step so ZWJ emoji
and flags stay whole; all code-point width decisions use the shared table. Cut, wrap and fold use that
same rule, so clipping and padding agree with measurement.

All Ops pickers call `ops_fzf` in `ops/fzf_style.sh`. It owns the reverse layout, full pane height, rounded border,
colours, pointer, marker and preview placement. Pass a title for the top border, a prompt word and a context
header above the rows. Headers report scope and state; they do not duplicate the footer's key help.

The footer starts with the mode's shared controls: `↑↓ move`, filtering for pick mode, and marking controls for
multi mode. Each caller supplies only its own comma-separated key/action pairs through `--keys`. View and menu
modes have no input line. Input mode has no list. A pick or multi picker binds chords only (`ctrl-`, `alt-`):
a bare letter fires on every such letter typed into its filter. View and menu lists may bind letters. An action
that needs a chord gets a `ctrl-` one, which every terminal delivers; an `alt-` chord alone needs Option sent as alt
(MEMORY pairs ctrl-t with alt-c). fzf redraws over an `execute` action's output as soon as it returns: an action
that only prints waits for a key (`read -s -k 1`, behind `[[ -t 0 ]]`) or opens a view. Side previews default to half the width; wide is 62%, narrow
40%, and tip is a seven-line bar below. A side preview narrower than 40 columns moves below the list.

Markdown in a text view goes through `ops/markdown_view.mjs` (docs/OPS-MENU.md, "Markdown in the views"), which
maps it onto these roles: a heading is bold in the accent role, its `#` marks kept; `**bold**` is bold; `*em*` is
info; a `` `code` `` span is accent, its backticks kept; a link's URL and fenced code are dim; a horizontal rule is
a dim line. Each word is styled on its own, so a line break never leaves a role open. A view never writes its own
escape codes for Markdown; under `NO_COLOR` the module's output is the same text, plain.

`ops/ops_view.sh` fits the Ops menu's rows and key hints to the list width, dropping secondary parts from the
right. Keep result summaries in the header and full child output in the activity view. `ops/activity.mjs` dims
plain child-output lines behind timestamp gutters; a child's styled output keeps its own presentation.

## Wordmark

`assets/wordmark.txt` is the canonical terminal wordmark: Orbit in block glyphs, three lines and at most 19
columns. Keep any replacement within three lines and 32 columns, using single-cell box or block glyphs.
`wordmark()` in `ops/style.mjs` and `ops_wordmark [columns]` in `ops/style.sh` wrap that text in the accent
role, with no trailing newline. Nonempty `NO_COLOR` returns plain text. Plain sh callers supply `OPS_DIR`
when sourcing the style outside the Ops directory; bash and zsh locate the asset relative to the style file.

The wordmark appears on exactly three terminal surfaces:

- Install output, before the `Orbit install … from …` line.
- Top-level `orbit help`; help for a command stays unbranded.
- The Ops menu header, above the checkout and last-action result, through `ops_fzf --header`. Omit the entire
  wordmark when `OPS_LIST_COLUMNS` is less than its widest line; equality fits. ANSI escapes use no columns.

The README shows the same text once at the top. Nothing else gets the logo: no rows, previews, action output,
key hints or other view headers.

`assets/mark.svg` is the replaceable geometric mark: a ring and a dot, no text, in the accent hex colour.
`node ops/icon.mjs` builds `assets/mark.icns` from it on macOS using `sips` and `iconutil`; other platforms or
missing tools skip with a reason. Conversion failures leave the prior icon intact. Commit the rebuilt ICNS
with SVG changes. `compileDeck` (lib/adopt.mjs) copies `mark.icns` into Agent Deck.app as its icon
(`Contents/Resources/applet.icns`, with osacompile's asset catalog removed so macOS shows it), and the icon's
bytes are part of the deck's content hash, so a rebuilt mark recompiles the deck on the next `orbit update`.
The icon adds no terminal placement.
