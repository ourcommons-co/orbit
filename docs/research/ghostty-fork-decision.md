# Whether Orbit forks Ghostty

[Documentation index](../README.md) · Task NF-MWU197UTO06S · 2026-11-24

**Not yet.** Of six features, stock Ghostty with Orbit code meets one outright by
documented configuration (the Dock icon) and four in part, with each gap named below. The sixth, phone and watch, is
not a terminal feature: no route through a terminal answers a Morse question safely. A fork would buy two things stock
cannot, a drawn group inside one window and a truly pinned Ops, at the price of owning a signed macOS app against about 60 upstream changes
to the macOS app a quarter.

The mint's working view was "do not fork now". This page tested it feature by feature. It survives, but its reason
changed: a tab-group branch already exists (23 commits, untried here), so the open question is the cost of keeping
one, and that a trial build alone can measure.

This page decides and mints. It built no fork, app, account or subscription, and changes no behaviour.

## How to read the evidence

- **O, observed** on 2026-11-24 by a read-only command on one machine: macOS 26.6.2, Ghostty 1.4.0 stable, its signed
  bundle, `Ghostty.sdef` and `+show-config --default --docs`.
- **S, source-read**: Ghostty at tag `v1.4.0` (83fb95624b04) and `main` at 0cc1fc64e1e7 (2026-11-23); cmux `main` at
  37570d199c34 (2026-11-23); Orbit at 939e7a85. It says what code does, not what a screen shows.
- **D, documented**: a primary page read on 2026-11-24.
- **I, inferred** from the above. **U, unqualified**: nobody has watched it happen. RS-MWU26VSLVDHS settles the U
  marks that a person at the machine can.
- **proposed**: an interface that does not exist.

No live Ghostty action was taken. Paths are Orbit's unless a repository is named; `ghostty:` is Ghostty's source at
`v1.4.0`.

## Requirements

Each is an operator decision of 2026-11-24, restated from the task.

| Feature | Decision (2026-11-24) |
|---|---|
| Deliverable | A decision plus follow-ups. A trial fork build, and committing to the fork, were considered and not chosen. |
| Tab groups | "I want drain tabs to live in a group, Codex sessions not running headless in another, claude not running headless in their own." |
| Ops fixed first | "Then OPS to always be permanent in number 1 spot" |
| Tab colours | "ideally with a colour system too" |
| Dock icon; Dock badge or live status | "App icons" means Orbit's own Dock icon and a Dock badge or live status. An icon per tab or agent was offered and not chosen. |
| Phone and watch | Starts with notify and answer: a push when an agent needs the operator, and a Morse question answered by a tap or dictation. Notify only, and a full terminal on iPhone, were considered. |

"Drain tabs" means the drain loops' tabs: drain workers are headless and have none (`ops/ops_menu.zsh`,
`_ops_drain_launch`).

## Feature by route

Each cell is **possible**, **partly** or **not possible**, then what is missing, then the evidence.

