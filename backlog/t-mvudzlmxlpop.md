---
id: T-MVUDZLMXLPOP
title: "Red means only 'your input is needed': an input colour role, amber failures, a red-free terminal palette, Orbit's Claude and Codex themes and the decision-block rule for agents"
status: TODO
owner: operator
stream: needs_operator
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-uniform-approach-to-coloured-text-or-highlights.md", session: "6f503306-da28-4cf1-8ac4-572a87bb52e5" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/style.mjs and ops/style.sh gain an `input` role (JS `roles.input`, shell `OPS_INPUT`, plus a bold variant) drawn as truecolour RGB `#f7768e` (SGR `38;2;247;118;142`), never SGR 31/91; `fail` becomes amber `#ff9e64` and `warn` yellow `#e0af68`, both as truecolour; palette hex names follow. tests/ops-ui.test.mjs pins JS/shell parity for the three roles. A named guard in tests/colour-rule.test.mjs, 'only the input role is red', scans every tracked .mjs/.sh/.zsh outside tests/ and fails on a literal SGR red (31, 91, 1;31, 2;31, 1;7;31 and the OPS_SGR_*31 / OPS_*FAIL compatibility names that resolve to them) or on `#f7768e` outside ops/style.*; it is red on the parent commit."
    check:
      command: node --test tests/ops-ui.test.mjs tests/colour-rule.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Every 'needs you' state renders in the input role and nothing else does: ops/chain_watch.mjs's needs-you status and header count (today `1;31`, :192, :408), ops/program_watch.mjs's held state (today `warn`, :106), FOR YOU's 'needs you' count (ops/for_you.mjs:310), and the tab state for waiting (ops/tab_status.mjs). Failures render amber with ✗; the failed tab glyph (❌, ops/tab_status.mjs:55) becomes a non-red mark. tests/colour-rule.test.mjs drives each renderer through its export over fixtures with FORCE_COLOR=1 and asserts the input SGR appears on the needs-you row and on no failed row; a failure-mode case asserts NO_COLOR output carries no escapes and still shows ✋ / ✗."
    check:
      command: node --test tests/colour-rule.test.mjs
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Red leaves the terminal and the CLIs' own chrome: ghostty/config.ghostty sets `palette = 1=` amber and `palette = 9=` a non-red colour. The plugin ships a Claude Code theme (plugin `themes/<slug>.json`, the documented custom-theme format, base `dark`) that overrides every token red or red-adjacent in 2.1.x's dark base (re-derive the list; research found error, diffRemoved, diffRemovedDimmed, diffRemovedWord, fastMode, fastModeShimmer, red_FOR_SUBAGENTS_ONLY, rainbow_red) to non-red, and sets `permission` (and `permissionShimmer`) to `#f7768e`, the only red value in the file. codex/ ships a .tmTheme for `tui.theme` whose only red scope is the decision carrier (see the Codex decision below). install.sh and `orbit update` (lib/adopt.mjs) select both themes for the operator unless they opt out, leave an operator-chosen theme alone when opted out, and are idempotent; `--check` reports without writing. Tests assert the theme files' red-only-at-the-carrier property and the install/update steps over a temporary HOME."
    check:
      command: "test -f plugin/themes/orbit-input.json && grep -q 'the Claude theme is red only at the permission token, and install and update select it' tests/colour-rule.test.mjs && node --test tests/colour-rule.test.mjs tests/install.test.mjs tests/adopt.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: behaviour-test
    text: "The decision-block rule reaches both providers: the text Orbit injects into Claude sessions (plugin/hooks/operations-list.mjs via plugin/lib/operations.mjs, or the yolo rules in plugin/lib/autonomy.mjs) and Orbit's block in ~/.codex/AGENTS.md (lib/codex-agents.mjs) both say: when you need the operator's input, put the background summary, the options with your recommendation marked, and what to reply in ONE decision block written in the red carrier for that CLI; use that carrier for nothing else; in Claude, write no inline backticks anywhere else (paths and commands plain); give every other code block a language tag (```text for plain output); never use red emoji (🔴 ❌ 🛑 ⛔ 🚨) for anything but input. A test asserts both the hook's output and the written AGENTS.md block contain the rule."
    check:
      command: "grep -q 'the Claude session hook and the Codex block both carry the decision-block rule' tests/colour-rule.test.mjs && node --test tests/colour-rule.test.mjs tests/adopt.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: docs-updated
    text: "docs/STYLE.md's role table lists `input` (red, input needed only), `fail` (amber) and `warn` (yellow), and a section 'Red is for input only' explains the rule across Orbit's screens, the Ghostty palette, the Claude and Codex themes and the agent decision block, with the opt-out. CHANGELOG.md under [Unreleased] says what the next `orbit update` changes (palette, themes, failure colour, agent rule) and how to opt out."
    check:
      command: "grep -q 'Red is for input only' docs/STYLE.md && ! grep -q 'verified subset' docs/STYLE.md && ! grep -q 'remain deferred' changelog.d/t-mvudzlmxlpop.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes (the final PR head's required ci-ok run, named in the PR body).
    check:
      command: npm test
      expected_exit: 0
route: { class: product, detail: "premise: Claude Code 2.1.309 ignores custom theme overrides in Markdown; operator approved landing the verified Orbit/Codex subset on 2026-11-08 while keeping the task open for a Claude fix." }
spec:
  inputs:
    - { kind: doc, ref: docs/STYLE.md }
    - { kind: path, ref: plugin/lib/decision-block.mjs }
    - { kind: path, ref: tests/colour-rule.test.mjs }
  outputs:
    - { kind: path, ref: tests/colour-rule.test.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: plugin/themes/orbit-input.json, ac: [AC3] }
    - { kind: doc, ref: docs/STYLE.md, ac: [AC5] }
  effects:
    writes: [plugin/themes/orbit-input.json, lib/input-theme.mjs, plugin/lib/decision-block.mjs, plugin/hooks/operations-list.mjs, lib/adopt.mjs, install.sh, tests/colour-rule.test.mjs, tests/adopt.test.mjs, tests/install.test.mjs, docs/STYLE.md, changelog.d/t-mvudzlmxlpop.md]
    changes: [plugin-hook, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1582)

Partly landed. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added, the three open criteria were made to
fail until their work is done, and the points now cover what is left.

**Landed** in #1196: Orbit's colour roles, the terminal palette, the Codex theme and the Codex rule. AC1 and AC2
are marked done and stay so.

**Not on `main`: the Claude half.** There is no plugin/themes/ folder, the decision-block rule returns nothing for
any harness but Codex, and the Claude hook does not inject it. The work is kept on the tag
`archive/2026-11-15/recovery/input-colour-dispatch-20261108`.

**The open product question, which is the operator's.** Claude Code's Markdown looks a theme's name up among its
built-in themes only (docs/STYLE.md says how this was found), so the agreed carrier, a red fence through a custom
theme's permission token, cannot render. The choices are to keep waiting for a fix in Claude Code, to pick another
carrier from the options of 2026-10-30, or to close the Claude half. What an agent can do meanwhile: re-check the
installed Claude Code and, if the carrier now works, port the Claude half from the tag.

Three checks used to pass with nothing done. AC3 and AC4 ran whole test files that pass today although nothing for
Claude exists; one existing test even pins the opposite of AC4 ("while the Claude hook stays unchanged") and
changes with the work. AC5 grepped CHANGELOG.md for the word "input". Each now requires the artefact or a named
test, and AC5 requires docs/STYLE.md and the existing fragment (changelog.d/t-mvudzlmxlpop.md) to stop saying the
Claude half is deferred. All three fail today. AC1's check runs a file that takes over three minutes; give it
room. plugin/hooks/ is on the Router's high severity list, and install.sh and lib/adopt.mjs on the medium one:
`consequence: high`. plugin/themes/orbit-input.json and lib/input-theme.mjs are created by this task.

**Why.** The operator runs several Claude Code and Codex sessions and skims between them. When an agent needs a
decision it writes a background summary, the options and its recommendation, and when more than one issue is in
discussion that block is easy to scroll past. Red should mean exactly one thing on every surface, "your input is
needed here", so skimming for red finds every pending decision. Today red means failure in Orbit
(docs/STYLE.md:19), "needs you" is red in one watcher (ops/chain_watch.mjs:192) and amber in another
(ops/program_watch.mjs:106), and both CLIs use red for errors and diff deletions.