### Stock Ghostty plus Orbit

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | partly | Orbit can order tabs into runs when it opens them, or give each group a window. Nothing draws a group: no header, name or collapse; a drag breaks a run; no scripted move of a tab into a chosen window | O: `Ghostty.sdef` 1.4.0 (`new tab in <window>`, tab `index`, `perform action`), no group class. O: `+list-actions` has `move_tab`, `move_tab_to_new_window`. D: [14819](https://github.com/ghostty-org/ghostty/discussions/14819) (2026-10-23) asks for the move. Run placement after a `new tab` is U |
| Ops fixed first | partly | No pinned tab. Orbit can undo a drag within its ten-second collection, only when the tab to move is the selected one; until then Ops can be second | S: `ghostty:macos/Sources/Features/Terminal/TerminalController.swift` `onMoveTab` moves `tabGroup.selectedWindow`, whatever terminal is named; `ops/agent-deck.applescript` selects first for that reason |
| Tab colours | partly | Badges and a pane tint today. Ghostty's nine native tab colours exist in the tab's menu and no script can set one | `ops/agents.zsh` `AGENT_BADGE`, `AGENT_TINT`. S: `ghostty:macos/Sources/Features/Terminal/TerminalTabColor.swift`. O: no `color` in `Ghostty.sdef`, no colour action |
| Dock icon | possible | Nothing for the Dock and app switcher. The Finder icon stays Ghostty's, and the path must be absolute, so it belongs in a machine's `local.ghostty` | O: `macos-icon = custom`, `macos-custom-icon` in the 1.4.0 reference. `assets/mark.icns`. Agent Deck already wears the mark (`lib/adopt.mjs` `setDeckIcon`). The change on screen is U |
| Dock badge or live status | partly | Ghostty badges its own icon with the number of tabs holding an unseen bell. Orbit rings that bell on "needs your input" and also on finished, failed and merged. So it is not a needs-you count, it skips headless work, and focusing the tab clears it | S: `ghostty:macos/Sources/App/AppDelegate.swift` `setDockBadge`, needs `bell-features` attention and macOS badge permission. `ghostty/config.ghostty`, `ops/tab_status.mjs` `cueFor` |
| Phone and watch | not possible | Ghostty shows a desktop notification and has no phone side | O: `desktop-notifications` (OSC 9, OSC 777). `ops/for_you.mjs` `notifyMorse` |

### An upstream contribution

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | not possible (now) | [PR 14562](https://github.com/ghostty-org/ghostty/pull/14562) lists tabs in a sidebar and shows their colours. It has **no groups**, is open with `mergeable_state` blocked, last updated 2026-10-18. The project's founder closed vertical tabs on 2026-03-13: it needs custom tab bars, "so far and and so uncertain", and forks are "an excellent option" | D and S: the PR's diff at 8b20f587dc84; [2549](https://github.com/ghostty-org/ghostty/discussions/2549); [9179](https://github.com/ghostty-org/ghostty/discussions/9179), open, a member likes it, nobody is building it upstream |
| Ops fixed first | not possible (now) | No pinned-tab proposal found by a search for "pin tab" | D: GitHub discussion and issue search, 2026-11-24 |
| Tab colours | partly | [PR 12468](https://github.com/ghostty-org/ghostty/pull/12468) adds a scriptable `color`; a member approved it on 2026-08-04, an earlier change request from the founder stands. [PR 11498](https://github.com/ghostty-org/ghostty/pull/11498) adds `colorize_tab`. Both open, so this waits on others | D: both pull requests. S: `main`'s `Ghostty.sdef` is identical to 1.4.0's |
| Dock icon | possible | Already shipped | as above |
| Dock badge or live status | not possible (now) | No proposal found for a badge an outside program sets | D: search "dock badge" found only the bell badge and its fixes |
| Phone and watch | not possible | Outside the project's scope | I |

Contributing has its own gate: a first-time author must be vouched in a human-written request, all AI use is
disclosed, and an unvouched pull request closes itself (S: `ghostty:CONTRIBUTING.md`, `AI_POLICY.md`; PR 12858, OSC
tab colour, was closed that way on 2026-05-29). An agent cannot do this for the operator.

### A maintained fork

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | possible | The work itself. A community branch has named, collapsible, coloured groups with drag and drop: 23 commits over 35 files, 3699 behind `main`, last commit 2026-09-19. Its quality is U | D: [pashifika `fork/macos-tabs`](https://github.com/pashifika/ghostty/tree/fork/macos-tabs), counted with `gh api repos/ghostty-org/ghostty/compare/main...pashifika:fork/macos-tabs` |
| Ops fixed first | possible | The work, with native macOS tabs fighting it: drags are AppKit's | I, from `onMoveTab` and 14562's use of `NSWindowTabGroup` |
| Tab colours | possible | Little: expose the existing colour, as PR 12468 does in 64 lines over 3 files | D: the pull request |
| Dock icon | possible | Nothing, and the Finder icon too | I |
| Dock badge or live status | possible | A scriptable badge | I, from `setDockBadge` |
| Phone and watch | not possible | A fork of a Mac terminal is no push service, phone app or reply channel | I |

### An Orbit app embedding libghostty

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | possible | An entire terminal app first: windows, tabs, splits, input, settings, updates, and a scripting interface for every row of "Orbit code bound to Ghostty". The stable library, libghostty-vt 1.0.1, emulates a terminal and draws nothing; the part that draws is labelled internal | D: [libghostty](https://libghostty.tip.ghostty.org/) ("The C ABI is stable from 1.0"). S: `ghostty:include/ghostty.h`: "internal embedder API ... not designed for external use ... External embedders should instead use `libghostty-vt`" |
| Ops fixed first | possible | The same app; the tab bar would be Orbit's, so a pin is ordinary work | I, from the same two sources |
| Tab colours | possible | The same app | I |
| Dock icon | possible | The same app, with its own bundle and signature | I; `codesign -dv` on Ghostty shows what that takes |
| Dock badge or live status | possible | The same app, calling `NSDockTile` | I; [NSDockTile](https://developer.apple.com/documentation/appkit/nsdocktile) |
| Phone and watch | not possible | Same as a fork; the phone side is separate work either way | I |

cmux is the worked example, and it shows the stable library was not enough. It says it is not a fork, and its app is
not; its `ghostty` submodule is `manaflow-ai/ghostty`, GitHub's own fork of Ghostty, pinned 727 commits ahead of and
2256 behind upstream (O: `.gitmodules`, `git ls-tree`, and the compare API, 2026-11-24).

### Adopting cmux

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | possible | Named, collapsible workspace groups with an icon, a colour and an idempotent identity for scripts. A group is of workspaces, not tabs | S: cmux `docs/workspace-groups.md` |
| Ops fixed first | possible | Pinned rows stay above unpinned rows; the order among pinned rows is the operator's drag. U live | S: same page |
| Tab colours | possible | Group colour; red must be avoided by choice | S: same page |
| Dock icon | partly | No custom icon found in the pages read; Agent Deck's stays Orbit's | D: [docs](https://cmux.com/docs/concepts), 2026-11-24 |
| Dock badge or live status | partly | An unread count, with a setting. Unread is not needs-you | S: cmux `Sources/TerminalNotificationStore.swift`, `CHANGELOG.md` (PR 14242) |
| Phone and watch | partly | An iPhone app in beta with encrypted pushes and replies. Missing: Morse. Its reply types into a terminal, so it records no Morse answer, checks no question revision, and can answer a permission prompt. No Apple Watch target found | D: [iOS docs](https://cmux.com/docs/ios). S: cmux `docs/phone-push-e2e.md`, and a search of `ios/` for watchOS |

It replaces the terminal. Its AppleScript dictionary copies part of Ghostty's and omits what Orbit uses: no terminal
`tty` or `pid`, no tab `name override` (S: cmux `Resources/cmux.sdef` against O: `Ghostty.sdef`). Its docs point to a
CLI and socket instead. Moving is a port of every row under "Orbit code bound to Ghostty".

### A component outside the terminal

| Feature | Verdict | What is missing | Evidence |
|---|---|---|---|
| Tab groups | partly | A grouped list of every session in Ops, not a tab bar. T-MVZTP6F5SCN1 already owns it; a group column is a small addition | `backlog/t-mvztp6f5scn1.md`. Prior art: [haunt](https://github.com/janpaepke/haunt), named in discussion 9179 |
| Ops fixed first | partly | A global hotkey or the quick terminal reaches Ops or Morse from any tab; the slot itself is not held | `ghostty/config.ghostty` (`cmd+escape=goto_tab:1`, the quick terminal) |
| Tab colours | partly | Colour in that list only | T-MVZTP6F5SCN1 |
| Dock icon | possible | Agent Deck has it; it is a launcher that quits, so it shows as running only if it stays open | `lib/adopt.mjs` `compileDeck` |
| Dock badge or live status | possible (U) | A stay-open applet that reads FOR YOU's count. The API takes a label from AppleScript (O: a throwaway `osascript` set and read back `NSDockTile.badgeLabel`); whether an applet shows it is U, and macOS can drop it without "Badge application icon" | D: [NSDockTile](https://developer.apple.com/documentation/appkit/nsdocktile). S: cmux's comment on the dropped badge. `osacompile -s` is stay-open |
| Phone and watch | possible | Everything in "Phone and watch" | below |

## Cost of owning a fork

### Figures, 2026-11-24

Window: 2026-08-24T00:00Z to 2026-11-24T00:00Z (92 days), from `git clone --bare --filter=blob:none
--shallow-since=2025-08-01 https://github.com/ghostty-org/ghostty.git`.

| Figure | Value | Command or URL |
|---|---|---|
| Upstream commits on `main` | 1397, of which 934 are not merges | `git rev-list --count [--no-merges] --since=2026-08-24T00:00:00Z --until=2026-11-24T00:00:00Z main`. GitHub's commit search now returns 1397 for the same dates; it gave 1351 at the mint |
| Commits touching `macos/` | 76, of which 60 are not merges | the same with `-- macos` |
| Commits touching `src/` | 747 (544); `include/`: 114 (99) | the same with `-- src`, `-- include` |
| Change between two releases | v1.3.1 to v1.4.0: 3245 commits, 300 touching `macos/`, 129 files there, +6541 −2415 | `git rev-list --count v1.3.1..v1.4.0 [-- macos]`, `git diff --shortstat v1.3.1 v1.4.0 -- macos` |
| Release cadence | 1.2.0 2025-09-15, 1.3.0 2026-03-09, 1.3.1 2026-03-13, 1.4.0 2026-10-27: two feature releases in 13 months, and a `tip` build rebuilt with `main` | `git for-each-ref refs/tags`; [release notes](https://ghostty.org/docs/install/release-notes) |
| Drift others carry | cmux's Ghostty fork: 787 ahead, 2256 behind on its `main`. The grouped-tabs branch: 23 ahead, 3699 behind | `gh api repos/manaflow-ai/ghostty/compare/ghostty-org:main...manaflow-ai:main`; the command above |
| Build toolchain | Zig 0.17.0; Xcode 26, the macOS 26 SDK and the Metal toolchain | `ghostty:build.zig.zon`, `ghostty:HACKING.md`; O: `ghostty +version` |
| Signing | The installed app is signed by one Developer ID with the hardened runtime and is notarised. A fork needs its own Developer ID: Apple Developer Program, US$99 a year | O: `codesign -dv`, `spctl -a -vv`. D: [programs](https://developer.apple.com/programs/) |
| Notarisation | Required for Developer ID software built after 2019-06-01; upstream runs `notarytool` in its release workflow | D: [Apple](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). S: `ghostty:.github/workflows/release-tag.yml` |
| Update channel | Sparkle 2.9.6 with its own signing key, signed XPC services and an upload bucket. A fork needs all of it, or each adopter builds, or Homebrew carries a cask | S: the same workflow |

If the last release is typical, a fork that follows releases merges about 300 macOS commits each time; one that
follows `main` about 20 a month. It also owns security fixes between, which is the design map's warning on forks that
outlive a short, isolated use (SEAG-01-FORK_VERSUS_DEPEND: avoid a fork at an interface that crosses project
boundaries).

### Licences

| Code | Licence | For a redistributable Orbit |
|---|---|---|
| Ghostty | MIT (O: `LICENSE`, 2024 Mitchell Hashimoto, Ghostty contributors) | May be forked and shipped with the notice. MIT grants no name or logo, so a fork takes its own name and icon (I). Bundled parts keep theirs (`vendor/nerd-fonts`, `pkg/simdutf`, `pkg/afl++`) |
| libghostty, libghostty-vt | MIT, the same repository (D: "MIT licensed") | The same. Full libghostty is an internal API with no stability promise |
| cmux app, CLI, iOS app | GPL-3.0-or-later (S: `LICENSE`) | An adopter may install and drive it. Code copied or linked into Orbit would bring Orbit's distribution under the GPL; calling its CLI as a separate program does not (I, not legal advice) |
| cmux server parts (`web/`, listed `workers/`, `services/iroh-relay-minter/`, `cmux-tui/relays/cloudflare-do/`) | BSL 1.1, no additional use grant, GPL after four years (S: `web/LICENSE`) | No production self-hosting without a commercial licence, so its push path cannot be run by an adopter. |

No outside code was copied here; only short quotations and links.

### Orbit code bound to Ghostty

A fork, or any other terminal app, has to keep each of these working. Most say `tell application "Ghostty"`, and the
shell layer tests `TERM_PROGRAM=ghostty`, so a renamed fork touches them all; macOS Automation permission is granted
per app.

| Path | What it depends on |
|---|---|
| `ops/agent-deck.applescript` | Window, tab and terminal IDs; `new tab in` a window with a configuration; `move_tab`, `toggle_maximize`, `select tab`, `activate window` |
| `ops/agents.zsh` | `new tab in front window`, `set_tab_title`, focus and close by terminal id, working directory, OSC 11 tint, `GHOSTTY_QUICK_TERMINAL` |
| `ops/tab_status.mjs` | The focused terminal's id, `set_tab_title` by id, the bell on the tab's device |
| `ops/aristotle_bar.mjs` | `new_split:down`, `resize_split`, `input text`, terminal existence |
| `ops/morse_console.mjs` | Focus of the terminal with a given `tty` |
| `chain/start.mjs` | `new tab in front window`, `set_tab_title`, `select tab` |
| `ops/ops_menu.zsh` | `split ... direction right with configuration`, `resize_split`, focus, the Ops badge, OSC 777 from the pane |
| `ops/macos_runner_check.mjs` | Only `osascript` itself on the runner; nothing of Ghostty's |
| `ghostty/config.ghostty` | 1.4 keys and actions: titlebar style, bell features, command palette entries, quick terminal, palette |
| `Brewfile` | The `ghostty` cask, skipped when the app is already installed |

### Unknown until a trial build

Local build time and success on the operator's machine; merge effort for one release; whether the grouped-tabs branch
still builds or rebases; whether macOS re-asks for Automation permission on each rebuild of a self-signed fork; the
memory and redraw cost of a custom tab bar. None was tried, by decision.

## Tab groups and colour

This specifies the recommended route: stock Ghostty, one deck window per project, tabs in ordered runs. It takes
package R's identity rules from [launch-destinations-and-navigation.md](launch-destinations-and-navigation.md)
(validated window, never a title or the front window) and adds only order and colour. T-MVZTP6F5SCN1 lists every
session, with or without a tab; a group here is a place in a tab bar. Where T-MW2WDMVWCOUE settles a session
identifier, the group record should key on it; until then it keys on the terminal UUID. All of it is **proposed**.

```text
1 Ops | 2 Claude (agents) | 3 WORKTREES | drain, drain | codex, codex | claude, claude | other
```

| Group | Members | Badge and tint | Native tab colour, once scriptable |
|---|---|---|---|
| Deck (not a group) | Ops, Claude Agent View, WORKTREES: tabs 1 to 3, as today | 🟢 🟠 🟣, as today | green for Ops, none for the others |
| 1 drain | Drain loops started from Ops | 🌪️, a teal tint of its own (today it borrows Ops's) | teal |
| 2 codex | Codex sessions in a tab | 🟣, as today | purple |
| 3 claude | Claude sessions in a tab | 🟠, as today | orange |
| 4 other | Everything else with a tab | its own badge | graphite |

### Where the rest goes

| Session | Place |
|---|---|
| Headless runs, BATCH units, program supervisors, drain workers | No tab and no group. Run records, WORKTREES and T-MVZTP6F5SCN1 |
| Claude background dispatches | No tab: Agent View in slot 2. If one is attached in a tab, that tab is claude |
| Mirror | other, 🪞, graphite. The operator named Codex and Claude; a Mirror group is one row in the table if wanted |
| Seedlings, MINT, UNBLOCK, memory consolidation, program planning | The provider's group: they are interactive Codex or Claude |
| A BATCH supervisor's tab | claude. It is an interactive Claude session that runs a chain, not a drain loop |
| Einstein runner, Aristotle, plan panes, shells the operator opens | other; a plan pane opens beside its agent and stays there. A split is inside its tab and has no place |
| A second project | Its own deck window. A launch with no live deck of its own opens as today, in the front window, except when that window is another project's live deck: then in a window of its own |

The operator's own words are tabs "not running headless"; nothing above moves work between modes.

### What decides a tab's group

The launch does: its `AGENT_ROLE` and which launcher opened it, written by that launcher for the new tab's terminal
UUID beside the record Orbit already keeps (`ops/agents.zsh`, `_agent_tab_record`). Never the title, which
`ops/tab_status.mjs` rewrites as the agent works, and never the position. `_agent_tab ops` starts drain loops today,
so role alone is not enough: the launch kind is a new field (**proposed**). A tab with no record is other. A `codex`
typed into a Claude tab keeps the tab's group; the group is where it was opened, not a live status.

### What holds Ops first

| Event | Today | Proposed |
|---|---|---|
| A tab opens | `window-new-tab-position = end` keeps it behind Ops | The same, then one `move_tab` from the end to its run, while the new tab is the selected one. It never passes the role tabs |
| Ops is dragged right | Nothing until the deck is relaunched: `recoverDeck` then selects each role and moves it | Ops is the selected tab after its own drag (I), so the next collection moves it left. No focus changes |
| Another tab is dragged before Ops | Nothing until relaunch | That tab is selected after the drag (I), so the collection moves it to just after Ops. Of several before Ops, each moves only once it is selected |
| Ops is displaced and a third tab is selected | Nothing until relaunch | It waits. Moving Ops would first select it, under the operator's typing. `⌘1` goes to the wrong tab meanwhile; `recoverDeck` still repairs it |
| Ops is dragged to another window | Relaunch reports the ambiguity and changes nothing | The same |
| Ghostty restarts or restores | `window-save-state = never`; Agent Deck recreates missing roles in order | The same. Task tabs are gone, so no group is restored |
| The Ops menu is closed | Nothing holds it | Nothing holds it, until recovery |

So Ops first is a repair, not a pin: usually within one collection of a drag, waiting as long as the operator stays on
a tab behind a displaced Ops, and only while Ops runs. That is less than "permanent" (decision 7). Two source facts
bound it (S, `onMoveTab`): `move_tab` moves the selected tab even when sent to another terminal, so every move must
re-read the selection first, and a switch between the two can still move the wrong tab; and on macOS 26 with titlebar
tabs (Orbit's setting) it re-inserts the tabs it passes, so flicker needs watching. `move_tab` also clamps at the ends
on macOS where its documentation says it wraps.

If RS-MWU26VSLVDHS finds flicker or a wrong tab moved, the fallback is a window per group: `new tab in <window>`
alone, no `move_tab`, and Ops alone with its roles in its window. That is operator decision 1's second option.

### Colour

Red stays "your input is needed" and nothing else (T-MVUDZLMXLPOP). So no group is red, and none is pink: Ghostty's
pink sits too near Orbit's input colour `#f7768e`. Claude's orange is the badge it has had; failure is amber text with
✗ inside a tab and is never a tab's colour, but the two are close, but the two are close; if they confuse, Claude
takes blue. A group's colour says where a tab belongs; state stays in the title's glyph (⏳, 🔴 ✋, ✅).

On stock today a group shows as its badge in the title and its tint in the pane; with `macos-titlebar-style = tabs`
the titlebar follows the selected tab's background (D: the 1.4.0 reference), so the tint reaches the bar only for the
selected tab. The coloured dot on every tab waits for PR 12468 or 11498 (EN-MWU26WOK2D8G).

## Phone and watch

The terminal is not in this path. Questions, the picker and the grant are Morse's ([MORSE.md](../MORSE.md), "Operator
surfaces"), the notice today is one OSC 777 per question from an open Ops menu, and it covers Morse questions only. A
question a provider asks outside Morse is not covered by any route below except the provider's own.

### Delivery routes

| | Hosted push with reply buttons: ntfy | Chat bot: Telegram | Companion iOS and watchOS app over APNs | cmux's phone app | Provider's own: Claude Code Remote Control |
|---|---|---|---|---|---|
| Away from the local network | Yes. Replies post to a topic the Mac reads | Yes. The Mac long-polls, no open port | Yes, but the reply needs a relay back to the Mac | Yes with its network or Tailscale; the docs say test on cellular | Yes, outbound HTTPS only |
| Tap | Up to three buttons, iOS included | Inline buttons | Actions | In the app; replies from a notification per its changelog | Implied by its docs |
| Dictation | No text reply found | A reply field; dictation through the phone's keyboard (I) | `UNTextInputNotificationAction`: "enter or dictate" (D) | Its reply, U | U |
| Watch | Mirrored notification; buttons there U | Mirrored notification; reply there U | Documented | None found | U |
| Setup for a new adopter | App, a topic name that is a secret, or a self-hosted server | Create a bot, keep its token, pair by a first message | A paid developer account, or a shared relay and key that Orbit would have to run | Adopt cmux's terminal, an account, pairing | Sign in; a subscription |
| Recurring cost | Free tier; paid from about US$5 to 6 a month (the page text is ambiguous); self-hosting is a server | None | US$99 a year and a relay | The app is listed under Pro, US$50 a month | Within the subscription |
| What text leaves, who reads it | ntfy.sh holds plaintext 12 hours by default, and Apple/Google's push path carries it. Self-hosted: upstream gets a message id and a topic hash | Title, question, options; Telegram's servers can read a bot chat (I: bot chats are cloud chats) | What Orbit puts in the payload; can be encrypted to the device, then the relay and Apple see envelope only (I) | End-to-end encrypted per its repository; its website says text transits cmux servers and Apple and makes no such claim | The whole transcript is stored by Anthropic |
| How a reply is authenticated | Knowledge of the topic and a token in the button; no sender identity | `from.id` of the paired account, which is an account and not a device, plus a single-use reference in `callback_data` (1 to 64 bytes) | A device key held by the phone | Pinned device keys, for its own replies | The provider's sign-in |
| Records a Morse answer | With Orbit's sender | With Orbit's sender | With Orbit's sender | No: it types into a terminal | No: it answers the session, and can approve a permission prompt |

Sources, all 2026-11-24. ntfy: [publish](https://docs.ntfy.sh/publish/) and its
[source](https://github.com/binwiederhier/ntfy/blob/main/docs/publish.md) for platforms,
[config](https://docs.ntfy.sh/config/), [privacy](https://docs.ntfy.sh/privacy/), [prices](https://ntfy.sh/). Its
config and privacy pages differ on what Firebase carries; treat hosted text as readable. Telegram: [Bot
API](https://core.telegram.org/bots/api), [privacy](https://telegram.org/privacy). Apple: [text input
action](https://developer.apple.com/documentation/usernotifications/untextinputnotificationaction), [forwarding to the
watch](https://developer.apple.com/documentation/watchos-apps/taking-advantage-of-notification-forwarding), [APNs
tokens](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns).
cmux: [iOS](https://cmux.com/docs/ios), [pricing](https://cmux.com/pricing), its repository's
`docs/phone-push-e2e.md`. Claude: [Remote Control](https://code.claude.com/docs/en/remote-control).

Two more were read and dropped. [Pushover](https://pushover.net/api) has no reply, only an acknowledgement.
[Pushcut](https://www.pushcut.io/support/notifications) runs fixed actions, on the watch too, with no typed text
found.

Only the chat bot and the companion app can meet "a tap or dictation". The chat bot costs nothing and needs no account
of Orbit's; its price is that a third party can read the question. The companion app is the better product and cannot
be general: an iOS app needs a team, a signing key and a relay, and Orbit names none.

### Which process sends

Not the Ops menu: it sends only while open. Not the Morse host alone: a stopped host is one of the cases the operator
most needs to hear of, and the journal already shows a question while the host is down. So a small sender process per
project (**proposed**, NF-MWU26XEE22IT), started by the operator, holding a lease so one runs, reading the journal and
making outbound requests only. It follows `notifyPlan`'s delay and hourly cap but not its record: that marks a
question sent when it is capped and before the notice is written, which suits a desktop notice and would lose a push.
The phone has its own pending, sent and failed receipts, so neither notice hides the other.

### Proposed answer contract

All **proposed** (NF-MWU26X3R2TV3), channel by channel the same.

1. **One path.** A reply is recorded by `answerPlan` and `saveAnswer` (`ops/morse_panel.mjs`), the picker's host calls
   ([MORSE.md](../MORSE.md), "Operator surfaces"), in the sender's process on the Mac. Not the CLI: `notOperator`
   (`ops/morse.mjs`) refuses an operator verb with no terminal, and that check stays.
2. **Refused when it changed or is answered.** The push carries an opaque single-use reference; the Mac keeps the
   question, revision and `submissionToken` behind it. `decide` refuses a token that no longer matches, so a changed
   question, a new suggestion, guidance, or an answer given at the Mac each refuse the reply. The phone never
   corrects: a delivered answer is refused, and the reply says to use the Mac.
3. **Idempotent.** A reference is spent once, with its outcome, and a repeat gets that outcome again. After a crash
   between the journal write and the record, the replay finds the operator's identical decision and reports it
   recorded. The token is what makes this safe: `decide` without one turns a repeat of an applied answer into a
   correction.
4. **Answers only, to a short allowlist.** One item, its options or bounded text, of class clarification, decision or
   scope. Never permission, failure or ownership, a mint proposal, a multi-item or multi-select question, or an
   unknown class: for those the push says one needs the operator at the Mac, and has no buttons. The class is read
   from words (`lib/morse/triage.mjs`), so it sends ordinary questions that say "merge" to the Mac, and a paraphrase
   can slip past it: an answer is words, and words can agree to consequential work. The contract cannot rule that out.
   What limits it is that a Morse answer changes no repository rule and no guard, the allowlist, and adversarial tests
   of it. No message can approve a provider's permission prompt, set, widen or revoke a grant, change settings, start
   or stop a host, or settle an action, because the module has no such call.
5. **Dictation is confirmed.** Free text comes back as a second message showing what was heard, with Save and Discard.
   A tap on an option saves at once; Morse's suggestion is marked and never preselected for a tap. That differs from
   the picker, which saves only on its review screen: the operator asked for a tap, and the full option label is on
   the button.
6. **Logged.** The decision records the paired sender it came from (a new closed field, **proposed**); it stays the
   operator's.

### When something is wrong

| Case | Outcome |
|---|---|
| Lost or stolen phone | Whoever unlocks it, or reads its notifications, sees question text and could answer open questions until it is revoked. Limits: references expire, one per question, options only, nothing in rule 4. At the Mac the operator revokes the paired sender, which voids every reference for that account on every device; the bot token is rotated and the account's sessions ended. A chat bot cannot tell one device of the account from another, so there is no revoking the phone alone. Content hidden on the lock screen is the phone's setting. A higher setting requires unlocking to answer; a chat bot cannot enforce it |
| Stolen channel credential on the Mac | It can send fake questions to the phone and read replies. It cannot forge an answer unless it also holds a live reference; a process already running as the operator's user is inside Morse's trust boundary today |
| Offline or sleeping Mac | Nothing is sent or recorded. Telegram holds updates up to 24 hours; on waking, each late reply is checked against the journal and expired or stale ones are refused, saying so on the phone |
| Host stopped | The sender still sends, and says the host is stopped. The answer is saved to the journal. A worker waiting in `orbit morse ask` reads it there; one that needs the host to deliver gets it when the host runs again, and the phone says saved, not delivered |
| Sender stopped | No pushes. `orbit morse status` and Ops show it; FOR YOU still lists every question |
| Answered at the Mac first | The push is marked answered where the channel allows an edit; a tap on it is refused as already answered |
| Channel outage | The question stays in FOR YOU; sending retries within the hourly cap |

## Recommendation

On stock Ghostty first, in this order, each step useful alone:

1. Look, once, at a disposable window: placement, the Ops hold, the badges, the icon (RS-MWU26VSLVDHS).
2. Hold Ops at tab 1 (EN-MWU26VYHTANH) once the operator accepts a repair.
3. Order the groups (EN-MWU26WAT7PC8) once the operator accepts what stock can draw.
4. Colour the tabs natively when Ghostty can be told to (EN-MWU26WOK2D8G).
5. Today, with no code: an operator who wants Orbit's mark on the terminal sets `macos-icon = custom` and
   `macos-custom-icon` to the absolute path of `assets/mark.icns` in `local.ghostty`.
6. Beside the terminal: the badge (EN-MWU26WTU66A8), and the answer contract and then the phone (NF-MWU26X3R2TV3,
   NF-MWU26XEE22IT).

- Verdict tab groups: stock Ghostty plus Orbit, ordered runs in the deck window; partly met, with no drawn header or collapse. A window per group is the fallback.
- Verdict Ops fixed first: stock Ghostty plus Orbit, a hold that moves only the selected tab; partly met, a repair that can wait and not a pin.
- Verdict tab colours: stock Ghostty plus Orbit for badge and tint now; an upstream change already in review for the native colour. Partly met until it ships.
- Verdict Dock icon: stock Ghostty plus Orbit's mark; possible today by configuration.
- Verdict Dock badge or live status: a component outside the terminal, reading FOR YOU; Ghostty's bell badge is the stopgap. Unqualified until seen.
- Verdict phone and watch notify-and-answer: a component outside the terminal, the Morse sender over a chosen channel; a chat bot first. Watch delivery is unqualified.
- Verdict fork: not yet. It becomes yes only if all three hold: the operator refuses both stock forms of grouping after trying them; no stable Ghostty draws tab groups by 2027-06-01; and a trial rebase of a grouped-tabs branch onto two consecutive releases takes under one day each, with someone named to ship security fixes. If a stable Ghostty draws groups the operator accepts, it becomes no; a pinned tab or a scriptable order alone only reopens the question. The trial rebase itself needs the operator's word, since a trial build was declined.

Not recommended: embedding libghostty, whose drawing half upstream calls internal; and adopting cmux. cmux is the only
route that meets groups, pinning and colour at once, so it is the honest alternative to a fork. It costs a port of the
files above, a GPL terminal moving at 9713 commits in the same window (`git rev-list --count` on its `main`, merges
included), and that cost is the terminal's alone: its phone app is optional, and would answer outside Morse's rules.
Trying the terminal by hand costs nothing and decides nothing.

## Operator decisions needed

Nothing here was settled by the agent. The recommendation comes first in each.

1. **How a group looks on stock Ghostty.** Ordered runs in the one deck window with badges and no header; or a window
   per group; or leave stock and adopt another terminal app (cmux, or the fork). A run without a header is less than
   the group the requirement names.
2. **Which icon carries Orbit's status.** Agent Deck stays open and wears a needs-you badge; or Ghostty wears Orbit's
   mark and its own bell badge, with no new process; or both, two icons with one mark. The first keeps an Orbit app
   running.
3. **Which channel sends questions off the machine.** A Telegram bot, free, readable by Telegram; or a self-hosted
   ntfy, text kept, a server to run, taps only; or a companion app, US$99 a year and a relay; or none, desktop only.
   Each sends data off the machine.
4. **What text may leave.** The question's own text and options, cut short, per project and off by default; or only
   that a question waits, which cannot be answered from the phone.
5. **Whether to act upstream.** Wait for PRs 12468 and 11498; or the operator, in their own words, supports one or
   asks for a vouch. An agent posts nothing.
6. **Claude Code's Remote Control** answers Claude's own prompts from a phone today, outside Morse, and stores the
   transcript with Anthropic. Recommended: the operator's own choice per session; Orbit neither requires nor
   configures it.
7. **Whether a repair is enough for Ops first.** Accept it: undone within seconds of most drags, waiting in one case,
   and only while Ops is open; or a window that holds only the deck roles, where nothing else can stand before Ops but
   a dragged tab; or wait for a pinned tab.

## Follow-up tasks

| Task | What | Points | Waits for |
|---|---|---|---|
| RS-MWU26VSLVDHS | Live-qualify placement, the Ops hold, the badges and the icon | 3 | A person at the machine |
| EN-MWU26VYHTANH | Hold Ops at tab 1 | 3 | RS-MWU26VSLVDHS; BLOCKED on decision 7 |
| EN-MWU26WAT7PC8 | Ordered drain, Codex and Claude groups | 5 | RS-MWU26VSLVDHS; BLOCKED on decision 1 |
| EN-MWU26WOK2D8G | Native tab colour per group | 2 | EN-MWU26WAT7PC8; BLOCKED on a stable Ghostty that can set it, and on decision 1 |
| EN-MWU26WTU66A8 | Needs-you count on Orbit's Dock icon | 5 | RS-MWU26VSLVDHS; BLOCKED on decision 2 |
| NF-MWU26X3R2TV3 | The remote answer contract, no channel | 5 | Nothing |
| NF-MWU26XEE22IT | The phone sender and channel | 8 | NF-MWU26X3R2TV3; BLOCKED on decisions 3 and 4 |
| BF-MWU26XM5KJM5 | Found: one project's behind count lands on every project's Ops tab | 1 | Nothing |

Already covered: T-MVZTP6F5SCN1 (every session in one list), T-MW2WDMVWCOUE (the session identifier), T-MWM592452M7Z
and T-MWMGMZT4GYLI (the Morse split and quick terminal, live), T-MVUDZLMXLPOP (red). Decisions 5 and 6 select no task.
The routing package R of the launch study stays unminted: EN-MWU26WAT7PC8 takes only the case where the caller is
already in the project's live deck, and keeps other launches out of another project's.