**Operator decisions, copied from the idea note:**

- Operator decision (2026-10-30): the target is the agent's decision block inside Claude and Codex sessions
  (background summary, options, marked recommendation), because that is what gets scrolled past when more than one
  issue is in discussion. Orbit's own screens are secondary.
- Operator decision (2026-10-30): real red text, not a red emoji marker. Options offered: a 🔴 emoji frame around the
  block (recommended by the agent, works today with no setup), a 🔴 on the heading only, the CLI's ask widget
  (AskUserQuestion / request_user_input), or real red text. The operator chose real red text, so its feasibility in
  each CLI was researched next (findings under What already exists).
- Operator decision (2026-10-30): the rule covers Orbit's own screens too, one rule everywhere. Orbit's `fail` role
  moves off red, and a new red `input` role is used only for "needs you" (chain watcher, program watcher, FOR YOU,
  tab state). Options were: everywhere (recommended: one meaning per colour, fixes the red-vs-amber "needs you"
  split), only inside agent sessions, or Orbit screens first.
- Operator decision (2026-10-30): on Orbit's screens failures turn amber with the ✗ glyph, and `warn` moves to
  TokyoNight yellow `#e0af68` (with ⚠). Options were magenta + ✗ (agent's recommendation; spinner would move off
  magenta), amber + ✗ with warn to yellow (chosen), or plain text + bold ✗.
- Operator decision (2026-10-30): in Claude Code, an Orbit-shipped custom theme sets the `permission` token to red
  and every built-in red token to non-red; the decision block is written in a plain (untagged) ``` fence, which
  renders red; agents stop using inline backticks anywhere else in Claude replies (paths and commands written plain),
  because inline code shares that token. Permission/dialog borders turning red is accepted (they are input too).
  Options were: red fence and no backticks (agent's recommendation, chosen), red fence keeping backticks (red leaks
  onto every path), 🔴 emoji in Claude with red text in Codex, or wait for Anthropic to add a dedicated token.
- Agent decision (2026-10-30, yolo): retire terminal palette slot 1 (and bright red, slot 9) from red in Orbit's Ghostty config, so every hard-coded ANSI red (Claude, Codex, git, test output, Orbit's old SGR 31) shows amber; red then appears only as explicit RGB `#f7768e` where Orbit reserves it for input. Why: it is the one lever that reaches the reds neither CLI lets a theme change. Alternatives: leave the palette alone (rejected: highlighted string literals, diff deletions and hard-coded errors stay red in both CLIs); switch Claude to its ANSI-only theme and remap slots (rejected: Claude's prompts use fixed RGB and the slots are shared by unrelated output).
- Agent decision (2026-10-30, yolo): every other code block an agent writes carries a language tag (` ```text ` for plain output), so an untagged fence always means "decision needed". Red emoji (🔴 ❌ 🛑 ⛔ 🚨) are not used by agents or Orbit for anything but input; the tab glyph for "failed" (❌, ops/tab_status.mjs:55) moves to a non-red mark. Alternatives: let untagged fences stay ordinary (rejected: then red fences would not always mean input); reserve only the fence and allow red emoji (rejected: ❌ and 🔴 are red on screen and would dilute the rule).
- Agent decision (2026-10-30, yolo): Codex uses the same carrier as Claude (the untagged fence) if a tmTheme can make untagged fences red without reddening tagged code; otherwise its decision block is a blockquote, with `markup.quote.markdown` the only red scope in Orbit's Codex theme. The implementing task settles which by checking the Codex source and records it. Alternatives: a heading level (h6) as Codex's carrier (rejected: italic, short, and agents use headings for structure); an emoji in Codex (rejected: the operator chose real red text).
- Agent decision (2026-10-30, yolo): selecting the Claude theme and the Codex theme is an `orbit update` step for adopters with a CHANGELOG line and an opt-out (AGENTS.md: adopter-visible change), since it changes the operator's chosen theme. Alternatives: install the themes without selecting them (rejected: the rule would not hold until each operator found /theme); select them with no opt-out (rejected: overwrites an adopter's theme silently).
- Operator decision (2026-10-30): one task, not three (options were three tasks A roles/screens, B palette and
  themes, C agent rule; or one task).

**Verified facts to build on** (sources in the idea note):

- Claude Code custom themes: `~/.claude/themes/<slug>.json` `{name, base, overrides}`, selected as
  `custom:<slug>`; plugins ship them as `themes/<slug>.json` (manifest key `experimental.themes`)
  (https://code.claude.com/docs/en/terminal-config, https://code.claude.com/docs/en/plugins/components). The
  `permission` token colours dialog and permission-prompt borders (docs) and, per a read of the 2.1.308 binary,
  inline code and untagged code blocks: the only token agent prose reaches. Check how a plugin theme's slug is
  written into `theme` before wiring the update step.
- Claude Code highlights language-tagged blocks with fixed ANSI colours (strings, regexps, diff "-" lines are ANSI
  red) and has ~37 hard-coded ANSI-red error calls: neither is themeable, which is why the Ghostty palette change
  is needed. ANSI escapes in assistant text are stripped.
- Codex 0.165.0: `tui.theme` takes `$CODEX_HOME/themes/<name>.tmTheme`; headings, inline code, bold, italic and
  blockquote take colours from tmTheme scopes (openai/codex codex-rs/tui/src/markdown_render.rs L147-181).
  Patch-approval deletions and errors are hard-coded ANSI red (diff_render.rs), handled by the palette.
- Orbit's Ghostty config sets only `theme = TokyoNight Night` (ghostty/config.ghostty:6); install.sh installs it
  (step ghostty), merges claude/settings.json, writes codex/config.toml only when none exists, and manages a marked
  block in ~/.codex/AGENTS.md (lib/codex-agents.mjs).
- Palette truecolour vs slots: Orbit's roles today emit SGR 31/32/33 (ops/style.sh), which follow the terminal
  palette; the new roles are explicit RGB so they hold on any terminal, Ghostty or not (Orbit stays general).

**Not settled by the brainstorm, left to the builder:** the exact non-red colours for Claude's overridden tokens
and Ghostty slot 9; whether `OPS_*FAIL` compatibility names are renamed or re-pointed; how a fence wraps long lines
in Claude (if it truncates rather than wraps, say so in the PR and keep decision lines short in the rule).

**Verify by eye before closing:** in a Ghostty tab with the new config, a Claude session on the Orbit theme and a
Codex session on the Orbit tmTheme each show a decision block in red and nothing else red (an error, a diff, a
string literal in a tagged block, a failed test run). Screenshot both in the PR.

Retained work (2026-11-08, found while cleaning up worktrees): earlier attempts at this task were never landed and
live only on local branches in the operator's dev copy (their worktrees were removed; the branches were kept):
`recovery/input-colour-20261102` (1738b717, "Integrate verified input-colour subset and retain Claude blocker", the
latest, 50 files), `landing/verified-colour-20261101` and `feat/t-mvudzlmxlpop-red-means-only-your-input-is-needed-an-i`
(the earlier "reserve red for input and record Claude rendering blocker"). Start from the recovery branch: read it
with `git show`/`git diff` from your own worktree and port what still fits. Against main on 2026-11-08 it conflicts in
CHANGELOG.md, docs/REVIEW.md, lib/codex-agents.mjs, ops/tokens.mjs, tests/fixtures/review-coverage.json,
tests/ops-tokens.test.mjs and tests/ops-tooling.test.mjs. Its commit message records a Claude rendering blocker:
check it before promising the Claude half of "verify by eye".

Archived (2026-11-15, worktree clean-up): those local branches are gone; their heads are local tags in the operator's
dev copy, `archive/2026-11-15/recovery/input-colour-20261102`, `archive/2026-11-15/landing/verified-colour-20261101`
and `archive/2026-11-15/recovery/input-colour-dispatch-20261108` (`feat/t-mvudzlmxlpop-…` landed as #1196). A line
check against main found nothing missing beyond the Claude half: `plugin/themes/orbit-input.json`, the `claudeTheme`
steps of `lib/input-theme.mjs`, the decision-rule injection in `plugin/hooks/operations-list.mjs` and the Claude
carrier text in `plugin/lib/decision-block.mjs`, all on the dispatch tag. Rebuild that half from there once the Claude
renderer qualifies. A read-only look at Claude Code 2.1.311 still found the built-in-only theme-name lookup (custom
names fall back to dark); no live capture was made.


## Qualification on current main (2026-11-08)

Ported recovery/input-colour-20261102 (1738b717), preserving the newer pack pointer, TOKENS labels,
review inventory and changelog-fragment workflow. The dispatch reused the October 30 branch instead of
cutting current main; its original head is preserved as recovery/input-colour-dispatch-20261108.

Claude remains blocked. A read of installed Claude Code 2.1.309 confirms the retained 2.1.308 finding:
Markdown passes the theme-name string to its permission-colour helper; the string lookup has only built-in
cases and custom names fall back to dark. No installed client, user preferences or installed Orbit copy
were changed. The retained screenshots are historical, explicitly versioned evidence, not new captures.
Codex 0.166.0 source still maps blockquotes to markup.quote.markdown and normalizes an empty fence language
to None. Its retained 0.165.0 screenshot shows that carrier in truecolour red.

The proposal includes Orbit roles, screen changes, Ghostty slots, Codex theme selection and the Codex rule.
It deliberately leaves Claude settings and its session hook alone. AC3 and AC4 remain incomplete; this task
must not close on a passing subset test suite. Operator decision (2026-11-08): land the verified Orbit/Codex subset; keep Claude blocked.
The parent task stays open and routed product until the Claude renderer supports the agreed carrier. AC6 requires final-head CI; no full suite was run locally.

Agent decision (2026-11-08, yolo): carry the input role into HOME and DRAIN added since the recovery, and use amber for exported Mermaid cycles. Why: these are now Orbit surfaces covered by the same input-only colour contract. Alternatives: port only the older call sites (rejected: new waiting rows would still disagree); colour every failure red when it needs repair (rejected: failures are not pending decisions).

Agent decision (2026-11-08, yolo): retain semantic OPS_*FAIL names as amber and choose yellow for Ghostty slot 9. Why: this preserves callers' meaning and the recovery's tested bright-slot distinction. Alternatives: rename every failure alias (rejected: needless caller churn); keep numeric red aliases with amber values (rejected: their names would misstate their SGR values).

Agent decision (2026-11-08, yolo): publish the adopter note through changelog.d/t-mvudzlmxlpop.md. Why: current main requires fragments and rejects direct Unreleased edits. Alternatives: edit CHANGELOG.md directly (rejected: violates the current changelog gate); omit the note (rejected: theme selection is adopter-visible).

The HOME PTY startup cases now wait for their existing FOCUS marker instead of raw heading text, because
fzf inserts cursor controls between heading words. Both startup/navigation cases pass with that readiness signal.

Lesson: none. Rendering limitations belong in docs/STYLE.md; the colour invariant has an executable guard.

## Design map

Domains: architecture-and-boundaries, interfaces-and-apis, testing-and-verification
Queries:
- Project: "What broke when input colours and Claude custom themes changed?"
- Architecture: "Prefer one shared theme writer for installation and updates to preserve operator settings"
- Interfaces: "Preserve unrelated configuration and provide an opt-out when changing client theme defaults"
- Testing: "Verify live rendering separately from theme configuration tests at external client boundaries"

- PH86AB2A5788F233CE293B-S1-INHERITED_NO_COLOR_TEST_FAILURES: applied: renderer fixtures explicitly control NO_COLOR and FORCE_COLOR.
- SEAG-14-SHRINK_SUT_AT_BOUNDARIES: applied: fixture-based install/update and renderer tests stay separate from versioned live CLI evidence.
- none found (architecture-and-boundaries): "Prefer one shared theme writer for installation and updates to preserve operator settings"
- none found (interfaces-and-apis): "Preserve unrelated configuration and provide an opt-out when changing client theme defaults"

Design retrieval reported degraded reranking (missing credentials), with cross-encoder results still available.
Only the two fitting entries above were read; unrelated service/preview guidance was not applied.
