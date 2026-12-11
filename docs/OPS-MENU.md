# Ops menu (ops/)

[Documentation index](README.md)

The Ops menu is the terminal layer you drive agents from: the Agent Deck Ghostty window, the `ops` menu, the
`wt` worktree picker, `task` dispatch through the BACKLOG view, `wt clean`, `wt mint`, `wt brainstorm` and the
chain watch. It lives in Orbit's `ops/` folder and works on the project the shell is in: an adopted repository
(one with a `.orbit/config.json`, docs/CONFIG.md), or outside any, the default project (`orbit adopt`). Every
project-specific fact comes from that config: the base branch (`<base>` below), the branch types, where worktrees
and idea notes live, the backlog CLI, and the commands the project supplies (mint, its briefs, refresh, its merge
queue's status). Unavailable actions are hidden by default; press `u` to see their missing configuration keys.

## Daily work

Open **Agent Deck.app** for the default project: `open ~/Applications/Agent\ Deck.app`, or `orbit deck --open`,
which compiles it first when needed. It carries Orbit's icon (`assets/mark.icns`) in the Dock, Spotlight and
~/Applications. It brings that project's existing Ops tab forward or creates its three-tab layout while
preserving other Ghostty windows. `orbit deck` alone compiles the app; it does not launch it, and
`orbit deck --check` writes and opens nothing. `orbit adopt --default` selects its project. Deck identity uses
saved role tab IDs, not an agent's mutable title. Closing a role tab causes the next launch to repair the deck.

`orbit status` also has a **lanes** section for failed lanes: task, verdict, run and worktree. Its JSON
adds `lanes` (failed reader rows, or `{ unavailable, rows }` when only part could be read). Tasks absent from the
backlog are marked `orphaned`. This source reads local records and Git only; it never fetches or queries GitHub.

## Agent Deck recovery

Agent Deck saves versioned Ops, Claude and WORKTREES tab IDs, terminal UUIDs and launch tokens in
`~/Library/Caches/orbit/decks/<project-key>`. The key derives from the configured project's main checkout.
Writes replace the state atomically with owner-only permissions. A saved terminal UUID must still belong to
its tab, so a reused tab ID cannot adopt unrelated work. Titles never establish identity. The launch token
also lets each role shell read its own terminal identity from this state, without following later focus.
Any surviving saved role locates the deck: launch recreates only missing roles, moves Ops/Claude/WORKTREES to
tabs **1/2/3**, preserves additional task tabs and their relative order, and selects Ops. No surviving tab is
closed or retitled during repair. Other projects' windows are left alone.

Legacy state containing only the Ops ID is read and upgraded. Its old Claude/Codex tabs cannot be identified
safely, so they are preserved as additional tabs and tracked replacements are created. Missing, malformed or
entirely stale state creates a new deck. A state-file symlink is replaced without adopting its target's IDs.
If saved roles have been dragged into different windows, launch reports that ambiguity: bring those roles into
one window and relaunch. Creation progress is saved after each new tab, so a later failure can be retried.

**The command palette** (Cmd+Shift+P in Ghostty) has four Orbit entries from the shipped `ghostty/config.ghostty`:
**Orbit: Ops (HOME)** (`goto_tab:1`), **Orbit: Claude** (`goto_tab:2`), **Orbit: WORKTREES** (`goto_tab:3`) and **Orbit:
focus the other split** (`goto_split:next`, between HOME and the Morse console). Each only navigates: none sends text
(`text:`, `csi:` or `esc:`), which would type into whatever pane has focus, a Claude or Codex session included. Spec:
"palette entries only navigate" in `tests/ops-ui.test.mjs`.

**Hover focus** stays off in the shipped config (`focus-follows-mouse = false`). To have the split deck follow the
mouse, add one line to `~/.config/ghostty/local.ghostty`, which Ghostty reads after the shipped config:

```
focus-follows-mouse = true
```

The trade-off: hover moves focus, so a mouse drift while typing moves the keystrokes that follow into the other split,
an agent's prompt included.

The deck opens Ops at ⌘1, Claude Agent View (`claude agents`) at ⌘2 and WORKTREES (`wt map`) at ⌘3.
An existing third tab keeps its current view until it is closed and Agent Deck recreates it.
When a view returns, it prints `↩ <view> exited · enter reopens <view> · esc shell`.
Enter reopens that view; Escape or Ctrl-D leaves the interactive shell. Ctrl-C reports an interrupted
view and offers the same explicit choice. A failed view also reports its exit
status and keeps a failure title. Task and background dispatch commands using `AGENT_RUN` run once; they never enter this reopen loop.
The loop is iterative, owns no background watcher, and skips the prompt for nonterminal input/output.

Role tabs print the dim hint **back to Ops: ⌘1 · ⌘esc** after launch/dispatch. ⌘1 and ⌘Escape return to Ops;
⌘2 selects Claude and ⌘3 selects WORKTREES. Ghostty's supported
[`move_tab` action](https://ghostty.org/docs/config/keybind/reference#move_tab) restores those positions.
Additional tabs still open at the end. Existing close-confirmation defaults and `local.ghostty` overrides
remain in force; recovery adds no close prompts.

`tests/agent-deck-recovery.test.mjs` exercises the production AppleScript recovery against an isolated Ghostty
boundary and the real zsh prompt on a pseudo-terminal. The deck, Ops UI and install suites cover compilation,
title handoff and configuration. `orbit deck --check` verifies the compiled-app status without writing or
launching it; validation does not require installing a development checkout.

| Intent | Menu or command | What happens |
|---|---|---|
| Bring the project base current | PULL | Fetch, then fast-forward a clean main checkout (stops flashing when `orbit maintain` is actively scheduled and enrolled for the project). This does not update Orbit itself. |
| Bring Orbit's tools current | UPDATE Orbit | Appears while the installed copy is behind origin. Enter runs `orbit update`; local changes or commits point to AGENTS.md's recovery steps. |
| Take Orbit's tools back a version | ROLL BACK Orbit | Appears beside UPDATE when an eligible version older than the installed copy's exists. Enter asks first, then runs `orbit update --to <that version>`. |
| Inspect/open existing work | WORKTREES / `wt map`; `wt` to open | Enter locates a live agent; `r` resumes idle work, `R` starts fresh. `c` cleans; `n` previews cleanup. |
| Start an idea or create a task | WORK → SEEDLING / `wt seedling` | Qualify a clear fix quickly or investigate an uncertain idea. With the built-in backlog, Seedling mints ready tasks in its assigned worktree; with a project CLI that declares `backlog.write`, through a changeset the host applies on exit. |
| Dispatch work | BACKLOG / `task` | Tab/shift-tab changes lens, typing filters, Enter opens the full task view; `d` there selects an agent. In-flight work is continued or its holder identified. |
| Close stale backlog rows | REFRESH | Runs the project's refresh command, when configured. On the built-in backlog, the manual audit records its findings. Pick closable (IN_REVIEW, every AC done) and unblockable (untyped BLOCKED, every dependency DONE and no blocked reason waiting on anything else) rows, confirm once, and it applies them on `chore/refresh-<YYYY-MM-DD>` and lands one backlog-only close-out PR. With `--propose`, an advisory proposal step offers drafted summaries, criteria and edges to accept one by one. |
| Inspect historical programs and batch runs | `wt chain --browse` | Programs are retired from Ops; historical **Program status** and **Run history** remain inspectable from the CLI. Use **DRAIN** / `orbit drain` for a set of tasks, with the project’s own `drain.grant`. |
| Inspect PR flow | MERGE QUEUE | The project's advisory, queue and lock; Enter opens the live view. |
| Inspect account limits | TOKENS | Read model and GitHub budgets; Enter opens the live provider view. |
| Inspect backlog holds | UNBLOCK | Read the ranked queue, preview a dry run, or start /unblock. |
| Inspect machine load | LOAD | Read memory, CPU, GPU and process headroom; Enter opens the live machine view. |
| Recover an unlanded task | NOT LANDED / `wt stranded` | `r` resumes selected work; BACKLOG's stranded rows use `ctrl-o`. No push or merge is authorized by resuming. |
| Switch yolo mode | YOLO / `orbit yolo on\|off` | The row reads `🔥  YOLO · on · unrestricted · migration policy: <policy>` or `· off`. Enter switches it off at once, or on after a typed `y`. Reads `· not allowed here` until the repository allows yolo (`yolo` in `.orbit/config.json`). |
| Use the shell / inspect past actions | TERMINAL or Esc / `a` | Exit the menu, or open activity by project and inspect the full retained output of an action. Type `ops` to return. |

The Codex task picker (`wt`) and Ops BACKLOG both supply the complete dispatch brief, including the task's
criteria and continuation instructions. The current-shell picker pretypes that command for you to submit.
Opening an ordinary worktree still pretypes only the agent command. `wt --help`, `task --help` and
`orbit help <family>` work without an adopted project and never start a lifecycle action.

Unavailable menu destinations are hidden; `u` reveals the missing config keys. Section keys keep their
meaning even when rows are absent. Arrows reach every action. Enter/Esc/q/left return from
viewers; WORKTREES offers agent navigation and resume, plus cleanup with `c` after a fresh eligibility check.

To finish work, have its agent follow the repository's PR and approval rules. A neutral **idle** or **exited**
tab describes a session, not a completed task. **Interrupted** is distinct from failure; **waiting** needs your
attention. A mint retains **not landed** until its task lands. Inspect the task and PR before cleanup, and run
`wt clean -n` first. Cleanup uses the existing ownership/merge checks, independently of these display labels.

Actions have completed, cancelled, not-performed or failed outcomes. A refused dispatch is neutral, not a green
check. One refused after it cut a new task worktree removes it, and the branch it created, while both are untouched,
so the next dispatch starts clean; a worktree that was already there, or has changes or commits, stays. Success, cancellation and not-performed return to the menu at once, with the result on the header's second
line (`✓ PULL main · pulled 2 commit(s) · 1s · 12:04   a: history`); failures wait for a key. Progress lines show
phases, item counts and elapsed time. Activity (`a`) defaults to the current project; `a` inside it shows all
projects, `p` selects the current project, and ctrl-r refreshes all records. Select a row to read its output.
New records include project, checkout and action identity; legacy records appear as unknown project in the all
scope. The log remains bounded to its newest 1–2 MB. Incomplete or partially retained records say so; no action
is replayed by viewing it. `OPS_ACTIVITY_LOG` still overrides the location.

## Recovery

Start with a read-only diagnosis. Follow [AGENTS.md](../AGENTS.md) for changes to Orbit itself; a guard's refusal
is a reason to stop and report, never permission to retry through another tool.

| Symptom | Diagnose | Next step |
|---|---|---|
| Bootstrap `platform` or `source` failure | Read its one-line reason. Bootstrap supports macOS and has no default clone URL. | Use a Mac; set `ORBIT_BOOTSTRAP_REPO` in the streamed line or run `sh bootstrap.sh` in a checkout with an `origin`. |
| Bootstrap raw URL, `clone` or `fetch` fails | Check the URL, network and repository access. | For a private GitHub repository use `gh auth login` and `gh auth setup-git` (or configured SSH access) before cloning. Plain `curl` needs separate raw-download authentication; an already-cloned copy avoids that download. |
| Bootstrap `homebrew`, `node` or `git` failure | Read the failed tool's output above the `FAIL` line. | Complete Homebrew's password/command-line-tools prompts, or correct its reported error. Follow its `brew shellenv` instructions if PATH is missing tools, then rerun bootstrap. |
| Bootstrap `copy` refusal | Read the registered installed path or registration-read error. | Stop. Use that installed copy; resolve unreadable registration through the [recovery rules](../AGENTS.md#when-something-goes-wrong). A preview with `--check` does not authorize a dev-copy install. |
| Bootstrap `checkout` failure | Inspect the named destination's `git status -sb`, `git remote -v` and tracking branch. | Preserve local changes/commits and resolve them before retrying. For a wrong source or occupied non-checkout destination, choose the intended source or a different absolute `ORBIT_HOME`; bootstrap never resets or overwrites it. |
| Bootstrap `install` failure, or exit 2/3 | Read `install.sh`'s output; bootstrap preserves its manual steps and exit 3. | Use the install recovery rows below. `--check` never fetches and can only compare local refs. After completing manual steps, run `exec zsh`, then `ops`. |
| Install says `would` / exit 2 | Run the installed copy's `install.sh --check` and read its lines. | Apply installation from that copy when ready. A dev copy is for development, not installation. |
| Install says `manual` or `todo` / exit 3 | Read the named login, permission or config step. | Complete that step, then rerun `--check`. An unparseable Codex notify line needs a manual edit preserving any existing notifier; `lib/orbit.mjs` deliberately leaves it alone. |
| Install says `FAIL` / exit 1 | Read that step's output; `ok` means current and `set` means changed. | Correct the reported cause and rerun the check; do not assume the later steps succeeded. |
| Launch-checkout warning / dispatch says stale | `git status -sb` in the named main checkout; `orbit config get base`. | Use project PULL when clean and on its base. Otherwise preserve local work and resolve the checkout state first. |
| Existing-worktree launch notice | Read the named branch, lock and task assignment; `git worktree list`. | Continue only if the task explicitly assigns that worktree; otherwise create a separate worktree under the project rules. |
| Installed-copy refusal | `node plugin/lib/installed.mjs where .` in the Orbit checkout. | Work on a branch in a dev copy. [Orbit recovery rules](../AGENTS.md#when-something-goes-wrong) govern exceptional recovery. |
| Memory index/inbox write refused | `orbit memory dir`, then `orbit memory lint`. | Write the topic file and queue its row through `orbit memory inbox-add`; see [the memory loop](MEMORY.md). Only the operator swaps a proposal. |
| Memory lint says consolidation is due | Ops MEMORY → review, or `orbit memory lint --strict`. | Consolidate if no proposal waits; otherwise review it and decide whether to swap. |
| A task is not landed | NOT LANDED shows its worktree, branch and PR. | Resume it with `r`; obtain landing consent in that session. |
| Batch needs you | PROGRAMS → Run history; `orbit chain run status <run>` for next-action detail. | Visit the supervisor's session. To stop at a unit boundary, create the run's `STOP` file; see [batch execution](BATCH.md#starting-a-run). |
| Session roll-up is empty | `orbit sessions --since 7d`. | This reads the silent Stop-hook/notification log, not Ops activity. Codex sessions report cumulative tokens from their exact thread's rollout, never dollars; no-usage means none of the session's lines has token counts (for example, a missing rollout or one without counts). Check session logging separately from action history. |

`orbit update` refreshes the installed Orbit tools and plugin; project PULL only advances that project's main
checkout. New Claude sessions load the refreshed plugin. Configuration belongs in [CONFIG.md](CONFIG.md),
project-specific code contracts in [ADAPTER.md](ADAPTER.md), and memory's operator-only swap in [MEMORY.md](MEMORY.md).

## How it loads and updates

Orbit's block in `~/.zshrc` (install.sh writes it) exports `ORBIT_HOME`, puts `$ORBIT_HOME/bin` on `PATH` and
sources the Ops layer:

```zsh
[[ -f $ORBIT_HOME/ops/agents.zsh ]] && source "$ORBIT_HOME/ops/agents.zsh"
```

`ops` and `wt` re-source it every time they run, and load the project's config again when the shell is in
another adopted repository. The Ops pane picks up an update on its next menu loop, even when the project's
config hasn't changed. The Morse split opens when `ops` starts. To open it after an update enables it, press
Esc and run `ops` again in the same pane. This keeps the pane's Agent Deck role. Keep each project's main
checkout on its base branch.

Change the Ops files in a clone of Orbit like any other code, through a pull request. Never edit
`$ORBIT_HOME/ops/` in place.

**Automatic UPDATE.** A machine opts in to automatic update with `orbit maintain auto-update on`.
The tick uses the newest eligible tag, even on a checkout configured to follow main for manual updates.
After activation it sends a desktop notification with the previous and installed versions and the new
bullets from CHANGELOG.md. A failed health check reports the rollback outcome. A block lasting more
than 24 hours sends a notice naming the reason and any freeze holder. Delivery uses macOS Notification
Center or Linux `notify-send` when available. Delivery failure leaves the update result intact.
Use `orbit maintain auto-update off` to opt out while keeping enrolled projects' automatic PULL.

**Unattended update and recovery.** `orbit update` serialises activation with other updates and with run
starts. The machine-wide gate is `~/.local/state/orbit/update/activation.lock`, independent of a project's
`ORBIT_STATE_DIR`. The launch commands preload `lib/activation-entry.mjs` with Node’s `--import` before linking the runtime;
internal callers executing a Node start entry directly must do the same. Starts hold it through publication; nested launcher children inherit its token only while
the parent still owns the gate. Long-running work does not hold this gate for its whole life. A press still
updates and names registered runs, programs, dispatches and drains that are live or not confirmed ended;
these notices do not refuse an update. `--automatic` reads update freezes **inside this gate**, before activation;
setting an update-scope freeze also takes this gate. Run-lifetime freeze callers must hold it through registration
and run publication. A standalone check followed by acquiring the gate is not safe. `--rollback` is explicit
recovery and does not accept `--automatic`.

`journal.json` in the same folder records the checkout, recovery target and phase before each operation,
then marks that operation finished: prepared, checkout, tools, dependencies, plugin, Codex AGENTS, input theme, adopters, health,
and complete. Rollback has its own checkout, dependencies, health and rolled-back phases. Journal replacements
are atomic and flushed to disk. `last-good.json` keeps the last healthy checkout and its predecessor; the first
update seeds it from the initially installed checkout. An unchanged update preserves the predecessor.

**Third-party tool upgrades.** Between `checkout` and `dependencies`, `orbit update` runs the `tools` phase
([TOOLS.md](TOOLS.md)) to upgrade Orbit-managed harnesses (`claude`, `codex`, `agy`), runtimes (`node`, `python`),
and CLIs (`supabase`, `gh`, `fzf`, `ripgrep`, `shellcheck`, `libpq`, `npm-globals`) via their detected package
manager, skipping any version in `tools.json` `blocked` and never disrupting a running Ghostty window. Pass
`--no-tools` or `ORBIT_TOOLS=off` to opt out, or `--all-brew` to expand Homebrew upgrades to non-Orbit formulae.
A transient tool failure warns without rolling back a healthy Orbit checkout. If `node` changes major version,
the `dependencies` phase forces `npm ci` before fresh-process health checks run.

After activation, health checks start fresh processes for `orbit version`, `orbit config projects` and the
`orbit chain run` usage handler (including its runtime dependencies). These are local commands, with no provider
request or run launch. A failure returns a failing update status and automatically attempts to restore last-good.
Any earlier failed update phase also attempts that recovery. A failed rollback leaves its phase recorded and
new starts blocked. A missing Claude executable remains a manual step, and project backlog lint stays advisory.

Run **`orbit update --rollback`** from the installed copy to restore the predecessor (or the journal's recovery
target after interruption). It restores the tracked checkout with `git reset --keep`, reinstalls dependencies
with `npm ci` from that checkout's lockfile, and repeats the health checks. Without a lockfile it removes
`node_modules`. It does not restore untracked files, an already refreshed Claude plugin, Codex's global AGENTS.md,
client themes, terminal palettes, project/adopter files, auto-mode settings, diagrams schedules, hygiene settings or Agent Deck. Those effects may
already have reached the machine; the report says so. This is a one-step recovery, not a rollback history or a
version pin: a later update can select the same eligible version again. Revert or revoke a broken release before
resuming automatic updates.

A killed writer's lock is **never stolen**, even if its PID is gone: a child `git`, `npm` or plugin process may
still be writing. The next update reports the lock path and interrupted phase and exits unsuccessfully;
a busy live gate waits up to two minutes before reporting. The operator must inspect the owner record and its
children, finish or terminate them, and only then remove the abandoned `activation.lock` directory and run
`orbit update --rollback`. An unfinished journal also refuses ordinary updates and starts after a lock is removed.
Neither age nor a missing PID alone authorises cleanup. Local tracked edits and local commits remain refusals,
including for rollback. `--check` (also with `--rollback`) reads the recovery notice and preview without taking
a lock, fetching, installing dependencies or writing state.

**`orbit update` runs the machine hygiene step** (`lib/hygiene.mjs`), as `orbit adopt`, `orbit adopt --all` and
install.sh's projects step do. For each adopted project it keeps Time Machine (`tmutil addexclusion`) and
Spotlight (a `.metadata_never_index` file, best effort) out of the project's worktrees folder (`paths.worktrees`),
`<main>/.claude/worktrees` and `~/.cache/wt-trash`, and sets `maintenance.auto false` and `gc.auto 0` in its main
checkout's git config; the Time Machine and Spotlight actions are macOS only (elsewhere their lines read `not
macOS`). Each action is one line: `ok` (already so), `set`, `would` under `--check`, or `FAIL` naming the folder.
A second run reports every action `ok` (advisory `note` lines can repeat). The first run's `tmutil addexclusion` calls can take ten seconds or more
each on a busy Mac. Then, on macOS, a `note` line prints the checklist of what Orbit cannot do or check for you,
which leaves the exit code 0:

```text
  note    checklist     what Orbit cannot do or check for you:
      1. System Settings > Spotlight > Search Privacy: add ~/<project>-wt, ~/<project>/.claude/worktrees, ~/.cache/wt-trash (Spotlight may ignore their .metadata_never_index)
      2. If orbit load check warns fseventsd-wedged, reboot: sudo killall fseventsd and sudo launchctl kickstart -k system/com.apple.fseventsd both fail under System Integrity Protection
```

On every platform, when watchman is on PATH, the step also prints one advisory `note` per main checkout
with real git worktrees in an unignored folder inside it (`<main>/.claude/worktrees` or an internal
`paths.worktrees`). It names the folders to add to the root `.watchmanconfig`'s `ignore_dirs`; an ancestor
such as `.claude` covers its descendants too. Empty folders, marker files, non-worktree entries and external
worktree folders do not trigger it. Unreadable or malformed config is reported in the note. The note leaves
the exit code unchanged, including under `--check`.

Run the project's test clients with watchman off for hermetic tests: a client run from an ignored nested
worktree can see no files. After editing `ignore_dirs`, run `watchman watch-del <main>` and re-add the watch
through your client, since watchman reads the config only when a watch starts. Orbit only checks executable
presence and reads config; it never invokes watchman or writes `.watchmanconfig`. Silence is not proof that
a running daemon has reloaded the exclusions. See WORKTREES for the clean-up guidance.

`--no-hygiene` skips the step with one line (`orbit update --no-hygiene`, `orbit adopt --no-hygiene`,
`./install.sh --no-hygiene`). WORKTREES says why the step exists.

`orbit deck` compiles `~/Applications/Agent Deck.app` for the default project (install.sh and `orbit adopt` run
it when the project, the script or Orbit's mark changed). After osacompile it copies `assets/mark.icns` over the
applet's `Contents/Resources/applet.icns` and removes osacompile's asset catalog (`Assets.car` and the plist's
`CFBundleIconName`), which macOS would show instead; it then signs the applet ad hoc again (`ORBIT_CODESIGN`, else
`codesign`), since the changed bundle breaks osacompile's seal and macOS's Automation permission keys on the
signature. Where the mark was not built, the deck keeps the generic applet icon and the deck line says the icon
was not applied. `orbit deck --open` then opens the app (`ORBIT_OPENER`, else
`open`).

## The menu

`ops` (the ⌘1 pane of Agent Deck) is where you start every piece of agent work, so it is built to
cost no attention between actions.

## Grouped Ops menu

| Key | Section | Actions in order |
|---|---|---|
| 1 | HOME | Permanent project home base (what needs you, backlog, agents, systems), selected on a fresh Ops open |
| — | FOR YOU | Attention rows below HOME; omitted when empty |
| 2 | WORK | PM, BACKLOG, SEEDLING, EINSTEIN, ARISTOTLE, BUGBASH, DRAIN, UNBLOCK |
| 3 | MAINTAIN | PULL, WORKTREES, MERGE QUEUE, REFRESH, DIAGRAMS, conditional NOT LANDED, UPDATE and ROLL BACK |
| 4 | CONFIG | TOKENS, LOAD, KEEP AWAKE, TERMINAL, YOLO |

Press `1` to select HOME without running an action; Enter on HOME keeps the overview
open in Ops. Keys `2`–`4` move to WORK, MAINTAIN and CONFIG's first available action,
then Enter runs it. There are no per-action number shortcuts.
Arrows skip dividers and blank spacers. Enter and double-click cannot run a divider,
including after Home/End, mouse selection or a reload. The cursor follows the hidden
ID across refreshes; a removed row moves to the next valid row or WORK's first row.
Esc returns to TERMINAL. `a` opens activity; `u` shows or hides unavailable rows,
whose previews name missing configuration. Those rows cannot execute.

NOT LANDED appears only for stranded tasks; UPDATE only when the installed Orbit
copy is behind; ROLL BACK only when an eligible version older than the installed copy's is known. YOLO appears after its cached status is read, including where it is
not allowed. Existing project capability guards still apply.

The centred wordmark has no checkout subtitle. PULL carries the configured base,
origin/base counts and home-relative checkout path. Dividers use bold info (FOR YOU
warn), border-coloured rules and accent digits. A whole blank spacer precedes later
dividers only when the list has room. LOAD uses 💻 and EINSTEIN 🔬; labels align by
terminal cell width. The loader shows the spinner and elapsed time without filler.

The full footer is `↑↓ move · enter run · 1-4 section · ? keys & glossary · a activity · esc terminal`.
Help stays while optional rightmost hints drop, shortening to `? help`, then `?`.

**Interaction budgets** (operator decisions of 2026-10-27, measured by `tests/ops-latency.test.mjs` as the median
of at least 20 runs on an idle machine; the numbers and causes are in
[research/ops-latency.md](research/ops-latency.md)):

| Path | Budget | How it is met |
|---|---|---|
| Cursor move (↑↓, Home, End, a section digit landing on a divider) | no node start; the handler under 25 ms | fzf's `focus` binding runs `ops_view.sh focus`, sh and awk over the displayed snapshot (8 ms); the node navigation stays for enter and a reload that left a row to restore |
| A reload (the PULL flash, a redrawn count) | no node when every row id survives | `ops_view.sh restore` takes the focus path unless `menu.restore` names a row; the tick's `prepare_reload` compares the ids first |
| PULL and UPDATE freshness | PULL from the local refs and UPDATE from the installed-copy cache at open, before any fetch; a fresh fetch on the menu within its own time plus one second | `_ops_update_cached` reads `installed.mjs behind --cached` as the cache opens; the builder's `_ops_remote_collect` runs the installed-copy refresh beside the project fetch and publishes after each |

fzf holds the input while a `transform` runs, so anything bound to `focus` is paid on every arrow key: a node start
there is 60–100 ms before the cursor moves.

## Keys and glossary

Press `?` in Ops or the BACKLOG list to open **keys & glossary**. Ops selects the
current action's term; BACKLOG starts on BACKLOG. The **KEYS** lens lists shipped
navigation and action keys; **GLOSSARY** explains all 31 reviewed Orbit terms.
Type at the `find` prompt to filter the active lens. Tab switches lenses with the
same query. In help, `?` is searchable text; no letter runs an action. Enter leaves
help open. Escape returns to the caller's lens, query and selected row.

The half-width preview gives the selected term, its semantic location and full
explanation from `docs/GLOSSARY.json`. KEYS derives section numbers from the current
menu metadata and includes conditional NOT LANDED and UPDATE; ARISTOTLE is the
`orbit aristotle` command (docs/ARISTOTLE.md) and has no menu row yet. BACKLOG's Enter opens the full task view;
`d` there dispatches or continues it, and `o` opens its file.

The footer is `↑↓ move · type to filter · tab keys/glossary · esc back`. Ops and
BACKLOG retain their help hint at narrow widths, down to a single `?`. Rows and
preview text fit terminal cells, and NO_COLOR produces the same readable text.
Calling `_ops_help` from a sourced shell without terminal output prints keys and
glossary details without starting fzf. Help reads static data and writes only its
temporary picker cache outside the repository, removed on return.

**y copy: a row's value without selecting it.** `y` puts the selected row's main value on the clipboard through
OSC 52 (docs/STYLE.md, "Copy"); nothing is selected with the mouse and nothing is written. What each view copies:

| View | Key | Copies |
|---|---|---|
| Ops menu, a FOR YOU Morse question row | `y` | the question's text (each item's question, one per line), while the snapshot is fresh |
| Ops menu, a row with a `p` command | `y` | that command (below) |
| BACKLOG list | `ctrl-y` (a chord: the list filters on typed text) | the task id |
| Morse console, MESSAGES (`v`) | `y` | the selected exchange's body |

Every copy ends in the copy toast (`✓ copied T-MW1Q`), shown ahead of the footer's hints in a picker and above the
hints in the console. A credential-shaped value (one the activity log would redact) is refused with `✗ not copied: it
looks like a credential`, and with no terminal to write through nothing is copied. Spec: "y copies the row value and
refuses a secret" in `tests/ops-ui.test.mjs`.

**p pretype: a row's command at the prompt.** Where a view tells you to run a command by hand, `p` leaves the menu
and places it on the next prompt with `print -z`, to read, edit and submit; nothing is run and nothing reaches the
shell history. Each command is built from Orbit's own row ids and ids that match its id pattern (`ops/pretype.mjs`
`ID`), never from a task's, worker's or agent's text, so a ticket that does not match gives no command. The footer
shows `p pretype` only on a row that has one, and `y` copies the same command:

| Row | `p` places |
|---|---|
| NOT LANDED | `wt stranded` |
| MORSE | `orbit morse status`; in its actions, `p` on status, grant, run or stop places that command (`orbit morse grant project-lead`, `orbit morse run`, `orbit morse stop`), as Enter does |
| a FOR YOU Morse transfer | `orbit morse transfer abort <ticket>` |
| WORKTREES, while exactly one Morse transfer waits | `orbit morse transfer abort <ticket>` |

UNBLOCK has none (its questions are answered inside `/unblock`, which `u` opens), nor has MERGE QUEUE (its fix is the
project's own merge-status text, not Orbit's). The table is built when the menu opens, so a FOR YOU row that arrives
later takes `p` at once but shows its hint from the next open. Spec: "p pretypes the row command and runs nothing" and
"p places the command on the prompt with print -z and runs nothing (zsh)" in `tests/ops-ui.test.mjs`.

**Every key and click the click-instead-of-type work added** (EN-MWLIA1RY0EYM). One rule holds for all of them: a
single click or key only selects or focuses, and anything that writes a record or starts an agent needs a second act
(Enter, a double-click, or the confirm on a review screen).

| Key or click | Where | What it does | Task |
|---|---|---|---|
| `1`–`9`, Tab, click, double-click | Morse's answer picker (FOR YOU, the MORSE panel, the console) | a number picks that option, Tab moves, a click selects; a double-click opens the review, which still saves | EN-MWLIA1WUPNIL |
| Cmd+click | an id, pull request or path a view draws on a terminal | opens its OSC 8 link (docs/STYLE.md, "Links") | EN-MWLIA2KXVLJT |
| the command palette (Cmd+Shift+P) | Ghostty | `Orbit: Ops (HOME)`, `Orbit: Claude`, `Orbit: WORKTREES`, `Orbit: focus the other split`: navigation only | EN-MWLIA2V7WNKH |
| a click on a desktop notification | a Morse question that waits for you | focuses the Ops pane, where FOR YOU and the console are | EN-MWLIA2G5GUJL |
| Tab or a click, `ctrl-a`, `ctrl-d` | BACKLOG's Ready lens | mark a task, mark all; `ctrl-d` opens one review that dispatches the marked tasks | EN-MWLIA25VT8YS |
| a click on a footer hint | every Ops picker | does what the hint's key does; a hint with no key does nothing | EN-MWLIA2Q0FPIM |
| a click on a lens name | BACKLOG's lens bar | goes to that lens | EN-MWLIA2Q0FPIM |
| `y` (`ctrl-y` in BACKLOG) | the Ops menu, BACKLOG, the console's MESSAGES | copies the row's value through OSC 52 (below) | EN-MWLIA2ZWJSCA |
| ctrl+` | any app | pulls the quick terminal down on the Morse console | EN-MWLIA2AQF8G2 |
| `p` | an Ops row with a hand-run command | places it at the prompt; nothing runs (below) | EN-MWLIA34E7PDU |
| Mint it, Edit first, Discard | the retired Morse answer picker | historically opened a prefilled mint interview or discarded the proposal (docs/MORSE.md) | EN-MWLIA21BRM31 |

**Clicking a hint or a lens name.** Every Ops picker's footer hints are clickable (`ops_fzf` binds fzf's
`click-footer`). A click on a hint's word does what its key does: `ops/fzf_click.sh` finds the hint's key and fzf runs
`trigger(<key>)`, the key's own binding, so a hint that writes or launches (`enter run`, `ctrl-d dispatch`) opens
exactly the review its key opens. A hint that only describes (`↑↓ move`, `type to filter`) does nothing when
clicked, nor does a click between hints. In BACKLOG, a click on a lens name in the lens bar (`ready`, `for me`, `in
flight`, `blocked`, `map`, `all`) goes to that lens through the same transform tab uses (`ops_view.sh lens-at`, sh
with no node); a click anywhere else in the header does nothing. Spec: "a clicked hint does what its key does" in
`tests/ops-ui.test.mjs`, which clicks real fzf over a pseudo-terminal with SGR mouse reports.

`tests/ops-help.test.mjs` covers action ownership, separate lens filtering, quoted
queries and printable `?`, initial focus, real-fzf lens switches, Escape round trips
from Ops and BACKLOG, tiny widths, NO_COLOR, the nonterminal path and unchanged
fixture trees. `tests/operator-docs.test.mjs` checks the glossary schema, unique
terms, action coverage and the documented Enter-open / d-dispatch contract.

### Grouped menu implementation

`ops_view.sh rows` consumes optional `<cache>/for_you.rows` as opaque, already
formatted tab-separated ID/label rows. `for_you.mjs` owns dynamic IDs and width;
the shell view collects no attention data. The builder also publishes `pane.<key>`
for each attention row and `unavailable.<key>` beside BACKLOG, WORKTREES and MEMORY's
cached panes. `ops_view.sh pane` reads these files without node; source expiry and
recovery are published by the worker. The shared menu publisher wraps PROGRAMS
once per changed builder draw, under its existing request lock. PROGRAMS reads these lines
through `program_viewport.zsh`: focus takes no flock and starts no node, and its
scroll keys update only the temporary viewport state. Separator IDs are `__sep_for_you__`,
`__sep_work__`, `__sep_maintain__`, `__sep_config__`. `menu_sections.mjs` computes
section membership and navigation from fixtures or fzf's current `{*f}` snapshot;
transforms emit only fixed verbs and numeric positions, never label text.
`--track --id-nth=1` retains selection by ID. The final shell dispatch also rejects
separator/spacer IDs.

Behaviour tests: `tests/ops-menu-sections.test.mjs` covers pure grouping/navigation,
empty attention, availability, boundary/consecutive dividers, no writes, colours,
40/60/80-column fitting and help fallback. `tests/ops-ui.test.mjs` covers source
wiring and real zsh/fzf PTY navigation, activation guards and reloads.

**Startup budget.** Opening an idle fixture main checkout starts at most **25 Node and 25 Git processes
in ten seconds**, with every `pane.<key>` ready in that window (`tests/ops-ui.test.mjs`, **process starts**).
The test wraps both executables and prints totals, per-second counts and counts by script. Rows are drawn
immediately from local state. The builder serializes its fixed panes beside the local and remote collectors;
the first chain, queue, tokens, load and Einstein reads start at 0.1-second offsets, all within half a second.
Their existing polling intervals remain 3, 2, 10, 10 and 1 seconds respectively (Einstein renders every five
seconds while live). LOAD retains its own watcher so account requests cannot delay machine readings.

`menu_state.mjs` stays alive for the open menu. Under the existing menu lock it publishes attention and groups
both row frames, sharing one process across the builder and watchers. An unchanged row-input snapshot renews
attention freshness without regrouping or incrementing the menu generation. Git counts are read together and reused
until HEAD, its branch, the remote ref or packed refs change. Attention publication writes its next expiry;
the builder checks that deadline with shell arithmetic each second. `menu_programs.mjs` keeps chain and program
reads in one process, publishing only changed panel bytes and counts. Its cached account/headroom sample runs
no faster than every ten seconds. The opaque project merge-status command retains its two-second cadence;
Orbit cannot infer that adapter's inputs. Local collection remains every ten seconds and remote fetch every
sixty. Closing the menu ends both shared readers with the existing process-tree teardown.

**Fitting the list.** fzf cuts a row or the footer wider than the list with `··`, so the menu builds both for the
list's width (`_ops_list_width`: the inside of the frame less the preview's 62% and the pointer and marker columns,
about 78 columns in a 210-column terminal). BACKLOG's counts shorten (`3 waiting` for `3 waiting on you`), then
drop from the right a part at a time; UPDATE's note shortens to `update refused; see AGENTS.md`, then `refused`;
the footer's key help (`ops_view.sh keys`) drops keys from the right, keeping `enter run`.

**The flashing PULL row.** PULL moves the project's main checkout; UPDATE (`orbit update`) moves the installed
Orbit tools and refreshes the Claude plugin. A project can be current while Orbit itself is behind.
PULL <base> leads MAINTAIN because a stale main checkout means stale work
(background sessions cut their worktrees there and hooks load from it, a stale launch checkout). While the main
checkout is behind `origin/<base>` with no local commits, the row shows the count
(`⬇  PULL <base> · 3 behind origin/<base> · ~/checkout`) and flashes: fzf's `every(0.6)` tick (`ops_view.sh tick`) reloads the
list from two prepared frames, lit (reverse video) and unlit, with the cursor kept on its row. A reload
re-runs the preview, so the tick only reloads while there is something to flash or new rows to show.
While the menu stays open its background job fetches `origin/<base>` every 60 seconds
(`_OPS_RECHECK`; the tab badge's own loop runs every 300) and redraws the rows, so a merge that lands
while the menu sits there starts the flash, and pulling stops it: up to date, the row goes quiet
(`PULL <base> · up to date with origin/<base>`). A checkout with local commits shows the static amber warning instead, never
a flash, since it cannot fast-forward. PULL itself checks for local changes and a stale git lock,
fetches, and fast-forwards only.

**The YOLO row.** The yolo toggle for this repository on this machine, from `orbit yolo status --json` when the menu
opens: `🔥  YOLO · on · unrestricted · migration policy: <policy>` in reverse amber (in CONFIG), or
`🔥  YOLO · off: agents ask before they land`. Enter on `on` runs `orbit yolo off`; on `off` it shows what yolo
allows and switches it on only after a typed `y` (`orbit yolo on`). Where the repository does not allow yolo (no
`yolo` block in `.orbit/config.json`, docs/CONFIG.md) the row still shows, as `🔥  YOLO · not allowed here`, and its
pane and Enter say how to allow it.

**The UPDATE Orbit row.** Every project's menu shows `⬆  UPDATE Orbit · N behind` when the machine's installed
Orbit copy is behind the newest eligible version (origin's default branch, with `update.follow: main`). It follows NOT
LANDED in MAINTAIN. Its pane names the installed checkout, lists up to 30 incoming commits, and explains that Enter runs
`orbit update`.
If tracked files have changes or the checkout has local commits, the row says update would refuse; the pane points
to AGENTS.md's "The installed copy has changes" recovery steps. The operator must preserve that work first.
Untracked files alone are ignored, matching `orbit update`'s existing rule. Current and unknown states hide the row.
A version is eligible as soon as CI tags it, so the row appears at the first check after the tag.

**The ROLL BACK Orbit row.** `⬇  ROLL BACK Orbit · to <version>` follows UPDATE when the same check found an eligible
version older than the installed copy's HEAD: the newest such version (`orbit version target --json` names it
`previous`). Enter says what it will do and asks `Roll back to <version>? [y/N]`; only a typed `y` runs
`orbit update --to <version>`. The row hides while update would refuse, while the state is unknown, and where no
earlier eligible version exists. After a rollback the UPDATE row shows the way forward again.

The background builder shares `plugin/lib/installed.mjs behind` with session start and `orbit update --check`.
It caches successful checks and failures for 15 minutes under `$XDG_CACHE_HOME/orbit` (default `~/.cache/orbit`),
keyed by the registered installed checkout. Concurrent refreshers share a lease. Remote discovery and fetch each
have a five-second timeout; offline, missing origin and fetch errors mean unknown, never a stale behind count.
Opening the menu and rendering its rows never wait for a fetch. Session start reads only the fresh cached result
and starts a detached refresh if needed; a cold-cache session is silent until a later session can read the result.
The warning tells the agent to ask the operator to run `orbit update`, never to run it itself.
`orbit update --check` reads the same fresh remote snapshot, checks local divergence without a fetch, and reports
the behind count or `ok pull up to date`. Without a fresh successful check it reports unknown and suggests opening
an Ops menu to refresh. It writes nothing and never silently treats an unknown status as current.

**Orbit's versions.** A version names one commit on `main`, as `YYYY.MM.DD-N`: the UTC date CI tagged it and that
date's counter. `orbit version` prints the checkout's version and commit, or `untagged` and the commit when no
version sits exactly on it. `.github/workflows/version.yml` runs after a scheduled or requested test run on `main`
finishes, hourly, and tags the commit only when that run's `ci-ok` and all three `test-macos-full` shards (or a
legacy single `test-macos-full` job) passed and the commit's
own push run passed `ci-ok`. A push run's Darwin subset (`MACOS_ON_LANDING` in `test.yml`) is no proof for a version tag, so a Darwin defect outside that list cannot reach a
machine. When the full suite was skipped because an earlier scheduled or requested run passed all three shards on the same commit,
the cut reads that earlier run's macOS shard jobs and its own `ci-ok`, recording that run in the tag. A
commit a newer version already contains gets none either, so versions follow `main`'s order even when a slow run ends
last. The workflow is separate from the test workflow so that a failed tag never reads as a red `main`.

GitHub delays and drops scheduled runs, so `.github/workflows/full-run-watch.yml` ticks hourly and after every
finished `main` push run (`ops/full_run_watch.mjs`). When a slot is twenty minutes old (`FULL_RUN_GRACE_MS`), `main`'s head
has no version, no full run is queued or going, none is green on the head and none has started since the slot, it
requests one full run on `main` and says why in its summary. Any full run started after the slot serves it, a red one
included, so the watch requests at most one run per slot. When the last full run failed, the tick's `no version`
warning, `orbit status` in an Orbit checkout and `node ops/full_run_watch.mjs report` name the run and each failing test
by file and line, and mark a test flaky when another full run passed on the same commit, or an earlier green one
passed it with the test file unchanged since.

The watch also recovers an untagged tip after macOS passed. If the push gate failed only because test jobs were
`cancelled` or `timed_out`, it requests `gh run rerun <id> --failed` once; a test failure gets no automatic retry.
If macOS finished before Linux, the cut says the push run has not finished. Once Linux passes, the watch repeats
the matching version workflow once, without running either suite again. The version workflow's run title names
its triggering full run. GitHub's `run_attempt` is the durable retry record: an attempt above one, an unknown
attempt or a run still going gets no retry. Each request and observed attempt appears in the watch summary.
The watch rechecks the tip and evidence before requesting; moved or tagged tips get nothing. `orbit status` and
`report` name a waiting or failed push run, its commit and unsuccessful jobs, including after an exhausted retry.
Unreadable GitHub evidence fails closed. Repository operators can disable `full-run-watch.yml` to stop automatic
recovery and request the runs manually.

`orbit version eligible <version> [--json]` says whether a machine may move to a version (`lib/versions.mjs` decides,
and exit 1 means no, with every reason). A version is eligible when all three hold, from the moment CI tags it:

- **Checks green:** its annotated tag holds CI's evidence for that commit, and the commit is on `main`.
- **Not revoked:** origin has no `revoked/<version>` tag.
- **Not reverted:** no commit on `main` after it says `This reverts commit <sha>` of it or of a commit it contains.
  That judges every version holding the reverted commit, not only the one that introduced it.

A fact that cannot be read means not eligible: origin out of reach, a tag with no evidence. A version origin has no
tag for is not eligible either, and says so.

**What eligibility does not prove.** Green checks say only what the suite covers. An eligible version has no known
mark against it; that is not the same as being safe. There is no wait after the tag: a wait runs nothing and
watches no machine, so it would only delay a tested fix. When a version turns out bad, revoke it and roll back
(below).

**Revoking.** `orbit version revoke <version> [--reason <text>]` is the operator's recorded act. It pushes an
annotated `revoked/<version>` tag, so the tagger, time and reason are recorded and every machine reads it at its next
fetch. It refuses an unknown version and records nothing when origin cannot take the push; revoking a revoked
version says so and changes nothing. A revocation is not undone by a command: deleting the tag is a deliberate
step in git, and a machine that fetched it keeps its copy. Revoking takes no code back: to fix `main`, revert through a
pull request as AGENTS.md says.

**Who can make these tags.** Nothing yet restricts them: anyone with write access to the repository can push a
tag that looks like CI's, so the evidence is CI's word only as long as people keep to this rule. Restricting them
takes a tag ruleset, whose bypass list cannot name the workflow's default token, so it needs a GitHub App or token
the operator provides.

**What `orbit update` does with them.** It fetches, takes the newest eligible version (`orbit version target`) and
fast-forwards the installed copy to it, never past it and never back: a copy already past that version stays, and says
so. With none eligible, or none at all, the copy stays put, the step says why and the rest of the update runs; an origin
it cannot read fails the step. `--check` prints the target from the cached reading, as the UPDATE row does, and neither
fetches. The session notice and the row count commits to that version, not to `main`. `update.follow: main`
(docs/CONFIG.md) makes a manual update follow `main`'s head. `install.sh` and `bootstrap.sh` still start a machine on `main`'s head,
which update then leaves where it is until a version passes it.

**Rolling back.** `orbit update --to <version>` moves the installed copy to exactly that version when it is eligible,
an older one too: it judges the version as `orbit version eligible` does, moves the checkout there (backwards with
`git reset --keep`, so nothing local is lost), runs `npm ci` when the lock file changed and refreshes the plugin, like
any update, and its step says it went back. A revoked, reverted, unknown or malformed version is refused with the
reason, and nothing else runs. The next plain `orbit update` moves forward to the newest eligible version again, so
revoke the bad version first (`orbit version revoke`) to stay off it. The Ops menu's ROLL BACK Orbit row runs it for
the eligible version just before the installed one. `--check` with `--to` judges nothing and names the command
that does.

**The green-base gates read them too.** See "The base verdict" in docs/BATCH.md: an eligible version lets the gate
go on past one red commit that nothing has judged yet.

### Freezes

`orbit freeze` records a reason facts cannot reveal, such as “I am testing at this commit”. PULL moves a
project's main checkout, UPDATE changes the installed Orbit tools for every project, and REFRESH maintains
the project's backlog. A freeze names one of those scopes, a project (the current repository by default)
or `--machine`, an owner class, a reason, and an expiry. Linked worktrees resolve to the same main checkout.

```sh
orbit freeze set --scope pull --owner operator --reason 'testing this commit' --for 2h
orbit freeze set --scope update --machine --owner agent --holder <pid> --holder-bound --reason 'live workers'
orbit freeze set --scope refresh --owner agent --holder <pid> --for 30m --reason 'checking backlog'
orbit freeze list --json
orbit freeze report --older-than 1d
orbit freeze lift <id> --owner agent --holder <pid>
orbit freeze lift <id> --owner operator --confirm 'lift <id>'
```

Use `--project <directory>` for a different project. Expiry is `--for <positive duration>` (`s`, `m`, `h`,
or `d`) or `--until <ISO timestamp>`. An agent must name its holding process: Orbit records the PID and
its actual process start time, so PID reuse cannot keep an old freeze alive. An ordinary agent freeze
lapses when its holder dies **or** its expiry arrives. `--holder-bound` is the agent's alternative to an
expiry: it stays effective while the holder lives, however long that takes. An unknown process reading
does not release it. An operator freeze always has an expiry.

| Block | Automatic PULL, UPDATE, REFRESH | Operator's press | Dispatch sync |
|---|---|---|---|
| Agent freeze | Stops the matching scope | Allowed | Allowed |
| Unreadable freeze state | Stops all three | Allowed | Allowed |
| Operator freeze | Stops the matching scope | PULL stops for a PULL freeze; UPDATE and REFRESH remain available | PULL freeze stops dispatch |

Project freezes apply only to that project; machine freezes apply everywhere. Since UPDATE replaces tools
used by all projects, **any** project's UPDATE freeze stops an automatic UPDATE. A dispatch's own sync
ignores an agent freeze, including one held by the dispatching agent. Operator PULL freezes are checked by
`syncMain` before fetching; `_main_sync` carries that refusal to BACKLOG, headless dispatch and program starts.
PULL refuses with the owner, holder if any, reason and expiry. To override, run the exact operator `lift`
command above, substituting the printed ID in both places, then retry PULL or dispatch. This lifts that one
record permanently and logs the confirmation; it does not grant a bypass for future freezes. An agent can
lift only the freeze attributed to its own holder. There is no unconfirmed operator lift.

Owner class is **attribution, not authentication**. Agents run as the operator's OS user and Orbit has no
command-level proof of a human operator (the same limit applies to `orbit yolo on`). A dishonest agent can
claim operator attribution; the split makes an agent-labelled freeze weak and a forged operator freeze err
towards stopping. These checks live in commands, because Claude plugin hooks do not bind Codex or Mirror.

State is shared on the machine at `~/.config/orbit/freezes.json`, with atomic writes and a writer lock.
`freeze-events.jsonl` beside it records set/lift intents, including typed overrides, before changing state.
An unreadable store refuses mutations without replacing it. `list` includes recorded expired/dead entries;
they no longer block. `report` prints active blocks older than a day by default, including unreadable state
whose file age is known; `--older-than` changes that limit. Checks also print the long-block notice when
refusing an action, so a continuous holder cannot silently defer updates forever.

Automation calls `orbit freeze check --scope pull|update|refresh --mode automatic` before loading program
or backlog state (exit 1 blocked, 0 allowed, 2 bad arguments). `--mode press|dispatch` applies the weaker
press/dispatch rules. `--json` exposes blocks and notices; `report` exits 0 after reporting, `list` exits 1
on an unreadable store. `lib/freeze.mjs` exports the same gate and the pure `longBlocks` report for callers.
The action entry points accept `--automatic` (`orbit update`, the built-in backlog refresh, and Ops' PULL
and REFRESH functions); explicit menu presses use press mode. This command introduces no scheduler.

**The completion toast and auto-return.** Every action (PULL, CLEAN UP from the WORKTREES view,
SEEDLING, BACKLOG, REFRESH) runs through `_ops_run` and ends in a completion toast naming the action, its result and the
time it took, for example `✓ PULL <base>  pulled 3 commit(s) · 4s`. The time is measured once, on the
real clock (`EPOCHREALTIME`), and cut to whole seconds, so a near-instant action reads `0s` even across a
second boundary and the toast and the log line agree. On success, a cancelled pick (esc in a
sub-picker: `↩ … cancelled`) and a not-performed outcome (`○ BACKLOG · not dispatched: …`) it returns to the
menu at once, with no countdown and no key, and the menu's header repeats the result on a second line under
the wordmark: the same mark, result and seconds, the time it finished and a dim `a: history` hint,
for example `✓ PULL main · pulled 2 commit(s) · 1s · 12:04   a: history` (`ops_view.sh last`). `_ops_run`
keeps the toast's arguments in `_OPS_LAST`, and `_ops_cache_start` writes the line into the header as the
menu reopens; nothing redraws it while the menu is open. A fresh `ops` (a new call, not the loop reopening
the menu) starts with no result line. The line in the scrollback and the activity log stay as they were, and
`a` opens every action's output. A failure shows `✗ CLEAN UP FAILED  exit 1 · 31s` and waits for a key,
so its output stays readable. The result comes from `ops_result` in the action (`pulled 3 commit(s)`,
`removed 2, kept 14`, `minted T-…`, `dispatched T-… to Claude`); without one it is `done`. Every
process the action starts inherits `OPS_RESULT_FILE`, so a child that calls `ops_result` (a test suite
driving a picker to a cancel) overwrites it: an action that runs such children withholds it from them
and names its result afterwards. WORKTREES
is a viewer: esc returns straight to the menu. Before the menu reopens, every key still waiting on the
terminal is drained (`_ops_drain`): an arrow key is three bytes (`ESC [ D`), and the old one-byte
"press any key" read left the other two in the menu's filter box.

**The TERMINAL row and the activity log.** TERMINAL (or esc) leaves the menu for the Ops pane's shell
and prints how to come back: "Type ops to come back, a in the menu for every action's output." (the `a`
hint, the activity viewer, as on the header's result line; TERMINAL's pane still names the log path). Nothing clears the screen, so the scrollback keeps every
action's output. `_ops_run` also appends stdout and stderr to the Ops activity log,
`~/.cache/ops/activity.log` (`OPS_ACTIVITY_LOG` overrides it). Unattended worktree clean-up appends
one `CLEAN UP (unattended)` summary when it removes anything, keeps work needing attention, or refuses;
it names removed, kept and remaining eligible counts and the reasons. Opt-out and load/lock skips print
their reason without an activity entry. Start, output and completion records
carry a unique action id; boundaries also record the project and main checkout. Completion includes
the exit code, elapsed seconds, result and outcome. The log keeps its newest 1 to 2 MB; the activity
viewer labels partially retained actions. Press `a` in Ops to browse this project's actions, then
`a` for all projects or `p` to return to this project; `ctrl-r` refreshes all projects. Older records
remain readable as unknown-project actions. TERMINAL's preview lists the latest entries (time, ✓ / ✗ / ↩, action,
elapsed, result) and the last action's output. Pickers inside an action still work: fzf draws on
`/dev/tty`, and prompts read the terminal.

On SIGINT, SIGTERM or SIGHUP, the activity CLI finishes a held append or rotation, releases its writer lock
and exits with the signal's code (128 + n).

**How the pane shows an action's output.** Each action opens with one dim rule naming it and the time it
started, `── 12:04:01 · PULL main ─────`, padded with `─` to the pane's width (`ops_view.sh rule`). Every line
of its output then sits behind a 9-column timestamp gutter, like a log viewer's: a dim `HH:MM:SS` when the
second differs from the last line's, blank when it is the same, so a burst of lines in one second shows the
time once. The weight is set as each line is printed, since nothing can restyle scrollback afterwards:
a line whose first non-blank bytes are not an escape is plain child output (git, `orbit update`, the backlog
CLI) and is shown dim; a line that styles itself (the phase headings, `ops_spin`'s ✓ and ✗, the actions'
`print -P` notices) is shown as it is, so the structure stays bright against the dim output. The completion
line keeps its mark and colour and starts at column 0, flush with the gutter. All of it happens in
`activity.mjs record`, which already sits on the action's output: `gutter(chunk, state, now)` is a pure
function over each chunk, so it adds no process, poll or delay. Nothing is held back: a chunk's last line
with no newline yet (a `read -q` prompt) goes out at once behind its gutter, undimmed so the terminal is
never left dim, and the next chunk continues it with no second gutter. A lone `\r` (a redrawn progress
line) draws the line's gutter again. The activity log keeps the raw lines, with no gutter or dimming, so the
viewer and `activity.mjs detail` stay clean; its records carry the times already. With no terminal on
stdout (a pipe, CI) the output passes through unchanged and no rule is printed.

**The preview cache.** Previews never compute anything. Opening the menu (`_ops_cache_start`) makes a
fresh cache folder, writes the rows from the local refs (so the menu shows at once) and starts
`_ops_cache_build` in the background: it builds the panes that need no network first, then fetches
`origin/<base>` and builds PULL and WORKTREES, writing each pane whole (`pane.<row>`). fzf's
preview command is `sh ops_view.sh pane <cache> <row>`, which only reads that folder: a built pane is
printed as it is, and until then the pane shows a centred loader (`⠋  building the WORKTREES preview
12s`) that the tick redraws until the pane is there. WORKTREES's pane is a quick summary: the trunk band,
then `_wt_clean --summary` (eligible and kept counts, why the kept ones stay by kind, and the eligible
names); enter opens the full view, and CLEAN UP (its `c` key) still prints every worktree with every
blocker as it runs. Choosing a row stops the build and removes the folder (`_ops_cache_stop`),
because the action changes what the panes show; the next open builds them again. Before this, every row
change re-sourced `agents.zsh` and re-ran the row's whole scan, about 30 seconds to reach CLEAN UP.

**The progress helper.** PULL, CLEAN UP and REFRESH print their phases through
`ops/progress.sh`, the one helper `agents.zsh` and the project's refresh command both source:
`ops_phase n N label` prints `▸ n of N · label`; `ops_count i total` starts an item's line with
`[ 3/31   9%]` where the total is known (CLEAN UP's worktrees); `ops_spin label command` runs a step
whose length is unknown with a spinner and its seconds so far, then prints `✓ label  4s` or
`✗ label  exit 1 · 4s` and what the step printed, and returns its exit code. The spinner draws on the
terminal only (`/dev/tty`, or `OPS_PROGRESS_TTY`), so the activity log keeps the phase lines and never
the redraws. The phases: PULL 1 checking the main checkout, 2 fetching, 3 fast-forwarding; CLEAN UP
1 fetching, 2 looking for live agents (the probes run side by side), 3 checking each worktree. REFRESH's
phases are its command's own; `ops/backlog_refresh.mjs` prints 1 scanning the backlog, 2 picking rows,
3 confirming, 4 applying, and its result names what it applied and dropped and the PR it merged, or that
nothing changed.

**REFRESH on the built-in backlog is a manual audit.** Each completed scan appends its UTC timestamp
and the count and task IDs in each pile to `orbit/refresh-audit.jsonl` in the repository's common Git
directory. REFRESH prints the path. Read the history from any worktree with
`cat "$(git rev-parse --path-format=absolute --git-common-dir)/orbit/refresh-audit.jsonl"`.
Even an empty scan or a run with no picks leaves a record. The menu's `--summary` preview only displays
the piles. A row with `waits_for` resolves on read and is never offered for a manual unblock.

`ops/backlog_refresh.mjs` (a project's `commands.refresh`, and
`--summary` its `commands.refreshSummary`, the pane text) sorts the backlog CLI's open rows by plain rules
into four piles: closable (IN_REVIEW with every acceptance criterion `done: true`), unblockable (BLOCKED
with every `depends_on` task DONE, archived ones included, and a `blocked_reason` that is empty or names at
least one of those dependencies; a BLOCKED row with no dependency is a hold only
`/unblock` answers) and unjudged, rows that may be stale but can't be judged: no summary body, a criterion
with no check command, no criteria at all, a dependency it cannot find, or a `blocked_reason` that names
none of its dependencies, so it waits on something else (a CI run, a decision) that dependencies alone
cannot settle. Kept rows are held by an agent,
worktree or live batch run. REFRESH reuses BACKLOG's WT, AGENT and HOLD gather and `batch_claims.mjs`, with
the same holder precedence and liveness rules; a branch alone does not hold a row. The day's own reused
refresh worktree does not hold its earlier picks by itself; an agent there or a run still does. The summary and
confirmation name the kept rows and their holders. Unjudged and kept rows are listed with
their reasons and never offered, even through `--pick`. A failed live gather stops REFRESH before changes.
The live scan and dispatch guard use `orbit backlog-state associations --fresh`. Fresh associations verify
Git only: the base commit, every registered worktree's readable Git metadata and HEAD, unmerged commits' messages
and the files they change, and stable worktree paths, branches and heads across the read. Task ids still come from
branch names, worktree names and unmerged commits, including detached worktrees and the original commits of a
worktree stopped in a rebase. An unmerged commit claims every id its message names, unless it changes at least one
file and only task files (`<backlog.dir>/<type>-<id>.md`, archive included): then it claims only the ids it names
whose task files it changes. So a commit that only mentions a task (a dependency edit, a mint naming its drain)
gives no hold on it, while a code commit, an empty commit or a merge commit still claims every id it names. This
request does not read, parse or verify
any worktree's task files; a missing or malformed task file no longer blocks the live scan or dispatch guard.
An unreadable worktree or Git history still refuses the entire request, naming the worktree; it never means
“no hold”. `orbit backlog-state snapshot --fresh --json` continues to verify task records and refuses stale or
unparsable sources. The same distinction holds with shared indexing disabled or its state directory unwritable.

You pick closable and unblockable rows in one multi-select (every row
selected to start with) and answer one confirmation naming them. It then cuts `chore/refresh-<YYYY-MM-DD>`
from fresh `origin/<base>` into the worktrees root (a second run the same day reuses that branch and
worktree after fetching and fast-forwarding them to `origin/<base>`; it refuses, naming them, a worktree
with uncommitted changes or a branch with a commit not yet on `origin/<base>`, which `/unblock`'s own
reuse does not), re-scans there and drops a picked row no longer in its pile, re-runs each
closable row's criterion checks there (after `npm ci` whenever the worktree has a `package-lock.json`,
including a reused worktree) and drops a row whose check fails, checks the live holders again just before each mutation,
and applies `done <id>` or `status <id> TODO` through the
backlog CLI, runs its lint, and commits only those task files, by path. On a yes it pushes, opens one pull
request to the base branch and merges it once its checks pass (a backlog-only pull request runs the
backlog lint, not the full matrix); on a no it stops at the commit, and the branch waits in its worktree.
Before the commit, an apply that fails or is interrupted (ctrl-c, SIGTERM or SIGHUP) has its task files
rolled back, including staged changes and newly created task files; the message names the rows and failed step.
After the commit, nothing is rolled back: a failure names the branch, commit, any opened pull request and what
is left to do. With `landing.authority: lander`, that hint says the lander lands the pull request once its checks
pass; otherwise it gives the merge command. The foreground check wait and landing behavior are unchanged.
A registered day worktree whose folder was deleted is refused with its path and `git worktree prune` as the fix.
If it is locked, the refusal names `git worktree unlock <path>` first, then prune; Orbit runs neither command.
A squash or rebase landing leaves the original day commit outside `origin/<base>`'s ancestry and is still refused
as unlanded. Untracked, non-ignored output from a criterion check also makes the next same-day run refuse,
naming those files; move or remove them before retrying. fzf escape and no match mean nothing picked; other
fzf failures report their exit status and stop REFRESH.
With no terminal it prints the piles and changes nothing. The main checkout's branch is never touched.

**The proposal step.** Optional and advisory: add `--propose` to the refresh command
(`"refresh": "node ops/backlog_refresh.mjs --propose"` in `.orbit/config.json`, or `node "$ORBIT_OPS/backlog_refresh.mjs"
--propose` on an adopting project; `--propose-model <model>` picks the Claude model, `sonnet` by default) and REFRESH
asks one isolated Claude turn (no tools, no servers, no session kept) for what the plain piles cannot supply: a
summary for an open row with none, the first criteria for an unfinished row that has a `kind` (one per required tag
of its kind, each with a check), and a `depends_on` edge that a row's own summary or blocked reason names. At most 12
rows are asked about per run; the rest are named. Code then decides what is offered, and lists every proposal it
drops with its reason: nothing for a row in the closable pile or held by someone, no criterion for a finished row
(IN_REVIEW, every criterion done), no edge from a member to the initiative that links it, none that would close a
cycle, none the row's own words do not name. A proposal's confidence is never the model's: it is the checks code ran
(the prerequisite is open and not DEFERRED; the sentence says the row waits on it rather than calling it related; a
drafted check fails today and every path it names exists or is one the row's spec says it writes; a summary names
only ids and paths its row mentions), shown as `checked`, `N of M checks failed`, or `unverified` when nothing could
be checked. While drafting it runs only `grep` and `test` checks, read-only, in the main checkout. The proposals
follow the mechanical picker in a second one, best evidence first, with nothing selected; each card says what the
row is about, what the change does, the row's words it rests on, each check's result, and what accepting and
rejecting do. With no terminal the cards are printed, and `--pick` takes a proposal's key
(`T-X#summary`, `T-X#criteria`, `T-X#edge:T-Y`) beside row ids. The step writes nothing itself; an accepted proposal
is written at apply, in the same commit and pull request as the closes: a proposal on a row picked to close is
refused there with its reason (whether or not the close then applies), one the fresh ledger no longer supports is
dropped, and one the backlog lint refuses is put back and dropped. It never writes a status, a close, a check for an
existing criterion, or anything outside the task files. A failed model call is reported and REFRESH carries on with
the plain piles. Why it is built this way: [research/refresh-proposer.md](research/refresh-proposer.md).

**Scoping under yolo.** BRAINSTORM (Claude or Codex), MINT and /unblock launch with
`ORBIT_SESSION_ROLE=scoping`. They ask the operator about premise, scope, acceptance, priority and trade-offs,
with concrete options and the recommendation first, and record `Operator decision (YYYY-MM-DD): ...` in the
idea note or task. Claude questions are untagged and uncapped; Codex asks in prose. They decide implementation
detail themselves. MINT still skips landing consent in yolo. Permission flags, sandbox walls, repository guards
and landing rules stay as before. The role follows the launcher: minting found work in an execution session
keeps its execute role and ask rules. New execution tabs, BACKLOG dispatches, stranded resumes and batch workers
clear inherited `ORBIT_SESSION_ROLE`; headless workers deny questions in either role. For a manual /unblock
launch, use `ORBIT_SESSION_ROLE=scoping claude /unblock` in its worktree. The dry run previews operator questions
and decision records even with yolo on.

**The shared MINT skill.** `orbit-mint` supplies the task-authoring rules for both Claude and Codex:
choose a kind, read its template, write the summary, criteria and checks, tests, points, dependencies
and origin, then run `orbit backlog lint`. Claude discovers the canonical
`plugin/skills/orbit-mint/SKILL.md` through the Orbit plugin; `install.sh` links
`~/.agents/skills/orbit-mint` to that same folder for Codex. An existing folder, file or different link
is left alone and reported as manual. `install.sh --check` previews the link without writing it.
The default MINT brief renders the skill's body directly, so its interview always gets the shared rules.
In an existing execution session, use the skill with `orbit backlog new "<title>"` to capture found
work in that session's branch and pull request. The skill keeps the session's role and approval rules;
MINT's interview owns landing consent for the interview path.

**Two mint paths.** Mint in place with `orbit mint --from <draft>` when the session has read the
code the task touches and can cite its evidence, has no open operator decision, is not capturing found
work inside an execution task, and has the operator's request or permission under its session rules.
Copy decisions the operator gave in this session as `Operator decision` lines in the draft.
Use WORK → SEEDLING for operator intake when research is missing, what done looks like is unsettled,
a decision belongs to the operator, or the session has not read the target code. A headless session cannot ask and routes instead.
See [the mint-path research](research/lean-mint-path.md), decisions d and e.

Write the ordinary task draft in the session's own worktree or a scratch folder, never in the command's
mint worktree; never `cd` or run `git -C` against that worktree, which `ops/agent_holds.mjs` counts as
a hold. `orbit mint --from <draft> --check` previews the checks. To repair a failed check or CI failure,
correct the draft and rerun with the same draft path to resume the command's own attempt, within the
session's CI repair and recovery limits. This command currently needs the repository's built-in backlog.
Several drafts land as one pull request with a repeated `--from`; `--repo <main checkout>` lands in
another adopted project under its own config, hooks and yolo; `--pr <n>` repairs a mint pull request
another session started (docs/CONFIG.md, the built-in backlog).
Found work still uses `orbit backlog new` in the execution task's own pull request; BATCH
`authorisation.mint` is unchanged; the retired `orbit morse propose-mint` path is not restored (see [Morse](MORSE.md)).

**The MINT description.** MINT asks for the task name (which alone sets the worktree and the
`chore/mint-<slug>` branch) and then an optional description: what is wrong or wanted and what done
looks like. It is taken whole, any length and any number of lines: from `$VISUAL` or `$EDITOR` on a temp
file, the way git and gh take long text (everything above the scissors line; an empty file skips it, and
an editor that exits with an error, `:cq` in vim, cancels the mint), else from a multi-line prompt where a
paste keeps its line breaks and alt-enter or ctrl-v, then ctrl-j starts a new line. The ctrl sequence works
without an Option-as-Alt terminal setting. Until 2026-10-11 it was one fzf input line,
which cut a pasted 1 KB description mid-word (BF-MV3FHHWZD479). The prompt works under the Ops menu too,
whose actions run in a pipeline with the shell's line editor off: there a zsh child of its own asks on the
terminal, and with no terminal to ask on the mint is cancelled and the editor route named (until 2026-10-16
the prompt failed there with `vared: ZLE not enabled` and the task was minted without a description,
BF-MV8ZQSODEG3D). the project's mintBrief command takes it
as one optional fifth argument and, given one, quotes it under "your description" and tells the
minting agent to start its interview from it (draft the summary and criteria from it and ask only for
what it leaves open). `wt mint` passes what was typed. Absent or blank, the brief is unchanged. Given one,
Orbit's brief also tells the session that a description ending mid-word or mid-sentence may have been cut:
stop and ask for the rest rather than build criteria from the fragment.

**The MINT design map.** The default mint brief names a valid configured design map and its search command.
Its CLI, `ops/backlog_mint_brief.mjs <id> <branch> <worktree> <title> [description]`, also accepts repeated
`--domain <canonical-domain>` flags, before or after the optional description, for a small directives snippet.
A project's `commands.mintBrief` may include those flags. Without them MINT carries the pointer only.
The pointer and snippet share a 1,200-character budget; unavailable or invalid maps add no content.
See [design-map domains and selection](DESIGN-MAP.md).

**The MINT type.** When the project mints with Orbit's `backlog_mint.mjs`, MINT then asks for the work type, a
picker of the codes and their labels (`backlog_mint.mjs --types`) with untyped (`T`) first, and passes the choice
as `--type`, so the task's id, file and brief carry its code (`BF-…`). A project's own mint command is not asked.
BACKLOG shows each row's code when the backlog CLI gives a `type`, and its header counts the open rows by type.

**Landing consent in the mint interview**. An operator-requested mint through
`orbit mint --from <draft>` includes its push and pull request: a task is on the backlog only once it
is on `origin/<base>`. Merge is separate and waits for yolo or the operator; the command itself lands
only under yolo. The interview path below keeps its existing landing-consent question.

On 2026-10-01 two MINT sessions committed
their task and then asked "Should I push?" as text after a two-to-four-minute pre-commit; the tab
showed done, nobody answered, and both tasks stayed invisible to DISPATCH until they were landed by
hand. Now the brief (the project's mintBrief command) collects landing consent inside the interview, in
the one blocking question that also confirms the dependencies and whether to promote: may the session
push the mint branch, open its PR to <base> and land it the project's way once
green. A yes is the explicit push approval the project's rules asks for and covers the whole landing, so
the session commits, pushes, opens the PR and runs `prepare` with no further question. A no leaves the
task committed, and the first line of the session's final message says it is not visible to dispatch
until it lands. Every question goes to you as a blocking question: AskUserQuestion in Claude; in Codex
`request_user_input` where the session offers it (Plan mode only, in Codex 0.159), otherwise a turn
whose message is the question alone, which the tab reads as waiting. A change to anything you
confirmed (title, points, placement, dependencies) is asked again before the commit, naming the old and
new values. The shared `orbit-mint` skill preserves these consent rules for Claude and Codex;
The `wt mint` launch line and name prompt say the session asks once, in its interview, whether to
land the task.

**One status summary.** Run `orbit status` for short tables of your open PRs and their `ci-ok` states,
live BATCH runs, unfinished programs (including waiting or dead ones), and NOT LANDED tasks.
`orbit status --json` prints `{ prs, runs, stranded }`: PR rows have `number`, `title`, `branch`, `ci`;
run rows have `kind` (`batch` or `program`), `id`, and `state`. Missing `ci-ok` is `missing`, never success.
The authenticated GitHub user selects “my PRs”; runs and tasks belong to the current project's repository.
Run folders are the shared main checkout's `.orbit/chain` and `.orbit/programs` (or the chain directory
overrides). Program state comes from local lifecycle records, without refreshing admission observations.
Unreadable sources report `{ unavailable: "reason" }`, never an empty list; partial stranded scans also
retain `tasks`, and unreadable run entries identify their `kind` and `id`. Source failures exit 0.
The command writes nothing: no fetch, reconciliation, locks or caches. An empty array means the source
was read successfully and has no matching entries. Invalid arguments exit 2. When a project has a BAU health
scorecard at `<state>/health/scorecard.json` (written by `orbit maintain --tick`), `orbit status` also prints a
read-only 1-line `health:` summary (overall status, telemetry completeness %, 7-day human escalations, quarantined
tasks, and scorecard date/staleness) and includes `health` in `--json` (or `{ unavailable }` if malformed).

**The NOT LANDED row (stranded tasks).** `p` on the row places `wt stranded` at the prompt ("p pretype", in Keys and
glossary). Dispatch works from the tasks on `origin/<base>`, so a task
file that never left its branch could not be dispatched (DISPATCH did not even list it; BACKLOG's All open
lens shows it tagged stranded): the two mints above, and 17 task files on the unlanded
Codex unit-15 to unit-22 branches the same day. `ops/stranded_tasks.mjs` lists every
`<backlog.dir>/t-*.md`, live or archived, that exists on a local branch, in a worktree (committed or
not: a mint whose session ended before its commit) or on an origin branch, and nowhere under
`<backlog.dir>/` on `origin/<base>`. A task archived on one side and live on the other counts as
landed, because files match by name. A tracking ref whose branch is gone from origin is skipped (it
asks origin with `git ls-remote`, falling back to the local refs offline). Each task shows its id,
status, title, `[archived]` when it is, and each branch that carries it: `local only, not pushed`,
`pushed · no PR`, `pushed · PR #N open` (one `gh pr list` call) or `not committed (<worktree>)`. The
scan runs in the menu's background build after the fetch, like the other panes, and takes about
2 seconds on the real repository; once it has a count above 0 the rows are redrawn with MAINTAIN’s NOT LANDED row,
`📤  N tasks not landed`, whose preview is the list. Reach it
with the arrow keys and enter.
Enter opens the list. Press `r` to resume the selected task; choose a branch if several carry it, then Claude, Codex, Mirror (Beam (Mirror): the exact recorded conversation, or a fresh unattended turn; see "Beam (Mirror) dispatch") or Antigravity (Gemini: opens an interactive `agy --resume <id>` tab in the worktree under the dedicated Google worker home from the run record or activation, never the operator's HOME, with `AGY_CLI_DISABLE_AUTO_UPDATE=true` and omitting `--dangerously-skip-permissions`). Context comes from the worktree’s saved conversation first (`claude --resume`, `codex resume` or `agy --resume`), then its `handoff.md` plus the current task record in a fresh session, then the task record alone. A missing or unreadable transcript falls back; switching providers uses the handoff or task record. Codex’s older timestamp locks find the newest saved root conversation for that worktree, excluding subagents. Press `R` for a fresh start from the task record alone, bypassing both saved sources. Resume leaves `handoff.md` in place; only `/clear` consumes it. The flow rechecks the candidate and live ownership, preserves uncommitted work and reuses its worktree (or creates one on the existing branch). A live holder is identified instead of launching a second agent. BACKLOG offers the same flow with `ctrl-o` on stranded rows, and `ctrl-f` forces fresh there (a chord, since the list filters on typed text). Enter/Esc/q/left in NOT LANDED return without resuming. Opening a session grants no landing consent; the session must follow the repository rules. `wt stranded` is the read-only command (`wt stranded --plain`, or
`node ops/stranded_tasks.mjs --repo the main checkout [--json]`). Land a stranded task through a PR
to <base> from its branch, or delete the branch if the task is not wanted.

| NOT LANDED key | Action |
| --- | --- |
| `r` / `R` | Resume selected work / start fresh. |
| `o` | Open the selected task's existing local worktree file; a branch-only row reports that no file is available locally. |
| Enter / Esc / q / ← | Return without resuming. |

**Opening Markdown files.** `o` hands the file to the viewer the system assigns to `.md` files:
choose that default in System Settings on macOS, or through the xdg default on other systems.
Orbit uses `open` on macOS and `xdg-open` elsewhere. `ORBIT_OPENER` overrides it with one executable name
or path (no shell command or extra arguments), for example `ORBIT_OPENER=/path/to/viewer`.
The viewer receives the file path as one argument. The view stays open, and its bar reports the launch result. A long-running viewer continues independently;
launch errors and early exit failures are reported, while later viewer exits are not observed.
Rows without a local file, missing files, non-regular files and paths outside the main checkout,
configured worktrees, ideas or memory folder are refused with a reason; escaping symlinks are refused too.
The same key and result bar apply to BACKLOG's full task view, MEMORY → review and recent seedlings.

## orbit maintain: automatic PULL

`orbit maintain` is one opt-in maintenance tick for the machine, not a daemon per job. Once on, the scheduler
(`installSchedule`, the same launchd agent or marked crontab line as `orbit einstein schedule`) runs
`orbit maintain --tick` every 15 minutes. Each tick runs PULL's automatic path, `_ops_pull --automatic`, for every
opted-in project: the automatic freeze gate, then the clean, on-base and no-local-commits checks, the fetch, and the
recheck and fast-forward under `<runs>/launch.lock`, exactly as a PULL press does. A dispatch syncs the checkout only
when it dispatches; the tick keeps it current between dispatches.

```sh
orbit maintain on              # opt this project in; the first one installs the machine's tick
orbit maintain on --check      # print the scheduled job; writes nothing
orbit maintain auto-update on [--cadence 6h|daily] [--all-brew] [--check]  # opt this machine into automatic updates
orbit maintain auto-update off [--check]                                   # turn machine auto-updates off
orbit maintain status [--json] # on or off, the opted-in projects, auto-update state and standing refusals
orbit maintain off             # opt this project out; the last one removes the tick (unless auto-update is on)
orbit maintain off --machine   # remove the tick, every project's opt-in and auto-update
orbit maintain --tick [--no-auto-clean] [--no-scorecard] [--no-auto-update] [--json] # one tick now
```

`--project <directory>` names another project. The machine is off until the first `orbit maintain on` or
`orbit maintain auto-update on`; with no tick installed, `--tick` does nothing. `on`, `off`, `auto-update` and `--tick`
refuse from a dev copy (AGENTS.md); `--check` and `status` still run. The opt-ins live in `~/.config/orbit/maintain/`.

**Opt-in automatic Orbit and 3rd-party tool updates.** When `orbit maintain auto-update on` is enabled, each tick checks
whether the configured cadence (`6h` default, or `daily`) has elapsed or Orbit's cached version check shows a newer
eligible version tag. Before running `orbit update --automatic` (with `--all-brew` if opted in), the tick checks for update-scope freezes across projects.
The updater rechecks inside the activation gate. Live-work records alone are advisory.
Changes and new refusals are recorded once in Ops activity as `UPDATE (automatic)`, with the same 24-hour long-block
escalation as `PULL (automatic)`. See [TOOLS.md](TOOLS.md).

**Daily backlog reconcile and BAU health scorecard.** After its per-project pull loop, `orbit maintain --tick` runs at
most one daily pass per UTC day per opted-in project (throttled by the `date` field of `<state>/health/scorecard.json`,
and skippable via `--no-scorecard`). Each daily pass runs `reconcileBacklog` in read-only dry-run mode (non-fatal when
offline or when a project has no built-in backlog, and never modifying tracked backlog files on the main checkout), then
computes a deterministic, zero-LLM BAU health scorecard (`ops/health_scorecard.mjs`) using those in-memory reconciled
actuals to roll up freeze/stale-state hygiene, last-40 closed-task telemetry completeness (`>= 95%` target and `0`
`shared-session` duplicates), 7-day drain human escalations (`< 2/week` target), tripwire fires, quarantined tasks, the
prompt cache hit rate per harness over the week's drain attempts (`drain.cache_hit_rate`: cache reads over all input
tokens; the section warns when Claude's rate is below 90% over at least three attempts), and Socrates diff-incorporation ratio. It writes `<state>/health/scorecard.json` atomically and appends at most one UTC-daily
snapshot to `<state>/health/scorecard-history.jsonl`, isolated from pull outcomes.

**What a tick refuses.** Everything PULL refuses, and it changes nothing when it does: a dirty checkout, local
commits, a checkout off the base branch, a held git index lock (it never offers to remove a stale one), and a PULL
freeze. As an automatic PULL it honours an agent's freeze and unreadable freeze state as well as the operator's
(see "Freezes"). A pull and a new refusal are recorded in the Ops activity log as `PULL (automatic)` with the reason;
an up-to-date tick and a refusal already recorded write nothing, so a repeated tick is a no-op. A refusal that
outlasts the long-block limit (a day) is recorded once more, as `long block (<hours>h): <reason>`.

**A pull runs the project's post-merge hook.** A fast-forward runs the project's own git `post-merge` hook, as a
PULL press and a dispatch's sync already do, and the reflog does not undo what the hook did: `git reset` moves the
checkout back, not the hook's effects. A project whose hook should not run unattended stays opted out, or sets a
PULL freeze while it matters.

## FOR YOU attention rows

HOME is always first, with the existing project overview even when no alert exists.
FOR YOU appears below HOME and above WORK only when something currently needs the operator:

- `✋  N tasks with failed lanes · BACKLOG` counts tasks whose newest lane crashed, failed or ended unlanded.
  The preview shows task, verdict, PR, reason, run and worktree. A refused relaunch keeps its refusal reason
  alongside the previous launch's run and worktree. Long rows put the details below the task.
  Enter opens BACKLOG's In flight lens with the `lane:` filter. Press ctrl-o in the list to resume through
  the existing chooser (`stranded_resume.mjs worktree-launch`). One `lanes.row` from the local collection feeds
  both FOR YOU and HOME's NEEDS YOU; a running drain's failed attempts appear without changing DRAIN's rules.
  Orphaned tasks stay in `orbit status`, outside this count. Unreadable records show `lanes: unavailable` with
  the reason: the first five lanes are named and the rest counted (`+N more`). An expired or failed local snapshot
  also shows unavailable, never a zero count.

- `✋  Claude · <ID> waiting on you` uses warn `#ff9e64`; Codex uses spinner
  `#bb9af7`. Unknown tasks keep a session row with an honest task-unknown label.
- MERGE QUEUE appears only at `fix` or `stop`, with its existing advisory summary.
- The MORSE attention preview shows the ID of each failed, uncertain or escalated action. After checking
  what happened, run `orbit morse settle <action-id> applied|failed [--reason "<why>"]` in an operator terminal.
  The row clears when the last action is settled and the journal and stores need no attention.
- `✋  DRAIN · <state>` appears in input red while `<cache>/drain.row`'s level is `needs`: a live worker question, a stalled loop,
  an unreadable record or an ended drain missing its report ("DRAIN: an initiative, unattended"). Enter opens DRAIN's drain list, and the preview is
  DRAIN's pane. An ended drain's open leftovers stay in BACKLOG, UNBLOCK and failed lanes. HOME's NEEDS YOU reads the same parse (`drainItem`), so both show it or neither does. The row sits
  after agents, MERGE QUEUE and MORSE and before MEMORY.
- MEMORY appears when a valid pending count reaches a positive consolidation
  trigger. Proposal presence is supplied separately; it does not lower the threshold.

Waiting comes from `agent_holds.mjs` AGENT/HOLD records, using the existing
`tab_status.mjs` status semantics. It covers external and background sessions even
without a tab watcher. Root sessions are deduplicated; helpers and chain children
do not get separate attention. Registered project worktrees and their holds scope
the results. A shared Codex daemon can contribute multiple root sessions; ambiguous
same-folder terminal ownership stays unavailable.

AGENT records retain the legacy HOLD key and append session, process-start and root
session metadata. PROCESS records reuse the same process scan. Terminal identity is
joined through the existing `~/.cache/ops/tabs/<shell-pid>` mapping, whose `.start`
companion verifies the shell's birth. A mutable tab title is never an identity.
Old mappings without birth evidence, exited sessions, reused PIDs and missing or
closed terminals cannot redirect Enter. Enter uses the WORKTREES focus path,
rechecks the session and shell identity, and focuses only the recorded Ghostty
terminal ID. On failure it reports unavailable. Background sessions name Agent View
as an alternative. Queue and memory rows open their existing viewers; selecting an
attention row never merges, consolidates or swaps memory itself.

`enter → ⌘1` through `⌘8` require a verified position in the Ops window; `⌘9`
means the actual last tab (including a tenth or later last tab). A ninth non-last
tab, another window or an unknown Ops window uses `enter → tab`. Without a verified
terminal the row says `terminal unavailable`.

The existing `_ops_cache_build` worker owns a single local collection every ten
seconds. `_backlog_pane` retains `ledger.json`, `live.json`, raw records and the
existing worktree criterion marks under `<cache>/backlog`. FOR YOU and the
WORKTREES preview share that collection; cleanup eligibility is checked when the
WORKTREES view opens. Memory counts come from the existing local memory-index
linter at the same cadence. The worker's separate remote/fetch schedule remains
60 seconds: a failed or slow fetch does not block local updates. A local collection
that cannot finish within 25 seconds is stopped before a replacement starts.

Completed local generations publish through an atomic pointer. Attention JSON and
rows publish together through another atomic pointer before `menu.gen` advances.
`<cache>/for_you.json` is `{version:1, capturedAt, freshness, items:[...]}`;
`capturedAt` values are epoch milliseconds. `freshness` records captured time,
availability and an unavailable reason for agents, ledger, terminals, queue and
memory. Collection start time bounds the age of a slow local snapshot. Failed
sources and snapshots older than 30 seconds are unavailable; they never invent a
healthy zero or preserve waiting indefinitely. Readers accept absent snapshots and
unknown optional fields. All cache generations are removed when the menu exits.

Items use stable, tab/newline-free IDs: `__for_you_agent_<base64url-agent-key>__`,
`__for_you_mq__`, `__for_you_memory__`. `__for_you_drain__` is a row only: `publish` adds it to
`for_you.rows` from `drain.row`, which has no capture time, so it is not a snapshot item. Agent fields are `tool`, `agentKey`
(legacy key plus process birth and session), nullable `taskId`, `title`, `worktree`,
nullable `terminalId`/`tabIndex`, and `status`; optional `tabCount` and
`shortcutUsable` describe verified shortcut evidence. Queue fields are `level`
and `summary`; memory fields are `pending`, `trigger`, `proposal`. All three kinds
use the bounded detail preview below. No preview invokes a collector or a CLI fallback.

A fresh menu selects HOME immediately, before the first local snapshot arrives.
Every live refresh preserves the focused destination by ID and never moves it to
HOME or an arriving alert. When it disappears, focus moves to its next surviving
actionable neighbour, then WORK's first available row. Working, exited and recovered
states, and memory below its trigger, remove their rows and omit an empty section.

`tests/for-you.test.mjs` covers pure fixture aggregation and rendering, exact colours
and plain output, the DRAIN row and its agreement with HOME, external/shared-daemon root sessions, duplicate holds, project
scope, unknown tasks, stale identity, PID reuse, terminal hints, hostile text,
missing/expired sources, memory boundaries, real BACKLOG retention and criterion
marks, no project writes, real shell focus and an injected-clock worker with failed
remote fetch, slow local collection and recovery. `tests/ops-ui.test.mjs` adds the
real fzf/PTY initial selection and refresh cases alongside source-level wiring
checks; `tests/ops-backlog.test.mjs` retains the existing lens and count coverage.

## HOME overview and FOR YOU detail preview

HOME is the project's home base, laid out from the top of the pane without requiring an attention row:

```
⌂ HOME · <project>                     🔥 YOLO on · unrestricted · migration policy: <policy> · ● live · 15:06
────────────────────────────────────────────────────────────────────────────────────────────
NEEDS YOU                                                                                  4
 ▶ ✋ Codex · NF-2 waiting on you                                                 ↓ FOR YOU
  ✋ Morse · 2 questions need you · 1 only you can decide                              MORSE
  ⚠ 7 tasks not landed · inspect worktree, branch and PR                         NOT LANDED
  ▸ 1 task for you                                                                  BACKLOG

MORSE  ● running                                     suggestions only · grant to 2026-12-01
  ✋ codex · T-MW1Q · Which parser should the importer use?                   suggests yaml · 4m
  ✋ claude · EN-MWK1 · May I force-push the rebased branch?                                11m
  ⠿ considering question · 0:21 · 4 enrolled sessions                        ▌▌▌░░░░░ 6/20/h

BACKLOG                                                                            57 tasks
  ✗ blocked     9  ░░░░░░░░░                                          5 holds · 1 to answer
  ▸ ready      29  █████████████████████████████                                  1 for you
  ⠿ in flight  12  ████████████
  ⚠ not landed  7  ███████                                                    PR not merged

AGENTS                                                               3 sessions · 1 waiting
  ✋ mq                1 codex · waiting on you   NF-2 · Retry merge status
  ○ program-11-04     2 claude · idle            T-MW1M · not open

SYSTEMS
  ● main       main · 0 behind · 0 ahead
  · merge q    not set up · commands.mergeStatus
```

- The header carries YOLO only while it is on, as a standing mode rather than an item to act on, plus the
  local snapshot's state and the clock.
- **NEEDS YOU** is one ranked list: waiting agents, a merge queue at `fix` or `stop`, UNBLOCK questions to answer,
  DRAIN needing attention (including live worker `help`/`clarify` run-inbox questions), lander holds/pauses/stops,
  unreadable or >24h long-blocked freezes, long-blocked `maintain` pull refusals, expired/missing Router activations,
  and silent (>20m) or crashed headless dispatches (urgent), followed by non-urgent `maintain` pull refusals,
  expiring Router activations (≤3d), BAU health scorecard warnings, NOT LANDED tasks, and tasks for you. Each item
  names the menu row or CLI command that acts on it. Only an urgent top item is drawn in reverse video. An empty list
  reads `✓ nothing needs you` and points at BACKLOG's ready count. It is not ranked from a snapshot older than 30 seconds.
- **BACKLOG** draws a bar per stage, one block per task while they fit and to scale beyond, from BACKLOG's lens
  counts, the NOT LANDED scan and UNBLOCK's holds.
- **AGENTS** is one line per worktree (or folder, outside every worktree): its most urgent session's state
  (`✋` waiting on you, `⠿` working, `○` idle or done, `·` unknown), who is there (`2 claude`), and its task with
  the ledger's title. Standalone running headless dispatches (`orbit dispatch --headless`) whose worktree has no
  interactive session also appear here. The ledger holds open tasks only, so a linked task it no longer holds reads `not open`.
  Root sessions are counted as the attention rows count them; helpers and chain children are not.
- **Slow refreshes.** Facts count their age from a collection's start, so a local collection slower than half the
  30-second window leaves the snapshot stale before the next one lands. AGENTS and BACKLOG then keep their
  last-known lines, dimmed and labelled `was … · Ns ago`, for up to five minutes; the header names the stale age
  and how long the last collection took (`○ stale 31s · collection 22s`), and shows that duration in warn whenever
  it passes 15 seconds. NEEDS YOU keeps the 30-second rule for waiting sessions, which Enter acts on; its
  tasks-for-you count uses the last-known backlog. The collection records when it finished (`collectedAt` in
  `sources.json`; `collection` in `for_you.json`, an optional field).
- **SYSTEMS** marks every fact: `●` known, `⠿` reading (never yet read), `○` stale (with its last value, "was"),
  `✗` failed, `·` not set up, naming the configuration that would turn it on (from the menu's capability gates).
  Alongside `main`, `keep awake`, `merge q`, `budgets`, and `machine`, the local collector (`ops/systems_state.mjs`,
  written atomically to `local/systems.json` with zero network calls) surfaces `maintain` (schedule & open refusals),
  `health` (the daily BAU scorecard from `<state>/health/scorecard.json`), and—only when configured—`lander`
  (`landing.authority: lander`) and `router` (`router.mode: automatic`).
  Unknown never reads as zero, and a view this project has not configured never waits for a refresh.
- **HEADROOM** (machine): CPU busy and memory pressure over the last hour in 15 buckets (a bucket with no sample
  stays blank), the load average, the heavy slot's holder while its process lives, and CPU split between programs
  and everything else. **LIMITS**: the limits in fixed groups, in a fixed order, each under a dim sub-heading:
  `agent plans` (claude, codex, antigravity), `paid` (the Router paid budget), `ci` (actions, a GitHub allowance
  that has a percentage, gh api), then `other` (the machine file's command providers, in file order). A group with
  no row prints no sub-heading. Each limit is one line in shared columns: a glyph in its level's colour, the name
  (12 wide), the window label, a ten-cell bar, the percentage, then the detail joined by ` · `: spend, reset and
  what happens at 100% (`then stops`, `then credits · N left`, `then other models`, `then subscriptions`). A
  provider's further windows follow as continuation lines in the same columns, in its own order. `actions` shows
  `mo`, its spend and reset, and `usage blocked` when blocked (its owner and runner split stay in TOKENS); a
  repository budget continues it as `repo`; `gh api` is one `hr` bar, the fuller of core and graphql, `resets
  hourly`. The transcript token count (`claude use`) has a row only when a budget gives it a percentage. A provider
  that is not ok, or has no percentage, keeps its place in words with no bar (`unavailable · <note>`, or
  `usage unavailable · <cause>`, where a failing account read names itself: `account read refused · waiting for
  the status line`). In a narrow pane the detail is cut from the right with `…`; the bar and the percentage never
  are. Windows at TOKENS' warn/stop thresholds, an Actions budget
  nearing or spent, and a LOAD verdict of warn or critical move up into NEEDS YOU, naming TOKENS or LOAD; only a
  limit where work stops (a spent budget that blocks usage stops CI), or a critical machine, is urgent. A full Codex window with credits stays
  yellow, as TOKENS judges it. While both snapshots are fresh, SYSTEMS leaves machine and budgets to them.
  LOAD's and TOKENS's existing ten-second builds write these snapshots (`load.headroom.json`,
  `tokens.headroom.json`) beside their rows, from what they have just read; HOME starts no reader of its own, and
  never reads LOAD's history file. A snapshot older than a minute shows as stale and stays out of NEEDS YOU.
- In a short pane MORSE shrinks to its one-line tally first, then AGENTS to its count, then BACKLOG to one tally,
  then HEADROOM and LIMITS to one line each, then SYSTEMS; then AGENTS goes, then MORSE, then BACKLOG, HEADROOM and
  SYSTEMS, in that order. NEEDS YOU's top item and the header stay. Under 50 columns MORSE keeps its tally and
  SYSTEMS drops its marks; every state other than known also says itself in words.

Its stable hidden ID is `__home__`; the same publisher builds `pane.__home__`. The
startup publisher renders HOME before the menu opens, with every pending fact marked
as reading. Focusing HOME only reads
the published cache, without starting Node. Its pane generation refreshes changed overview facts even when
the menu rows stay identical, without moving focus. No collector or new polling service is started by HOME:
it reads the files the menu already keeps (`yolo.row` (JSON), `stranded.count`, `unblock.row`, `unavailable` and those
in the table below).
An attention row shows its own detail above the compact project overview. Waiting
agents show `✋ waiting on you · <role tab>`, the task head and status, worktree,
and `Acceptance n/m` with `✓`/`·` marks. `for_you.mjs` calls BACKLOG's pure
`previewText` with the retained ledger and live marks, keeping its task head,
criterion semantics and progress provenance. Relations and summary are omitted
from this compact view. The action is `enter jumps to its tab · answer there · ⌘1 back`.
Only a fresh verified terminal mapping can advertise a shortcut; missing mappings
point to the existing terminal or Agent View. Missing tasks or missing task detail
are explicit, without running `backlog_view.mjs preview/full` or its CLI fallback.
Queue detail names the blocking advisory and asks the operator to inspect/fix it;
memory names the trigger or waiting proposal and the consolidate/review step.
The FOR YOU list is never repeated in the pane.

The builder's `for_you.mjs publish` consumes these existing cache snapshots and
publishes each bounded `pane.<key>` with `for_you.json` and `for_you.rows` behind
one atomic attention-generation pointer. The preview reads the published pane
without node. The diagnostic `for_you.mjs pane` command remains available:

| Cache file | Detail/overview use and format adapter |
|---|---|
| `for_you.json` | Version 1 item identity, blocking facts, `capturedAt` and per-source freshness; failed, future-dated or over-30-second sources are unavailable |
| `backlog/ledger.json` | Cached task rows and acceptance criteria; only used while ledger freshness is valid |
| `backlog/live.json` | BACKLOG worktree marks and agent snapshot; roots are deduplicated by session/process identity, excluding children |
| `backlog.count` | BACKLOG's already formatted lens-count line; gated by ledger freshness |
| `batch.count` | `<live runs> <needs you> [waiting program summary]`; displayed as programs without inventing a program count |
| `mq.row` | `<level> <advisory>`; gated by queue freshness |
| `tokens.row` | `<level> <provider> <percentage>` or `warn codex on credits`; `none` means no percentage available, not zero budget use |
| `local/keep-awake.json` | Host/user observation from the same local transaction; missing, future or over-30-second observations show Unknown; also publishes `keep-awake.row` and its pane |
| `load.row` | Styled `LOAD · <verdict> <resource>`; remove ANSI and the `LOAD ·` prefix, showing the available verdict rather than inventing resource metrics |
| `base`, `main.state` | Configured base plus `<behind>\t<ahead>`; the existing menu worker saves its already-read ref counts atomically, preserving failed reads as unknown |
| `project` | Configured project name, falling back to the main checkout basename when the menu starts |

Absent, malformed or incomplete facts read `unavailable; waiting for refresh`, not
healthy zeroes. The additional `project`/`main.state` files adapt values already
known by the menu; they add no collector. Program, budget, load and ref snapshots
retain their existing worker refresh cadence. The preview does no live probes and
never writes to the project. Collection, refresh and cleanup remain owned by the
rows worker.

`renderPreview` takes an injected millisecond clock; the CLI supplies `OPS_NOW_MS`
or the current time. The dim rule is `── overview · <project> · HH:MM ──`, using
local time. Below it are agents, backlog, programs, merge q, budgets, machine and
main, with info-coloured labels padded to ten cells. Shared palette roles and
TTY/FORCE_COLOR/NO_COLOR behavior apply.

The preview records **both** `FZF_PREVIEW_COLUMNS` and `FZF_PREVIEW_LINES` in
`pane.size` (defaults 80 by 24). The worker checks for changed dimensions once a
second and republishes attention panes; until that publication, fzf shows the
previously fitted pane. PROGRAMS picks up width changes at its next builder draw.
Selection itself reads files. One ANSI-aware, grapheme-aware fit clips
lines by terminal cells, closes colour roles and retains whole emoji/combining
clusters. Detail and overview share one height bound; this does not use fzf's top
sticky-preview facility. At 12 or more rows, reserve the bottom eight rows for the
full overview. At 6–11 rows, retain at least four detail rows and drop overview
facts from the bottom: main, machine, budgets, merge q, programs, backlog, agents.
At 2–5 rows only the overview rule remains below detail; at one row only the rule
fits. Zero rows or columns produce no output. Detail is padded when short and
clipped with an omission indication when long, preserving the action when two or
more detail rows fit. On a one-row detail area the heading gets an ellipsis.
Other menu rows retain their ordinary previews and actions.

`tests/for-you-preview.test.mjs` covers pending/complete/missing criteria, missing
tasks, terminal verification and freshness, queue stops, memory proposals, partial
caches, fixed clock, wide/combined glyphs, ANSI/NO_COLOR, tall/short panes and
resize. Source assertions always run; real zsh cache-adapter tests run when zsh is
available. Real shell previews run against isolated fixtures with probes disabled
and a before/after repository digest. Ordinary cached previews are checked for
unchanged content. `tests/ops-ui.test.mjs`, `tests/ops-backlog.test.mjs` and
`tests/ops-tooling.test.mjs` retain the broader menu, BACKLOG and shell coverage.

## BACKLOG: the backlog in six lenses

Ops → **📋 BACKLOG** (in WORK) replaced DISPATCH, which was one flat list of every actionable
row (184 on 2026-10-01) mixing rows already in flight with rows only you can do, with nothing saying which
tasks a live agent was on. DISPATCH is gone. BACKLOG is one view with six lenses:

| Lens | Holds |
|---|---|
| **Ready to dispatch** | TODO, every dependency DONE, owner agent or either, and free to hand out (`the adapter's handOut (else ops/hand_out.mjs)`: nothing holds it, no live agent and no other lane's worktree). Implement rows first, then plan, assess_cause and adjudicate. On Orbit's built-in backlog, a row whose criteria `ops/readiness.mjs` finds not ready (the verdict BATCH and PROGRAM drop a row on) stays in the lens, tagged `draft (<codes>)` before its title with each reason code once, as in `draft (no_criteria)` or `draft (uncovered, exit_invalid)`: free to hand out, its criteria still to finish. Typing `'draft` (fzf's exact match) narrows the lens to them. A project's own backlog CLI keeps its rows untagged. |
| **For me** | Owner the operator (`backlog.operator`) and actionable in the CLI's sense, grouped: decisions (resolve_intent rows and titles starting "Decide"), then needs_operator, then plan and implement, then the rest. Within a group, the row that unblocks the most open rows (`the backlog CLI unblockers`, direct and transitive) comes first, so the decision that frees the most agent work leads. |
| **In flight** | IN_PROGRESS and IN_REVIEW, then TODO rows a live agent or worktree already carries (dispatched: the status on <base> changes only when the task's pull request lands, so without this a dispatched task sat in no lens but All open), and TODO rows a live batch run will take (below), each with its criteria met next to its points (`2/5`, from the marks its worktree holds, below) and one tag: ⏳ working, ✋ waiting on you or ○ agent idle (a live agent holds a worktree that carries the task), 📁 worktree, no agent, 🧩 batch <batch> unit <n> (a live batch run will take it, `queued`; when the run's unit agent or its worktree already has the task, that tag follows, as in `🧩 batch <batch> unit <n> · ⏳ working`, so every task a live run holds reads 🧩), 🌿 branch only, or · none (a stale status). |
| **Blocked** | BLOCKED rows with their `blocked_reason` (✗), and rows waiting on unmet prerequisites, named (⏸ waits on …), each prerequisite already in flight marked `(in flight)`, so a row waiting only on work under way reads as such. |
| **Blocker map** | One row per open row that other open rows wait on, tagged by quadrant: 🔥 major·easy, 🧗 major·hard, 🌱 minor·easy, 🧱 minor·hard, in that order, then by impact, and ⟳ cycle last. Each is also tagged `ready` (it waits on no open row), `blocked` (it waits on open rows itself), `cycle`, or `in flight` (the same rows the In flight lens shows, once the live scan has landed). Impact is the points of every open row waiting on it, directly or transitively (an unpointed row counts 1), never counting a row in a cycle; 5 or more is major. Each row shows its kind (decision, signoff, pick_option, build, external), from the task's `unblock` field or inferred (docs/CONFIG.md), and its impact. Its preview is the map itself (below). Built from the `list --json` rows alone (`ops/backlog_map.mjs`), so a backlog CLI with no `map` command still gets it; Orbit's own CLI prints the same map with `map`. Clear the major-easy rows tagged `ready` first: they free the most work for the least effort, and nothing holds them. |
| **All open** | Every open row, plus 📤 stranded tasks: task files on a branch that never landed, from the NOT LANDED detector (`stranded_tasks.mjs`). |

**Failed lanes.** A task's newest `laneOutcomes` verdict adds `lane: crashed`, `lane: failed` or
`lane: unlanded` ahead of the plain worktree tag. It appears in In flight and the other lenses carrying the
same task. A cleared verdict leaves no lane tag. Opening the task shows one detail entry with its run,
exit code or signal, end time (unknown after a crash with no exit record), worktree, dirty files and unpushed
commits, and the ctrl-o resume key in the list. Long entries wrap to the pane's width. A read failure is
`lanes: unavailable` with its reason in the header and menu pane, naming at most five lanes and counting the
rest. Views consume the shared reader and write only their external cache; no task file is changed by displaying a
failure. The BACKLOG and WORKTREES panes say `Local snapshot unavailable` only when the local collection failed or
its snapshot expired; while a fresh cache waits for its first collection they show the loading spinner.

**Keys.** Enter on the row opens the view on Ready to dispatch. In it, tab and shift-tab step through the
lenses, ctrl-r re-reads the ledger and rescans the agents, typing filters, and enter opens the row's full view;
ctrl-o resumes a stranded row with its best saved context; ctrl-f starts it fresh from the task record; ctrl-u opens `/unblock` (below). In the full view, `d` dispatches the task and esc
or ← goes back to the list, on the same lens and row. `task` and the `wt` picker's "new worktree from a backlog
task" row open the same view: `_task_select` is the view, and `_task_pick` keeps the dispatch itself as it was
(Claude in the background, Codex in a new tab or Beam (Mirror) in a new tab, below, continuing a worktree or branch
that already carries the id).

**Marking several, then dispatching once.** In Ready to dispatch, and only there, rows can be marked: tab marks the
row and moves on (shift-tab still steps through the lenses), ctrl-a marks every row, and a click marks the clicked row
(right-click toggles one too). The footer counts the marks (`3 marked · ctrl-d dispatches 3`). A task in another lens
cannot be marked; there, tab steps lenses and ctrl-a moves to the line's start, as before. ctrl-d with marks opens
one review (`backlog_view.mjs dispatch-review`, a pure `dispatchReview`); it is a chord because typed letters filter
the list, so no bare key acts:

```
DISPATCH 2 TASKS · headless
  ● 2 start now · ceiling 2 workers, 0 live
  ● T-…  <title>  · Orbit decides: <model> · <effort>
  ⏸ 1 wait for a slot: not launched now; they stay marked
  ✗ 1 refused task, never launched
  ✗ T-…  not ready: no acceptance criteria recorded
  ready checked · admission shared · your own dispatch, not a drain
```

Each task shows its route as the dispatch chooser's "Let Orbit decide" would choose it (the standard headless Codex
route when no decision can be built). As many start now as the project's admission ceiling (the drain grant's
`workers`; none set, no ceiling) leaves room for beside the live headless runs. The rest wait for a slot: they are not
launched now, and they stay marked to dispatch again. Any task the readiness rule or the double-dispatch guard refuses
is named with its reason and never launched. Confirming launches each task that starts now through that same headless
path (`_task_headless … decide`), named to the shared admission (`ORBIT_ADMISSION_BY=backlog` with the ceiling,
lib/morse/admission.mjs), so a task a live run, a drain or Morse already holds is refused for it at launch. Cancel or
Escape launches nothing. This is the operator's own dispatch (AGENTS.md: dispatch is the operator's), a one-off launch of
what was marked; it is not a drain, and it leaves DRAIN and Morse's coordinate stage as they are. Spec, in
`tests/ops-backlog.test.mjs`: "marked ready tasks dispatch from one review and respect the ceiling".

The lens description under the tabs wraps to the list pane's width, so it is never cut off. A row whose task
records who minted it (its `origin`, docs/CONFIG.md) ends with `by:agent` or `by:operator`, so typing `by:agent`
narrows any lens to the tasks agents minted.

**Interaction budgets** (operator decisions of 2026-10-27; `tests/ops-latency.test.mjs`, the median of at least 20
runs over a backlog of 50 open and 500 archived tasks; [research/ops-latency.md](research/ops-latency.md)): a lens
switch (tab, shift-tab) draws in under 60 ms and a row's preview in under 60 ms, neither starting node. Every draw
(the first, a lens key's fallback, ctrl-r, a resize and the live scan) writes every lens (`rows.<lens>`,
`header.<lens>`), every row's preview at the pane's width (`preview.<id>`; `map.<id>` for the blocker map's rows)
and that width (`pwidth`) into the view's cache, and the keys serve those files with `ops_view.sh lens` and
`ops_view.sh task` (9 ms and 15–20 ms). A file the draw did not leave (a resize before the next draw, a row with no
summary or criteria, a cache from before the draw) falls back to `backlog_view.mjs` for that key alone, which
draws the lens or the preview as before (a node start, about 120–170 ms).

**The preview** (`backlog_view.mjs preview`, at the pane's width, `$FZF_PREVIEW_COLUMNS`) reads at a glance,
top to bottom: the id, type code and title; status, owner, points and stream on one line, with who minted it when
the task records that (`minted by run <run> unit <n>`, or `minted by the operator`); **Waits on**, each
open dependency with its status and title (or "nothing"); **Blocks**, the open tasks waiting on this one, from
`unblockers` (or "nothing"); **Acceptance met/total**, each criterion on one line, ✓ met or · not yet, its id and
its text cut at the width; then the summary's first paragraph and "enter for the full task". The summary is
Markdown, drawn low-fi by `ops/markdown_view.mjs` (below, "Markdown in the views"): the task file's hard wrap is
undone (its lines joined into paragraphs, blank lines and list items kept) and re-wrapped at word
boundaries, so no line is longer than the pane and fzf never wraps one again. It is drawn from the `list --json`
rows the view already cached; a row that carries no `summary` and no `acceptance_criteria` (a project whose own
CLI gives neither) shows `the backlog CLI show <id>` instead, wrapped to the pane.

**The blocker map.** On the map lens the preview is the map, at the pane's width, the selected blocker marked ▶:
the cycle banners, the quadrant table, then the top-down flow of the selected blocker's group (the tasks joined to
it by waiting). `backlog_cli.mjs map` prints the same for the whole backlog: banners, table, then every group's
flow, at `--width` (else the terminal's). All of it is drawn from one set of facts (`ops/backlog_map.mjs`: the
ranked blockers, every edge between open rows and every cycle) by pure renderers (`ops/backlog_map_render.mjs`).

- **Cycle banner.** Tasks that wait on each other in a ring can never start. Every render opens with one banner
  per ring, naming it in order, each task waiting on the one before it: `⟳ CYCLE  T-X → T-Y → T-Z → T-X`, then
  `none of these can start: one depends_on must be broken`. Their tasks leave the four quadrants for the cycle
  bucket, and their points count toward no other blocker's impact.
- **Quadrant table.** Rows major (frees 5 or more points) and minor, columns easy and hard to clear, and a cycle
  row when there is a cycle. Each blocker sits in its cell with its id, kind, points freed and title, and says
  whether it can start: `ready to start`, `blocked on <ids>` (the open tasks it waits on itself), `in a cycle`, or, once
  the live scan has landed, `in flight: <where>` (`batch <batch> unit <n>`, `an agent working`, `a worktree, no
  agent` or its started status) for a blocker already in the In flight lens: no one should start it again. An empty
  cell shows `—`. Under 54 columns it is one column with a heading per quadrant.
- **Top-down flow.** The tasks that can start are at the top, and each task sits one layer below the deepest task
  it waits on. Each connected group is laid out on its own; groups sit side by side when they fit, the one holding
  the highest-ranked blocker first. Boxes are 24 columns wide. The legend:

  | Mark | Means |
  |---|---|
  | `┏━┓` heavy border | a blocker, with its quadrant and the points clearing it frees (`major·easy frees 11`) |
  | `┌─┐` light border | a task that only waits; a list box (`7 waiting tasks`) folds the tasks that wait only on one parent, with nothing waiting on them, when more of them than fit side by side |
  | `╔═╗` double border | a task in a cycle |
  | `│ ├─┐ ▼` line | the box below waits on the box above: drawn between adjacent layers only where it cannot be misread, one parent fanning out or several merging into one child, never overlapping another line |
  | `↑ <ids>` | every other task this one waits on, written in its box |
  | `⟳ <id>` | the wait that closes a cycle (where the layout breaks the ring), written in the waiting task's box |
  | `ready` / `blocked` / `cycle` / `in flight` | the lens's tag: waits on no open task, waits on open tasks itself, is in a cycle, or is in flight (a live batch run will take it, an agent or worktree has it, or it is started); a blocker in flight ranks after the free ones of its quadrant, so the top row is one you can dispatch |

  Every wait appears exactly once, as a line or as a label.
- **`map --json`** gives the facts, `{ blockers, edges, cycles }` (docs/CONFIG.md). **`map --mermaid`** prints a
  top-down Mermaid flowchart (`flowchart TD`) of the same facts, which GitHub renders in pull requests and
  Markdown: every wait as one arrow, blockers styled by quadrant, tasks that only wait plain, and cycle tasks and
  their arrows amber and dashed, under a banner node per cycle.

**Progress in flight.** A criterion's mark (`done: true` in the task file) is set where the work happens: the
dispatched agent runs `<backlog cli> ac <id> <AC-id>` in its own worktree as each criterion comes to hold and
commits the mark with the work that met it, so the marks land in the pull request that closes the task and
tracking progress costs no pull request or CI run of its own (the dispatch brief and `chain/briefs/BACKLOG-UNIT.md`
say so; a backlog CLI without `ac` gives no `mark_with`, and its brief says nothing of marks). The view reads
those marks before anything is pushed: the live scan (`_backlog_live`), for each local worktree that holds a task,
runs the project's backlog CLI `list --json` with that worktree as its working directory and keeps each held
task's marks in `live.json`. The preview and the full view of an in-flight row then take its marks from there, over
<base>'s, and say where they came from under the Acceptance heading: `progress: from ~/…/<worktree>`; `progress:
not on this machine` for a row whose worktree is not here (<base>'s marks); `progress: main's marks; the backlog
CLI failed in …` when that worktree's CLI failed, which stops nothing else; `progress: scanning…` until the scan
lands. A row not in flight shows <base>'s marks with no progress line. The In flight lens shows each row's count
met next to its points.

**Found work during dispatch.** A dispatched Claude or Codex agent follows the repository's found-work
authorisation (in yolo, mint without asking). For work outside its assigned task, it runs
`<backlog cli> new "<title>"` (`orbit config get backlog.cli` names the CLI) in its own task branch and worktree.
It chooses a kind and fills the task file from that kind's template: summary, acceptance criteria covering the
required tags with checks, tests from "Tests that prove it", and points. It lists each new task's ID and title
in the PR body under "Found work" and commits the new task in the same pull request as the assigned work.
The discovery lands with no extra CI run; the next dispatch or plan can pick it up. The agent then carries on
with its own task. Minting found work keeps the execution role and ask rules; it opens no separate MINT
session or pull request. BATCH units also follow their run's mint authorisation and program mint-slot caps
(`chain/briefs/AGENT.md`, step 5).

**The full view** (enter, `_backlog_open`, `backlog_view.mjs full`) is the whole task, full screen and
scrollable, wrapped to the terminal's width: the same head, every criterion's whole text with its check
command, the whole summary and the task file. Its footer says `d dispatch · o open file · esc back`. `d` takes exactly the
path enter took before: `_task_pick`'s guard, its refusals, then the agent choice.

| Full task view key | Action |
| --- | --- |
| `d` | Dispatch through the guard and agent choice. |
| `o` | Open the cached ledger's task file in the system viewer; keep the full view open. |
| Esc / ← | Return to the list. |

**Sync before the pick**. Before it draws, the view brings the main checkout level with
`origin/<base>` (`_main_sync`: fetch, then fast-forward only, as PULL does), whichever agent the pick goes to,
so the rows are the ledger as <base> holds it. A checkout it cannot sync (the fetch fails, it is off `<base>`,
it has local changes, or local commits that cannot fast-forward) still opens, for inspection only: the header
says why, and `d` dispatches and continues nothing from it, for Claude or Codex. There is no "dispatch
anyway": PULL, or tidying the checkout, brings it level. A Claude launch syncs once more, in case <base>
moved while you chose the agent.

**Counts.** The view header shows each lens's count, the current lens lit, and the menu row shows them once
the menu's background build has them: `📋  BACKLOG  12 ready · 99 for you · 25 in flight, 3 waiting on you · 21
blocked`, shortened to fit the list (see "Fitting the list"). The BACKLOG pane leads with the same line, then who is waiting on you and the first rows of Ready to
dispatch and For me.

**No double dispatch.** `d` on any task first asks the guard (`_backlog_guard`, judged by the hand-out rule):
a task a live agent holds is pointed at (where the agent is, and for a background session that it is in
`claude agents`; the `wt` picker goes to its worktree) and never dispatched a second time; an in-flight task with
no live agent is continued; a closed, BLOCKED or DEFERRED task, one with unmet prerequisites and a stranded one
are refused with the reason. While the live agent scan cannot run, every dispatch is refused, naming the error the
scan last wrote. A free task, or one of your own, goes on to the agent choice as before. A live agent
holds a worktree as `wt clean` reads it: its own folder or a process it started there always; work by path (an
edit, a workdir, a `cd` or a writing/unrecognized `git -C`) only while its turn runs and the touch
is in that transcript's current turn or the last 30 minutes. Unreadable turn boundaries or touch timestamps
retain the hold. Non-git commands such as `make -C` and `tar -C` create no by-path hold. Simple `git -C` inspections
with allow-listed read-only subcommands and options (status, log, show, diff, rev-parse, branch listing and stash list)
hold nothing when the whole command list consists of these inspections. Mixed writes, shell setup, unknown
options, config overrides and complex shell forms retain every target; `cd` always counts.
A tool call a hook or guard refused never ran, so it holds nothing. A missing transcript or rollout holds nothing
either; one that cannot be read (a file where the Claude projects folder belongs, a folder where a transcript does)
leaves those holds unknown, so the scan fails naming it (`hold scan incomplete: cannot read …`) and `wt clean`, the
dispatch guard and a launch refuse until it reads again. An agent inspecting another task's worktree
still follows the repository's isolation rules: read its files by path instead of running `cd` or `git -C` there.
Dispatch itself is interactive and the
operator's: the pick and the agent choice are fzf pickers, and a Claude dispatch first syncs the main checkout.
A continued Claude task resumes its background session with the current task brief when Agent View lists a finished
row for that worktree. If several rows finished there, Orbit uses the first one with a session ID. A live row
blocks the launch. A new dispatch, or a continue with no background row for that worktree, starts a new session.

**Tasks a batch run will take.** A task named in a batch plan's unit (`scope.tasks`, docs/BATCH.md) belongs to
the run, but until that unit's agent starts it the task is TODO on <base> with no worktree or agent. The live
scan (`backlog_view.mjs live`, through `ops/batch_claims.mjs`) reads the runs under `CHAIN_RUNS_DIR`, else
`<main checkout>/.orbit/chain`, and for each live run (`runIsLive`: its last lifecycle event is `supervisor-start`,
its supervisor PID is alive, and its program has not logged `run-ended`) takes every unit from its first unit
on that has not ended: its `scope.tasks` ids
(a `scope.pool` unit names none) go into `live.json` as the run's claims. Such a task is in the In flight lens
with the 🧩 batch tag, not in Ready to dispatch, counts in flight on the menu row and header, and reads `(in
flight)` where a Blocked row waits on it. The guard refuses it, from the list and from the full view (enter, `d`):
`BF-… is in batch program-plumbing, run program-plumbing-2026-10-06, unit 4: the run will take it`, and so is one
the run's worktree already carries while no live agent holds it (`… has no live agent`): a live agent there is
the run's, so the guard points at it as usual. Plans stay
under `batches/` after a run finishes, so only a live run counts: once it ends, or its unit does, a task it left
TODO is dispatchable again. A run dir the scan cannot read (a bad log, no plan) is skipped and named in
`live.json`'s `batchErrors`, and so is a runs dir it cannot list (a file in its place), by its path; a missing
runs dir is no runs. The scan still finishes, but while one is named (other than the launcher's `launch.lock`
directory) the holds are unknown, so the guard refuses dispatch and REFRESH refuses to run (`batch holds
unavailable: …`).

**Tasks a program has planned.** `ops/program_claims.mjs` reads `CHAIN_PROGRAMS_DIR`, else
`<main checkout>/.orbit/programs`, separately from live batch claims. Every remaining task in an unfinished
stage of a non-terminal program is held, including an unstarted stage or a started stage between member runs.
BACKLOG shows it In flight as `planned in program <id>, stage <stage>` and excludes it from Ready to dispatch.
The hold ends when the program becomes terminal, the stage logs `stage-end`, or the task is DONE, routed,
skipped, superseded or transferred away from that stage. Unreadable program state or logs appear in the header
and `live.json`'s `programErrors`; dispatch refuses until the scan succeeds.

To hand a reserved task outside the program, use `orbit dispatch <id> --headless --provider claude|codex|mirror
--outside-program`, or press `d` in BACKLOG and type `outside-program <id>` at its confirmation. This overrides
only the program reservation; live agents, live batch runs and other dispatch refusals still apply. A starting
or unfinished member must end before an outside handoff. Before launching, dispatch records the task, stage,
time and worktree in a validated `task-dispatched-outside` program event. The stage's next start drops that task
as `dispatched_outside_program`, naming when and where in its pre-flight and drop paragraph; `program status
--json` exposes the events in `outside_dispatches`. If the provider fails to launch, the recorded handoff remains
visible and conservative: retry in that worktree with the explicit override. The program's own start still
checks live batch claims and pending members, so it is not blocked by its own reservation.

Background in-flight holders name their provider: Claude uses `Agent View (claude agents)` (⌘2);
Codex daemon tasks use `Codex background (codex agents)`. A background hosting mode alone does not imply Claude.

**Live tags and speed.** The ledger rows draw first, from four read-only queries run side by side (`list`,
`list --actionable`, `blockers`, `unblockers`); the live scan (`_backlog_live`: `_wt_tasks` per worktree, the
local branches, `agent_holds.mjs`, the stranded scan) runs in the background and the view's tick reloads once
it lands, so the in-flight tags fill in by themselves (`…  scanning` until then). On one real open on
2026-10-02 the rows drew at 1.8 s and the tags filled in at 3.9 s.

**Read-only.** Apart from that fast-forward, the view writes nothing to the repo, the backlog or a cache inside
the repo: its ledger, live facts, rows and header go to a cache folder under `$TMPDIR`, removed once the pick is
done. The only other write it can lead to is the dispatch it hands to `_task_pick`. Out of scope: batch seeding or overlays, a ledger claim
field, any persisted dashboard, and any change to the CLI's meaning of actionable.

**ctrl-u: `/unblock`, what holds the backlog back.** The key runs `ops/unblock.mjs`, which cuts
`chore/refresh-unblock-<YYYY-MM-DD>` from fresh `origin/<base>` into the worktrees root, as MINT cuts its
worktree. A second press the same day fetches and prints how many commits the day's branch is behind
`origin/<base>` without moving it, reusing its worktree and answers so far. If fetching fails, it warns with
the reason that the branch may be behind and continues offline. It then opens a Claude tab there on
`/unblock` (`plugin/commands/unblock.md`). The session ranks the holds with
`ops/unblock_queue.mjs`: BLOCKED rows, decisions waiting on you (the For me lens's decide group) and the open
rows those wait on, each by how many open rows answering it frees (`unblockers`, direct and transitive). Holds
that interact, one waiting on another or sharing a waiting row, form one cluster and are asked together. It
then asks cluster by cluster, highest impact first, one question at a time, phrased for the kind of hold (is
the reason resolved, which option, approve, reorder or drop the prerequisite), and shows what each answer frees
as an indented tree. Each answer goes into its task as an `Operator decision (YYYY-MM-DD): ...` line, with the
status or owner change it implies (BLOCKED to TODO, owner you to agent). You can stop at any point and keep the
answers given so far. It ends with the backlog CLI's lint and one consent question listing every task it
changed; a yes commits only the task files, pushes, opens one pull request and merges it once its checks pass
(on Orbit itself, a pull request touching only `backlog/` runs the backlog lint instead of the full matrix). It
never implements a task. `/unblock` works in any session in an adopted repository, but edits only on such a
branch; elsewhere it says how to start one. A project's own `commands.refresh` (REFRESH) is untouched. The
blocker map lens ranks the same graph by points and effort instead, without asking anything.

## Beam (Mirror) dispatch

The agent choice after `d` (or `task`) offers **🪞 Beam (Mirror), new tab** beside Claude and Codex: the task runs on
Reflection's Beam through Mirror, Reflection's coding agent (`mirror`), with Reflection's own API as the default host. Mirror
is the harness, Beam the model; nothing here calls Claude or Codex, and nothing falls back to them. `task mirror-tab`
dispatches the same way from the shell, and `task mirror` prepares the same run for this shell (the command is
pre-typed; enter starts it). The facts Orbit relies on, with the version checked, are in
[PROVIDERS.md, "Mirror native adapter"](PROVIDERS.md#mirror-native-adapter).

**Prerequisites, checked before anything is cut or reserved** (`ops/mirror_dispatch.mjs ready`): `mirror` on PATH
(the pinned release: `uv tool install reflection-mirror==0.1.1`); `REFLECTION_API_KEY` in the dispatching shell (its
presence is checked, never its value; Mirror reads it); the endpoint is fixed at
`https://api.reflection.ai/openai/v1`; and Mirror's usage notice accepted once by you (`mirror` interactively, anywhere). A missing piece refuses
the dispatch with the fix named, in the view, and nothing is cut, reserved or launched. Installing Mirror or getting
a key is yours to do; no test or command does it.

**What the dispatch does.** The same steps as Codex's: the guard, existing work found and continued, the task
worktree cut under the project's worktrees folder from fresh `origin/<base>`, the shared task brief in its Mirror form
(`task_brief.mjs mirror`: the first turn is unattended, approvals and questions come in the interactive view), the
program handoff, and the worktree reserved with Mirror's lasting lock (`orbit:session=mirror:<ms>`; Mirror runs no
claim hook). Then `ops/mirror_dispatch.mjs prepare` writes the launch record and the brief, and the new tab runs
`_mirror_run <worktree>`, which:

1. **Trusts the worktree for Mirror, on your behalf.** Mirror runs `exec` only in a folder you opened it in once.
   Every dispatch cuts a fresh worktree, so Orbit records that trust itself (an agent decision, EN-MVOJ0ANQA7FO),
   only for a linked worktree of the adopted repository and only once you have accepted Mirror's usage notice
   yourself, and says so in the tab with the undo: remove the folder from `trusted_directories` in
   `~/.mirror/config.json`. Any other folder is refused: open `mirror` there yourself.
2. **Runs the brief as one unattended turn**: `mirror --no-update --api reflection --model Beam-1.0-501B-A23B
   --approval-mode <mode> exec -`, the brief on stdin, through the adapter. Mirror's interactive session takes no
   prompt from the command line (a positional argument selects `exec`), so this is how the brief reaches it. The
   mode is `approve` (a tool call that needs approval ends the turn) or, in yolo, `auto` (every tool call approved;
   `plugin/lib/autonomy.mjs`). The tab shows Mirror's own lines (`mirror: session <id>` first), each step as Mirror
   records it, and the final answer; Ctrl-C ends the turn early. Closing the terminal (SIGHUP) ends
   the turn and its process group, settles the dispatch record, and skips the interactive view. `exec` prints nothing between those lines, so
   `ops/mirror_progress.mjs` follows the conversation in Mirror's agent store every two seconds and writes one line per
   step: the time, the model's reasoning (`·`), the command or file (`$`, `read lib/a.mjs`), a failure (`✗ exit 1:`),
   a failed model request (`!`) or a compaction (`~`). After a minute with no new step it says it is waiting on the
   model. When the turn ends, one line gives its duration, tool calls, failures, model requests and tokens; Mirror
   records no dollars, so none are shown. This reads only, keeps nothing and strips terminal control characters from
   what it prints. A store it cannot read never affects the turn: after five failed reads in a row the tab says the
   feed is unavailable. The feed is in this tab only; headless dispatch and BATCH units do not print it.
3. **Opens that conversation interactively**: `mirror --no-update --api <recorded host> --model <id> --conversation-id <id>`
   in the worktree, whether the turn answered, failed on an approval or was interrupted, so you continue, approve and
   ask in Mirror's own view. No approval mode is passed here: Mirror would save it as your default.

A turn that starts no conversation (no key, the hosted route refusing, consent) ends the dispatch with the reason
and the fix, opens no view, and releases the reservation, so the next dispatch is not refused as held.

**Identity, status and holds.** The launch record under `<main>/.orbit/mirror/<worktree name>-<hash>/`
(`record.json`, `brief.md`, `resume-brief.md`, the adapter's `mirror-stdout.log`, `mirror-stderr.log`,
`mirror-exit.json`) names the task, worktree, provider, model, Mirror's conversation id, the current pid and phase.
`node ops/mirror_dispatch.mjs status --dir <worktree> [--json]` reads it back as `prepared`, `running`, `exited` or
`unknown`: a pid is the session's only while that process's command line is Mirror's, so a pid the system reused is
`exited`, and one `ps` cannot read is `unknown`. The holds scan (`ops/agent_holds.mjs`) counts a live `mirror`
process (seen through its Python interpreter) as a Mirror agent holding its worktree and what it started, so
BACKLOG's in-flight tags, the WORKTREES view and the dispatch guard treat it as they treat Claude and Codex; its turn
state has no source Orbit has qualified, so it reads as unknown, never idle. The tab is titled `🪞 <task>` and keeps
that title: no watcher follows Mirror's state.

**Resume.** NOT LANDED (`r`) and the WORKTREES view (`r`) offer `mirror` beside `claude` and `codex`. For a
worktree Mirror held, `stranded_resume.mjs` reads the launch record and checks its conversation against Mirror's own
store (`~/.mirror/cli.db`: started in this worktree, with this model); the tab then opens exactly that conversation
and shows the resume brief, saved beside the record (`resume-brief.md`), since the interactive session takes no
prompt. A conversation the store cannot confirm refuses with the reason; it never picks the newest conversation or
another harness's. `R` (or ctrl-f in BACKLOG) starts fresh on purpose: a new unattended turn on the task record,
then its view. Choosing `mirror` for a worktree Claude or Codex held starts fresh the same way.

**Closure and actuals.** `backlog_cli.mjs done` in the worktree records `{ session, harness: mirror, model, usage }`:
the record named by `ORBIT_MIRROR_RECORD` in Mirror's environment, else the worktree's own record while Mirror's lock
holds it; the model Mirror's records name (the launch's when they name none); the four token buckets summed once per
record from `~/.mirror/state.db`. Cost is never known. Repeating `done` writes the same snapshot; unreadable records
leave usage absent and warn; a record of another worktree is never this closure's
([backlog/README.md](../backlog/README.md)).

**Headless and BATCH.** `orbit dispatch <id> --headless --provider mirror` (EN-MVOJ0ATHSDVY) does what the Claude
and Codex forms do (the guard, the main checkout pulled, the worktree cut or continued, `npm ci`), checks Mirror's
setup first as the BACKLOG dispatch does, trusts the task worktree on your behalf the same way, then runs the brief as
one unattended `mirror exec` turn through the adapter, detached, with `--approval-mode auto` in yolo and `approve`
otherwise; nothing opens interactively and the turn is not resumed unattended. The run folder
(`<main>/.orbit/dispatch/<run>/`) holds the brief, Mirror's lines (`stderr.log`), the final answer (`final.md`) and
`exit.json` with the adapter's state (`answered`, `failed` with its reason, `interrupted`, `unknown`); `run.json` and
the Ops launch record carry the conversation id once Mirror prints it, so `orbit dispatch status`, the WORKTREES and
NOT LANDED views and a closure read it as for a BACKLOG dispatch. SIGTERM to the run's pid ends the turn within the
adapter's bound. The bounded `--version` probe adds `cli_version` when readable; `exit.json` retains the model,
hosted provider, host, native session and known version, with final token usage when the native store is readable
and `cost_usd: null`. BATCH units on Mirror are [BATCH.md, "Mirror workers"](BATCH.md#unit-providers).

**Not covered, and said so.** No plugin hook runs in a Mirror session: the git hooks and the commands'
own refusals hold, the brief and AGENTS.md carry the rest ([PROVIDERS.md](PROVIDERS.md#which-guards-cover-a-session)).
Orbit bounds Mirror's native child agents only by the worktree it runs in and the brief's rules; it does not police
them. Read-only modes (SEEDLING, Einstein, Socrates) do not offer Mirror. Tests: `tests/mirror-dispatch.test.mjs`,
with a fixture `mirror` that reproduces exec's printed contract and its store row, stub `claude` and `codex` asserted
never to run, a scratch project and a temporary HOME; no model is called.

## Let Orbit decide in the dispatch chooser

In BACKLOG, open a task with Enter and press `d` (or use `task`). Alongside the explicit agent choices,
**Let Orbit decide (<model> · <effort>)** starts one routed headless task using the existing headless dispatch path.
It opens no agent tab and cannot ask interactive questions. Follow it with `orbit dispatch status`,
`orbit router report` and `orbit router usage show`.

The recommendation uses the task and current routing eligibility, without paid advice, a new plan or a launch.
The preview waits up to five seconds. Missing inputs show `recommendation unavailable`. When a gate blocks the
recommendation, the row names the harness, gate and verdict or reason. The line above the picker also names the
model and effort and gives the gate's recorded evidence when available. Use `orbit router gate show` for the full record.
Selection requires current automatic routing and activation. Dispatch rechecks the task, permissions, grants and budgets after
preparing its worktree; its final model may differ from the preview, including after optional routing advice.
The standard headless fallback remains Codex when no decision can be built. This row is the only one that lets the
decision choose the harness. The Claude, Codex and Beam (Mirror) rows keep their interactive behavior and pin the
harness they name: under automatic routing the Router is asked within that harness (`--harness`) and chooses the
model, and a decision for another harness refuses the launch (`site-harness`) instead of starting it. Escape cancels
without starting work.

## Gemini in the dispatch chooser

**Gemini (via Antigravity), headless** opens a profile picker with `carbon-medium` first, followed by the other
Gemini profiles (`hydrogen-low`, `hydrogen-xhigh`, `neon-high`, `neon-xhigh`, plus `-sub-` subscription profiles),
running the same command as `orbit dispatch <id> --headless --provider antigravity --profile <profile>`. Highlight a
profile row to see its model, effort, readiness, and any `.codex` project-control or setup refusal before cutting a
worktree. Enter rechecks readiness and runs one unattended `agy` turn in the activation's dedicated Google worker
home. This requires yolo for the repository.

## Headless dispatch: orbit dispatch --headless

`orbit dispatch status` adds a **Verdict** column from the same lane reader. Only the newest run per task
has a current verdict; earlier runs read `superseded`. Its JSON rows add `verdict`. An unreadable source prints
`lanes: unavailable` and the reason. JSON keeps its array of runs, adding `lanes_unavailable` to each row;
with no readable runs it returns `{ unavailable, runs: [] }`. Other readable run facts remain visible.


`orbit dispatch <task-id> --headless --provider claude|codex|mirror|auto [--note <file>] [--outside-program]` dispatches a backlog task the way
the BACKLOG view's `d` key does. `--provider auto` lets the Router choose the harness (falling back to Codex when no
automatic decision can be built) and refuses `--profile`. `orbit dispatch <task-id> --headless --provider antigravity --profile hydrogen-low|hydrogen-xhigh|carbon-medium|carbon-high|neon-high|neon-xhigh`
(or their `-sub-` subscription counterparts) runs a pinned Gemini 4 profile through Google's `agy`, one unattended turn under yolo only
([ROUTER.md](ROUTER.md#practical-unattended-routing)); Antigravity has no unpinned form. The operator can run it from their terminal, script or cron job.
Their unattended launchers include `orbit drain` and the Morse host. In every routing mode, the command refuses
a direct launch from an agent session's shell before pulling or preparing a worktree. The session uses
`orbit backlog ready` and hands the operator a ranked list, as described in [AGENTS.md](../AGENTS.md). The one
exception is an interactive PM session (`ORBIT_SESSION_ROLE=pm`) where the main checkout's `.orbit/config.json` sets
`pm.allowDispatch: true` ([PM.md](PM.md#orchestration-authority)): its launch is admitted as the launcher `pm`
(`ORBIT_ADMISSION_BY=pm`, through the shared admission lock, recorded as `admission_by` in `run.json`), and the worker
it starts inherits neither the role nor the launcher. A PM session without the flag is refused like any other.
For an admitted caller, the shell layer's `_task_headless` (`ops/agents.zsh`) performs the following steps.

1. **Pull.** The main checkout is fast-forwarded to `origin/<base>` (`_main_sync`); a dirty or diverged one
   refuses, as in Ops.
2. **Guard.** The same double-dispatch guard (`_backlog_guard`): a task a live agent holds, or a closed, blocked
   or stranded one, is refused with exit 1 and nothing is started. A task in flight with no live agent is
   continued where its work is.
3. **Worktree.** Existing work (a worktree or branch carrying the id) is continued; else the task's branch
   (`task_brief.mjs --branch`) is cut from `origin/<base>` under `<main>/.claude/worktrees/`, for every
   provider, with the project's newWorktree command. `npm ci` runs there when it has a `package-lock.json` and no
current install (npm's `node_modules/.package-lock.json` missing or older than the lockfile).
4. **Brief.** The task brief's headless form (`task_brief.mjs`, its `headless` argument): it says no operator
   is at a terminal or watching, so a question has nobody to answer it and a session that waits is never come
   back to. The session routes what only the operator can decide and finishes the rest, and pushes only where
   `orbit yolo rules` prints rules. The Claude form also says it was launched inside its worktree, so it never
   calls `EnterWorktree`. `--note <file>` appends the file under "Note from the operator".
5. **Launch.** The worktree is reserved (`_wt_take`), then `ops/dispatch_headless.mjs` starts a monitor
   detached in a session of its own (so the dispatching shell or terminal ending kills nothing), which runs
   `claude -p --output-format stream-json --verbose`, `codex exec --json --output-last-message`, or one
   unattended `mirror exec` turn through the shared adapter in the
   worktree, with yolo's permission flags where yolo is on, `ORBIT_HEADLESS=1` (the ask guard refuses
   questions) and none of the caller's `CHAIN_*` variables or session role.

**`--provider` pins the harness.** Under `router.mode: automatic` the Router is asked for a decision within that
harness and may choose its model and effort; it never moves the run to another harness. A refused or held decision,
or one handed in for another harness (`site-harness`), refuses the dispatch with its reason on stderr, exit 1 and
nothing started; without current gate records the harness runs its fixed configuration, as at every automatic launch
site. The chooser's [Let Orbit decide](#let-orbit-decide-in-the-dispatch-chooser), `--provider auto` and `orbit drain --provider auto` leave the harness to the
decision. The last line says what started, read from the run's record: `dispatched <id> headless to Codex,
gpt-6.1-sol high in <worktree>: orbit dispatch status` (harness, then the model, effort and model provider Orbit set;
a harness on its own default model is named alone).

**Logs.** Each run has a folder under `<state>/dispatch/<task>-<time>-<tag>/`, where `<state>` is
`$ORBIT_STATE_DIR`, else the main checkout's `.orbit/`: `brief.md` (the brief as sent), `run.json` (task,
provider, worktree, Claude's session id for `claude --resume`, start time, the monitor's pid; `requested`: the
`--provider` harness and whether it was `pinned`; `launched`: the `harness`, `model`, `effort` and `model_provider`
that started, null where the harness's own default runs), `events.jsonl` (the provider's event stream), `stderr.log`,
`final.md` (the final message: Claude's result event, Codex's last message) and `exit.json` (exit code, signal,
end time). Before completion, the monitor writes `evidence.json`: `provider`, `model` when known, `ended`,
Claude `usage` (`input`, `cache_creation`, `cache_read`, `output`) and `cost_usd`, Codex `tokens`, and
`context_pct` (the last transcript context reading). Unknown measurements are omitted; unreadable telemetry
leaves identity and end time only. Mirror records the `tokens` and model its existing usage adapter supplies,
with no measured context or dollar cost. These are final session snapshots; task actuals capture the earlier
closure snapshot. Mirror publishes its conversation ID into `run.json` and its separate Ops Mirror record as
soon as the adapter receives it; its notices go to `stderr.log`, its answer to `final.md`, and its adapter
state/failure to `exit.json`. Mirror emits no provider JSON event stream. Codex's thread ID is in its
event stream; `run.json.session` remains null for Codex. Under `morse.codex: app-server` ([MORSE.md](MORSE.md), "Codex") the
monitor runs Orbit's managed app-server client instead: `run.json` records `codex_mode` and, once started, the thread id
as `session`; `events.jsonl` holds the server's messages and `exit.json` the turn's state.

**Status.** `orbit dispatch status [--silent-minutes <n>] [--json]` lists every headless run, newest first, as
`running`, `silent` (running, but nothing in its folder changed for `<n>` minutes: 20 by default, or
`ORBIT_DISPATCH_SILENT_MINUTES`), `exited` (with its exit code), `crashed` or `unknown`. A run is exited once its
final message or exit record is written, whatever its pid does, and its pid counts as live only while that process's
command line names the run's folder: a pid the system has since given to another process is never taken for the run.
A run with neither file whose pid is gone or reused is `crashed`: its monitor died before it could record an end, so
it is not shown as exited with an unknown code. The command line is read in a UTF-8 locale, so a folder path that is
not ASCII still matches it. A run whose pid lives but whose command line `ps` cannot read is `unknown`, never exited.

**Lane outcomes.** `lib/lane-outcomes.mjs` joins these runs to their tasks: one verdict for each task's newest run
across headless runs, drain attempts and interactive exits: `running`, `crashed`, `failed`, `unlanded` (exit 0 with
uncommitted or unpushed work and no pull request known), `ended`, or `unknown` with the reason when a record cannot
be read. It is derived on read from `<state>/dispatch/`, `<state>/drain/*/attempts.jsonl` and
`<state>/dispatch-tab/`, so a failure is known as soon as it happens and nothing has to be written, pushed or asked
of the project's backlog CLI. A verdict clears when the task reads DONE on the base, when a newer run of the task
exists, or when the worktree is gone and its branch landed ([DRAIN.md](DRAIN.md#lane-outcomes)).

**An interactive dispatch's exit.** An agent started in a tab (`claude`, `codex`, or Ops' dispatch into a tab) in a
task worktree of an adopted repository leaves `<state>/dispatch-tab/<launch id>.json` when it ends: the task,
worktree, provider, session (when the command line named one), exit code, the signal an exit code above 128 stands
for, and the start and end times. The tab wrapper (`_agent_launch`) writes it atomically, first in its exit path
and whether or not the tab watcher is alive (`ops/dispatch_tab.mjs record`). A session outside a task worktree, a
subcommand that starts no session and a `--bg` launch (which returns before the agent ends) leave none.

**How it differs from Ops' dispatch.** Ops' `task` starts `claude --bg` (watched in `claude agents`), Codex
in a Ghostty tab, or Mirror's exec-then-interactive conversation. A headless run has no tab,
no agent view and nobody to answer, so its brief says so; its record is the run folder above instead. Codex's
worktree goes under `.claude/worktrees/` too, as no tab opens in `ORBIT_WT`. Headless dispatch does not ask which
engine: `--provider` names `claude`, `codex` or `mirror`, and that harness is the one that runs. Headless Mirror uses Reflection by default
(`REFLECTION_API_KEY`) and the same setup/consent checks and task-worktree trust handling as the
[Beam dispatch](#beam-mirror-dispatch). Missing setup refuses before work is cut or reserved; it never
substitutes another provider. It runs one unattended turn, with no interactive phase or unattended resume.
An answered turn is not a completed task. Inspect the recorded result, then use the existing explicit
resume route if needed. Tests: `tests/dispatch-headless.test.mjs` and `tests/mirror-workers.test.mjs`,
with fixture providers on a scratch PATH, a scratch project and a temporary HOME; no model is called.

**The drain.** `orbit drain <EN-id>` ([DRAIN.md](DRAIN.md)) is a loop over this command: it starts
`orbit dispatch <id> --headless --provider <p> --note <file>` for each of an initiative's tasks as it becomes
free, up to `--workers` at once, reads the run folders above to tell a live run from an ended one, and takes each
task's evidence from `evidence.json`. It exports `ORBIT_DRAIN_ID` to the dispatch, which the session inherits, so
a task the agent mints is stamped with the drain. The guard in step 2 still decides every launch: the loop only
chooses what to try. It runs only under the project's recorded drain grant, and only when the operator starts it.

## PROGRAMS: status and run history

Programs are retired ([decision](research/drain-vs-program.md#decision)). Ops → **🧭 PROGRAMS** (in WORK)
keeps **Program status**, **Run history**, and the live batch tiles for inspecting existing work. It no longer
has a planning action. To run a set of tasks, use the **DRAIN** row or `orbit drain <EN-id>`
([DRAIN.md](DRAIN.md)). Each adopted project needs its own `drain.grant` before a drain can start;
Orbit's grant does not authorize drains in other projects. The `orbit chain program` commands, existing
program records, and BATCH keep working.

- **📊 Program status** stays open on a progress dashboard for the selected program. Its list shows each
  program's id and, beside it, the program's **state**, so a stopped, complete or stalled program is told apart
  from a working one at a glance (the id stays the row's key). One state a program, from the records
  (`programState` in `ops/program_watch.mjs`, pure over the status query). The words say who owns the next move,
  as [research/orchestrator-legibility.md](research/orchestrator-legibility.md)'s "Status surface" proposes:
  `working` means a run or a session is acting now, `parked` that code acts at a time the detail shows, `held`
  that the operator owns the next move, `stalled` that nobody does. In this precedence:
  - `complete` (dim): terminal, reason `program-complete`. Nothing more happens.
  - `stopped` (dim): terminal, the operator stopped it (`program stop`). Its open PRs stay open.
  - `ended: <reason>` (dim): terminal for any other reason (`budget`, `wall-clock`, ...).
  - `stopping` (yellow): the drain has begun (`stopping` recorded) and the last member runs are finishing.
  - `working` (green): a member run's supervisor is alive or one is starting (`working: member run <id> since
    <timestamp>`), or a boundary session is deciding (`working: boundary session · lease <n> since <timestamp>`).
  - `held` (input red): only the operator moves it: a logged `held` the wait names, a parked worktree wait, or an
    untimed HOLD (a spend cap). Its text starts `needs you` and names the reasons, since when and the one
    command that clears it (`needs you: route since <timestamp> · orbit chain program wake <id> --release <held
    id>`).
  - `parked` (dim): nothing runs, and a live waiter re-enters it at its next wake, rechecking any admission hold
    or worktree wait (`parked: headroom-memory · next wake <timestamp> by waiter <pid>`).
  - `stalled` (amber): not terminal, not stopping, and nothing will move it: no live member run, no live waiter or
    boundary (a waiter lost to a reboot, a boundary session that died without settling, a hold whose waiter is
    gone, a program initialised and never started, a wake that threw and logged nothing). Its text names what
    is gone (`stalled: waiter gone (pid <pid>) since <last event>`, `stalled: boundary gone (lease <n>)`,
    `stalled: no waiter`). The view only reads: it never repairs or ends a program. The detail names what is
    gone, the last event and the logged cause (or that none is logged), then `orbit chain program wake <id>`
    re-enters it (`--release <held id>` after answering a routed task), or `orbit chain program stop <id>` ends
    it if the work is abandoned.
  - `recorded` (dim): a committed `PROGRAM.md` with no local state, read from the record.
  - `unreadable` (amber): local state the status query could not read (a corrupt `program.json`).

  **The completion view.** A terminal program (complete, stopped or ended) has no next move, so its detail
  shows what it achieved (`completionDetail` in `ops/program_watch.mjs`) in place of the live-state lines
  (Next, Next wake, Gone, Waiter, Boundary, Last decision, Surfaced). The title, the outcome and the Units and
  Budget bars stay above it. The Budget line, the Updated line and the plan stay below it. It is a view over
  records already logged; it adds no event. In order:
  - the headline: the `State:` line with the terminal reason, then `Ran: <first event> → <last event> · <wall
    clock>`, over the program's log and its member runs' logs.
  - **Routed to you**, first because it is the only part that needs action. It lists the status's surfaced
    items (`surfacedItems`: open routes, holds, timed-out questions, held found work), each with the command
    that clears it, then every other task a `unit-end.routed` named. Each of those shows as cleared, with the
    status its backlog record has now (`cleared: DONE`, `cleared: TODO, no route`). With none of either, it
    says `Routed to you: nothing`.
  - **Run stats**: stages ended, member runs, units accepted, skipped and superseded, pull requests merged,
    boundary sessions, cost against the grant and cost per accepted unit.
  - **Tasks closed**: each `unit-end.closed` task with its PR and merge SHA.
  - **Found work**: each `task-minted` and `unit-end.minted` task, then each `minted` event the boundary logged,
    each task once.
  - **Faults and recoveries**: each `start-refused`, non-unit-cap `run-ended`, `health` (not already an ending's
    answer), `replan`, `unit-superseded`, `boundary-deferred` and `held` event, with the response the log
    records: the health that answered the ending, the `released` that freed the hold, the replan's outcome.

  A section with nothing in it is left out. The browser reads the backlog records for it, so a routed task
  closed after the program ended shows as cleared.
  The detail opens with `Program <id>: <title>` and its `Outcome:` when provided, followed by two bars
  drawn like the chain run tiles' (█ done, ░ left, sized to the preview): units closed of all units in the
  program (accepted, skipped and superseded count as closed), then budget spent (settled plus outstanding)
  against the grant, with a `Forecast:` line when there is one. After a blank line, the `State:` line, naming
  the same state and when it began (`State: stopped by operator at <timestamp>`, `State: complete at
  <timestamp>`, `State: working: member run <id> since <timestamp>`, `State: needs you: route since <timestamp>
  · ...`, `State: stalled: waiter gone (pid <pid>) since <last event timestamp>`), then the decision and `Waiting
  on:` lines, then the legibility lines from the status's facts (EN-MVHR832WI81B):
  - `Next wake: <ts> (in 14m) · by waiter <pid>`, `... · by boundary lease <n>`, `none: held for the operator`
    or `none: stalled`: who will act next, so a reader knows whether to wait.
  - `Last decision: <event> · <action or response> · <reason or code> · <detail> · <ts>`: the last recorded
    decision (`last_decision`); `next`'s own answer is not an event, so the `Next:` line keeps the ideal step.
  - `Surfaced: <n> open` with one line each, `<when> · <why> · <what clears it>` (open holds and their release
    command, routed tasks, timed-out questions, an unknown playbook code, held discoveries), or `Surfaced:
    nothing open`. It is the only line that asks anything of the operator.
  - For a stalled program, `Gone:` (the waiter, the boundary lease, or no waiter or boundary session), `Last
    event:`, `Cause:` (the latest logged event after the registration with a reason, code or detail, or `none
    logged`: BF-MVGHVB6CKJTP's case) and `Re-enter: orbit chain program wake <id>`.

  Then the `Budget:` and `Waiter:` lines. A terminal program has no `Next:` line: nothing is pending, and its `State:`
  carries the reason and time. A stored boundary lease adds `Boundary: running` or `Boundary: dead`, with its
  lease number and pid, using status's `boundary_alive` rather than assuming a recorded lease is live. Then
  `Updated HH:MM:SS · last event unit-end 2m ago`: when the preview was drawn (local time) and the newest event
  in the program's log and its member runs' logs, so a view that has not changed for a while reads as current,
  not stale. Then the plan as a timeline, stage by stage, each after a blank line, headed
  `Stage <id>: <title> · <state> · n/m units closed` (the stage the program is on marked `current`, earlier
  ones `done`, later ones `not started`) with its optional `Outcome:`; lane by lane two columns in, as `lane <i>
  · <plan> · <provider>/<model> · <state> · <waits on> · last ending: <run-ended reason> → <health response>`
  (the state one of running, startable, retry, held, frozen, pending or done);
  and two columns further in, every unit in plan order as `<mark> <n> <unit id>`, with a mark: `✓` accepted,
  `▸` in progress (open, on a live run), `·` open, `⊘` skipped, `↷` superseded, `✗` executed but not accepted.
  Its task ids and backlog titles sit beside the unit id when they fit, else one task a line under the unit id.
  A unit with a PR ends its row with `PR #n merged <sha>` or `PR #n open`, at the right edge so the PR states
  line up, and `PRs: N merged · M open` totals them. Under each unit, one dependency arrow for every task of
  another unit its tasks wait on (the backlog's `depends_on`, which the status query carries as
  `task_depends`): `← after unit <n> (<task id>)` in the same stage, `← after stage <id> unit <n> (<task id>)`
  for an earlier one. For a task the program does not hold, `task_depend_states` carries its backlog state:
  `← after <task id> (done before the program)` for DONE or WONTFIX, `← after <task id> (open, not in this program)`
  in the warning colour for any other state, and `← after <task id> (unknown)` when no backlog record is available.
  A unit with no such dependency has no arrow. The view wraps its own text on word boundaries at the preview's width
  (`FZF_PREVIEW_COLUMNS`), each continuation hanging under the text it continues (the title and outcomes after
  their label, a task's title after its id), and opens its preview with `ops_fzf --wrap no`: fzf's own wrap cuts
  a line at any character and continues it after `↳`. Live member runs follow, one line each as in Run history, then a metrics
  footer (accepted units, cost per accepted unit, first-pass share) and `Full JSON: orbit chain program status
  <id>`, which still prints the whole query. Its `Waiting on:` line shows the latest recorded admission hold for each
  eligible lane of the next stage, with codes and readings (for example `headroom-memory · memory pressure warn`),
  rechecks out of eight, and the waiter's next wake. A held program worktree adds its holder session, pid,
  age, rechecks out of eight and whether it is parked. The line also shows each of the program's logged holds
  (an active `held` event, the status query's `holds`): its reason and detail, scope, stage (`after stage <id>`
  for one that takes effect once that stage ends), lane and task when present, its age, and the command that
  releases it, `orbit chain program wake <program> --release <held id>`. `Next: start (held: headroom-memory,
  rechecks 1/8)` distinguishes a recorded hold from the ideal next action, and `Next: wait (held: route)` names
  the logged hold that keeps the program waiting. A later admission, completed stage or terminal program clears
  that admission explanation, and a `released` naming a hold drops it; with nothing held there is no
  `Waiting on:` line.
  A draining program's `State: stopping: <reason> since <timestamp>` and a terminal program's
  `State: stopped by operator at <timestamp>` or `State: ended: <reason> at <timestamp>` take their reasons and
  timestamps directly from the status records (`stopping`, `terminal`).
  The retired program queue ([PROGRAM.md](PROGRAM.md))
  shows on the same view, read from the status's `queue`: `Queued: <n> · next <file>` names what
  `orbit chain program chain <file>` queued to start when this program ends (or when a ticker's
  `orbit chain program chain --tick` finds no active program), with a refused head's error. When the operator's
  STOP ended the program, `Queue: suspended by STOP of <program> (<reason>, scope total) at <time>` follows, with
  the recommendation the terminal path wrote (`independent: looks independent, safe to resume`, or
  `dependent: depends on <X>, keep suspended`) and the one command that lifts it,
  `orbit chain program queue resume`. The view only reads the queue; no agent resumes it.
  Press **h** to choose a live member of the selected program, then **enter** to open Run history focused on
  that run. Back returns to Program status. With no live member the chooser explains the empty state.
  Program and stage text comes from the program snapshot; task titles come from the current backlog,
  including archived tasks. Missing task titles leave the IDs visible; absent outcomes add no empty line.
  The list combines initialised programs with every `PROGRAM.md` under the project's `chain.plans`
  directory (`batches/*/PROGRAM.md` in Orbit; `batches/` is the fallback without that config). A program
  with local state uses the live dashboard above and appears only once. Without local state, it is labelled
  **from the committed record**: titles and outcomes come from PROGRAM.md, the checklist reads each lane's
  plan, and task titles and statuses come from the current backlog, including archives. `✓` means all tasks
  in that unit are DONE today, `!` means a task is BLOCKED, `·` means other known statuses, and `?` means a
  missing task or no fixed task scope; each task's status is shown beside it. These marks do not assert
  historical acceptance by the program. REPORT.md supplies the recorded budget and program/stage metrics,
  including unknown costs and coverage; it is never recomputed from today's checklist. A missing or corrupt
  report leaves the checklist visible with an unavailable-metrics explanation. Record and report paths
  replace the live status command, and **h** explains that no live member exists. Committed records do not
  count as waiting to start. With neither source the view explains the empty state. Without a terminal or
  fzf it prints the statuses. Reading either source never initialises or restores local state.
- **📊 Run history** is the same browser as `wt chain --browse`: every member run and older standalone
  run, including ended runs, with selected-run events and live refresh. `wt chain [run]` remains a plain
  event list, and `orbit chain run status <run>` keeps its supervisor/script contract. It reloads when a run
  changed: its tick is `chain_watch.mjs --changed --runs <dir> --stamp <file>` over every run's `log.jsonl` and
  `run.json`.

Both browsers reload when what they show changed, and on Ctrl-r; not on a timer. Every 3 seconds fzf runs a
change probe through `bg-transform`: Program status's is `program_watch.mjs --changed --programs <dir> --runs <dir>
--stamp <file>`, a fingerprint (path, mtime and size) of each program's `program.json` and `log.jsonl` and each
member run's `log.jsonl` (a run whose `run.json` names the program). It compares that with a stamp file the view
creates as it opens and removes as it closes, writes it back, and prints `reload-sync(<draw> --rows)+refresh-preview`
only when it moved, nothing otherwise. The probe answers before the views' modules load (`ops/change_probe.mjs`,
node's own modules only), a stat of a handful of files on top of node's start. So an idle view keeps its scroll and
selection, and fzf's `loading ..` label appears only during a real reload. A change no file records (a supervisor
that died without logging, an age moving on) waits for the next change or Ctrl-r; the `Updated` line says how old
the preview is. Esc, q, Enter or ← returns to Ops without a toast.

PROGRAMS's menu pane and both browsers keep their preview position through a refresh. Scroll with the mouse
wheel or Shift-↑/↓; Shift-PageUp/PageDown moves a page and Ctrl-Home/End goes to the top/bottom. Reaching the
bottom pins the view there as lines arrive; scrolling up releases the pin. A shorter preview clamps the offset
to its last page, and selecting another program or run starts at its top. A line range under the preview says
what is visible and whether it is following. Ops uses `program_viewport.zsh` over the builder's
width-fitted `pane.__batch__`; focus reads without locking, and scroll keys take a short flock to publish
an offset/bottom pair atomically, without node. The builder clamps the offset before advancing the pane's
generation. The two standalone browsers retain `preview_scroll.mjs` and its rendered-content cache, so
scrolling reads cached content while change probes and Ctrl-r fetch fresh content. The cache is removed when the view closes; program and run files remain read-only.

`orbit chain program wake <id>` re-enters a parked program; add `--release <held id>` after answering its route.
The pane opens with live member-run tiles (next section). A `PROGRAMS · 1 waiting to start (memory)` header
and the same suffix on the menu row count initialised, nonterminal programs with no occupied member run,
including a program whose first run has not started. Reasons come from recorded admission holds, held
worktrees and the reasons of logged holds (a `held` event without its `released`, such as a planner's `route`
break: `1 waiting to start (route)`); unheld programs still count, without a reason suffix. Starting attempts and live runs are excluded
from this count. Held and stalled programs are counted again after it, with what holds them and what is gone:
`1 waiting to start (route) · 1 held (route)`, `1 waiting to start (memory) · 1 stalled (no waiter)` (the reasons
of a stalled program are `waiter gone`, `boundary gone` or `no waiter`). Live run counts remain separate. The
summary reads local state without sampling headroom.
Existing programs and runs remain inspectable even if chain configuration is later removed.

The standalone batch planner and direct run-start choices are retired from Ops. Existing
`commands.batchPlanBrief` settings remain valid but have no menu action. The old brief module stays available
for project integrations during migration; it is no longer configured by Orbit itself. Batch plan formats,
`orbit chain start`, run commands and supervisors remain the execution layer and support existing work.

Before a project's first real program, verify its landing procedure and both grants: `chain.programGrant`
(or an explicit `authorisation.md` beside PROGRAM.md) bounds the program, while `chain.standingGrant` or a
plan-specific grant bounds each member run. Program planning follows the repository's merge coordinator or
queue. Land the program and plans, pass `orbit chain program ready <program-file>` (including its dry run),
then initialise and follow the program decisions. Validate a small one-lane program through completion
before deleting the project's remaining standalone planner integration.

## PROGRAMS: live chain run tiles

While a batch orchestrator run is live (`docs/BATCH.md`), the Ops → PROGRAMS pane shows
where it stands, by itself, and the PROGRAMS row says whether it needs you. The menu header is
only ever the wordmark and the last action's result line.

**The tiles.** The pane opens with a tile per run: every live run, then any that ended in the last 12 hours
(`RECENT_HOURS`, so a run that ended overnight is still there in the morning), newest start first. Up to four
are tiles: a 2x2 grid when two 33-column tiles fit the preview's width (a 120-column terminal's preview, 68
columns, holds two), one per row when the pane is narrower.
Any further runs get one line each, their unit last so a narrow pane cuts that first.

```
Chain runs  2 live  ✋ 1 needs you
╭─ backlog-ledger-flow-2026-10-03-r2 ─────────────╮  ╭─ levy-sweep-2026-10-03 ─────────────────────────╮
│ 🚀 pushing                              🔒 lock │  │ ✋ needs you · the supervisor is asking you     │
│ ███░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 1/11   9% │  │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 0/4   0% │
│ unit 3 · PR #1141 · selection-and-holds         │  │ unit 1 · u1                                     │
│ pr-opened · 4m ago                              │  │ unit-start · 12m ago                            │
╰─────────────────────────────────────────────────╯  ╰─────────────────────────────────────────────────╯
```

A tile shows the run's state, units done of planned as X/Y with a percentage bar, the current unit with its
PR and plan unit (while handing over, the unit that ended, its PR and the next unit), a 🔒 lock badge, and the
last event with its age. A run that needs you has a red frame.

**The six states** (`runState` in `chain_watch.mjs`), from the run log, `run.json`, the run's
`authorisation.md`, the supervisor session's status and the lock. The first rule that holds wins. A run that
has ended is finished or stopped, nothing else.

| State | Rule |
|---|---|
| ✋ needs you | Live, and the supervisor session waits on you. Its Claude Code registry record (`~/.claude/sessions/<pid>.json`, `$OPS_CLAUDE_SESSIONS`, the source `tab_status.mjs` reads), found by the `supervisor-start` session id and a live pid, says `waiting` (a permission prompt or question), or `idle` for 2 minutes (`IDLE_GRACE_MS`): it ended its turn on a question in prose, as when a launch is refused and it asks you to run the line with `!`, and nothing but you wake it. Its background waiter reads `shell`, not `idle`. Or the run is blocked on a human: it has no `authorisation.md`, which `run.mjs next` reports as `blocked` `authorisation-missing` (a supervisor checks that before its `supervisor-start`, so this one is rare). |
| ✅ finished | Every planned unit is done (X equals Y), while the supervisor reports or after it stopped. |
| ✗ stopped | It ended any other way, and the tile names the reason: the agent logged `stop` with no other agent launched after it, the supervisor logged `supervisor-stop`, its PID is gone or unverified, or its program logged `run-ended`. Tiles also stop counting a run as live after its wall clock plus an hour. |
| 🔁 handing over | The latest `unit-start`, `unit-end` or `handover-ready` is a `unit-end` or `handover-ready`: from a unit's end until the next `unit-start`, the successor's launch and ack included. |
| 🚀 pushing | The current unit has logged `pr-opened`, or one of the run's agents holds the merge-coordinator lock, until `unit-end`. |
| 🔨 building | A unit has started (or the first unit is being set up) and has no PR yet. |

No earlier event told building from pushing, so `pr-opened` (`unit`, `pr`) joined the run-log contract
(`run.mjs` EVENTS and spec section 8.2) with this: the agent brief has each agent log it as soon as the unit's
own PR exists, and the hand-logged runs of September already used that shape.

**Progress.** X is the number of distinct units that logged `unit-end` (`run.mjs` `unitsEnded`: a recovered
unit counts once). Y is the plan snapshot's units in `run.json` from the run's first unit on (unbounded when
the last unit repeats), capped by `limits.unit_cap`, the count `run.mjs` stops at. The percentage is X of Y,
rounded, never above 100. A run with no `run.json` (from before it existed) reads `X/? units`.

**The lock badge.** 🔒 lock shows while `.orbit/merge-coordinator.lock` (in the main checkout, or
`$ORBIT_STATE_DIR`; the menu names that folder itself, so the shell's cwd does not matter) is held by one of the
run's agents: the lock is live by `merge-coordinator.mjs`'s own rule
(`lockTakeoverReason`: readable, not expired after 90 minutes, its pid alive) and its pid is a pid the run
launched (`agent-launched`) or a descendant of one, because the holder is the `merge-coordinator.mjs prepare`
process the agent's shell started. A foreign holder (another lane's prepare) or a stale lock shows no badge.
The coordinator holds the lock only from the moment the PR is ready to its enqueue, so the
badge is brief; `pr-opened` carries pushing the rest of the time.

**The row flag.** Row 8 reads `🧭  PROGRAMS · 2 live runs` while chain runs are live, `🧭  PROGRAMS · 2 live runs · 1 needs
you` in bold input red while any live run needs you. Waiting programs add `· 1 waiting to start (memory)` even
when no run is live, and held or stalled ones add their counts after it (`· 1 stalled (no waiter)`). The plain `🧭  PROGRAMS: status and run history` returns when no run is live and no program
is waiting to start. It never flashes.

**Live refresh.** `_ops_chain_watch` runs beside the menu's background build and every 3 seconds
(`_OPS_CHAIN_POLL`) rebuilds PROGRAMS's pane at the preview's width (`_ops_pane_width`, FZF_PREVIEW_COLUMNS as
fzf gives it in the shared wide layout, so no tile line wraps): `chain_watch.mjs --tiles`, then the row's
text. It publishes the pane whole and only when it changed (an idle run changes once a minute, as its age
moves on), with a new pane generation, and the tick (`ops_view.sh tick <cache> {1}`) refreshes the preview
once per generation while PROGRAMS is the focused row. The same refresh writes the live and needs-you counts
and `program_watch.mjs --summary` supplies the waiting program count and reasons. When any changes the rows
are redrawn so the flag follows. It reads program state and logs, run logs, `run.json`, `authorisation.md`,
the session registry and the lock file, and writes only to the menu's cache folder. While no run is live and
every program has ended, a reading can change only when a record is written, so the pane keeps it and looks again
when a run or program file's size or time changes, and at least once a minute; with a live run or an open program
it reads every pass, as before.

## DRAIN: an initiative, unattended

Ops → **🌪️ DRAIN** (in WORK, after PROGRAMS) is the menu's face of `orbit drain` ([DRAIN.md](DRAIN.md)). It reads
the drain state folders (`<state>/drain/<id>/`) through `ops/drain_view.mjs` and never edits a drain's records; the
one thing it writes is a drain's `STOP` file, after asking.

**The row.** One state a drain, from its files alone (`drainState`), in this precedence:

| State | From | Row |
|---|---|---|
| `unreadable` | `drain.json` could not be read | amber failure in the view; input-red menu alert and under FOR YOU |
| `complete` | the report says complete, the initiative is closed, or every leftover is now closed in the main backlog. DONE counts as landed since the drain ended and WONTFIX clears attention | plain: `· last <id> complete` |
| `ended` | the initiative is open and its report has failed, blocked or pending leftovers | plain row, with leftover counts in yellow in the pane |
| `needs you` | a live worker asked for input, or the ended drain has no readable report | input red, and under FOR YOU |
| `stalled` | not ended, and the loop's pid is gone (killed, a reboot); Enter resumes it | amber failure in the view; input-red menu alert and under FOR YOU |
| `stopping` | `STOP` is present; live runs finish | bold yellow |
| `holding` | the log's last `hold` has no `hold-cleared` after it | bold yellow |
| `working` | an attempt is `live` or `launching` | spinner colour, with landed of total |
| `waiting` | the loop is alive with nothing live | spinner colour |

One drain shows its own state (`DRAIN · working · <id> · 3/7 landed`); several show counts by state, such as `2 need you · 3 ended`. The menu
builds the row and pane once as it opens, as UNBLOCK's are; `<cache>/drain.row` holds `<level><TAB><label>`.
With no drain state folder the pane is static text and no Node starts, so a project that never drains pays
nothing at menu open.

**The pane** says what a drain is, lists each drain with a landed bar, names what a drain that needs you needs, and
shows the grant (`drain.grant` in the project's Orbit config) or that there is none.

**Enter** opens the drain list (`drain: an initiative, unattended`), running drains first, then ended ones, then
**＋ New drain**. Beside it, the detail refreshes every 5 seconds:

- a running drain: Landed and Spend bars, `State:`, `Heartbeat:` (tick and age, the loop's pid) and `Next:`
  lines, then each task with its state from `states.json` (landed, running with its attempt and age, waiting-pr,
  retry, failed, free, waiting, blocked) and its runs and cost, then holds, limits and the grant;
- an ended drain shows the report time and age. **Routed to you** lists outstanding failures and blockers.
  Route commands appear only for unresolved tasks outside the archive. Pending, Tasks closed, Found work, holds
  and limit warnings follow. The view reads current task statuses without rewriting `report.json`.

Keys: `enter` (stalled: resume; ended: open REPORT.md), `n` New drain, `s` STOP (asks, then writes `STOP`), `c`
`orbit drain <id> --check` in a pager, `R` REPORT.md, `o` the state folder, `esc` back.

**New drain** lists open EN rows whose delivery map names open members, with their counts; the preview is the scope
and grant, then `orbit drain <id> --check`, which launches nothing. Enter asks for workers (the grant's ceiling is the
default and the most it accepts), provider, a budget and wall-clock hours (both warn only) and, with either set,
`--hard`; then it confirms and starts `orbit drain <id> ...` in its own tab. Resume starts the same command with the
limits `drain.json` recorded. Without a grant, New drain says so and starts nothing.

Placeholders left for the first real drain carry the tag `DRAIN-TRIAL:`; [DRAIN.md](DRAIN.md#in-ops) lists them.
Tests in `tests/drain-view.test.mjs` cover the ended state, leftover fractions, Enter opening the report,
and config notices in cached panes. `tests/for-you.test.mjs` and `tests/pm-snapshot.test.mjs` check which
drains appear under NEEDS YOU.

## MERGE QUEUE: the merge queue at a glance

Ops → **🚦 MERGE QUEUE** (in MAINTAIN) shows what the project's merge flow is doing, so nobody has to find the terminal
an enqueue waits in. It is the project's `mergeStatus` command (docs/CONFIG.md), run in the main checkout with
`ORBIT_STATE_DIR` set to the main checkout's `.orbit`, whatever the shell's cwd. A project without one shows a
plain row and a pane that says so.

**The command's contract.** `<mergeStatus> --pane --width=N --row-file F` prints the pane at that width and writes
the row's advisory to F as `<level> <short text>`; `<mergeStatus>` alone prints the same status for a terminal.
The levels the row knows are `ready`, `busy`, `wait`, `fix`, `stale`, `unknown` and `stop`; `stop` means PR flow is
stopped. Which rules lead to which level is the project's own (its merge coordinator's), and the same status is
what its agents read before they enqueue.

**The row** carries the advisory's level and its short text: `🚦  MERGE QUEUE · ready`,
`🚦  MERGE QUEUE · busy · 1 queued · 1 preparing`, `🚦  MERGE QUEUE · fix · #1204 ejected`, and in reverse amber while PR
flow is stopped, `🚦  MERGE QUEUE · stop · <why>`; `unknown` is magenta. Before the first status is built it reads
`🚦  MERGE QUEUE: prepares, the queue and an advisory`. It never flashes.

**The pane** is the command's own output, then a short note of what the row is. **Enter** opens the same status
full screen at the terminal's width, redrawn every 2 seconds (`_OPS_MQ_POLL`, fzf's `every()`) until esc, q, enter
or ←; it reads only, and returns straight to the menu.

**Live refresh and cost.** `_ops_mq_watch` runs beside the menu's background build, as PROGRAMS's chain watch does,
and every 2 seconds rebuilds the pane at the preview's width, publishing it whole with a new pane generation when
it changed, and redrawing the rows when the advisory changes. The command should cache what it reads from GitHub
(about one query a minute), because it runs that often while the menu is open; closing the menu stops the watch,
so Ops makes no call while it is closed.

## MEMORY: browse the loaded index, inbox and Attention

Ops → **🧠 MEMORY** (in MAINTAIN) opens a searchable topic browser. Its cap band shows
`Index ███████░░░● 18.2/25 KB` and `Lines ███████░░░● 143/200`: UTF-8 size against 25 KiB and
lines against 200. **●** marks the cap; the band names the last whole line the loader sees. Rows past
either limit are counted as `N rows never loaded` in amber. This is the same conservative whole-line cut
as `orbit memory lint`, not a measure of a lesson's usefulness.

| Lens | Rows |
|---|---|
| Loaded | Index rows on or before the loader's cut, in index order. |
| Inbox | Pending rows in `MEMORY.inbox.md`, showing high, normal or low retention priority while awaiting consolidation. |
| Attention | One tagged line per reason, with the affected topic. |
| Archive | Markdown files in `_archive/`, excluding the proposed archive list. |
| Proposal | Proposed index rows, summary and proposed archive list; visible only while `MEMORY.proposed.md` waits. |

Attention names `✗ past the cut`, `✗ dangling link`, `· orphan file (no row)`,
`· hook over 80 chars`, `· stale: unchanged N months` and `· near-duplicate of <name>`.
Orphans are relative to the live index, so a topic waiting only in the inbox is still unindexed.
Staleness uses committed last-change dates from the memory folder's own git repository, with a six-month
default; set `memory.staleMonths` in `.orbit/config.json` to another positive whole number. Untracked topics
have an unknown date; local edits say `uncommitted changes` and are not tagged stale. Near-duplicates
use the capture validator's comparison of topic names or descriptions (normalised edit distance up to 20%).
These are reasons to inspect a topic, not automatic deletion decisions.

The preview wraps to the pane width: section, name, hook, type, description, UTF-8 size, last change in git,
the first twelve topic lines and its Attention reasons. Enter opens every line in a read-only viewer;
esc returns to the same lens. Without `MEMORY.md`, the browser explains how to start: write a topic with
`name`, `description` and `metadata.type`, then queue its row (see [MEMORY.md step 1](MEMORY.md)).
`OPS_MEMORY_DIR` selects another memory folder. Opening, filtering, switching lenses and reading topics only
read it; the snapshot and lens state live in a temporary cache outside the repository.

**Interaction budgets** (the operator's BACKLOG budgets of 2026-10-27, applied here; `tests/ops-memory-view.test.mjs`,
the median of at least 20 runs over sixty topics, the baseline printed beside each number;
[research/ops-latency.md](research/ops-latency.md)): a lens switch (tab, shift-tab) draws in under 60 ms and a
row's preview in under 60 ms, neither starting zsh or node per key. Every draw (`memory_view.mjs draw`: the first,
ctrl-r, a resize and the actions' redraws) writes the lens order (`lenses`), every lens (`rows.<lens>`,
`header.<lens>`), every row's preview at the pane's width (`preview.<id>`) and that width (`pwidth`) into the view's
cache, and the keys serve those files with `ops_view.sh lens` and `ops_view.sh task`, as BACKLOG's do. A file the
draw did not leave (a resize before the next draw, a cache from before the draw) falls back to the draw or the
preview command for that key alone, a node start, which the tab key also paid twice over before (a zsh sourcing
the shell layer, then node, with fzf holding the input meanwhile).

| Key | Action |
|---|---|
| tab / shift-tab | Next / previous lens, wrapping around. |
| type | Filter the current lens. |
| enter | Read the full topic; esc, q, enter or ← returns. |
| ctrl-r | Rescan the memory folder and committed history. |
| ctrl-t or alt-c | Consolidate: open Claude on `/memory-consolidate` in a new Ops tab in the main checkout. |
| ctrl-v or alt-r | Review: read the proposal summary and index diff. Review keeps its `o` key to open the summary in the system viewer. |
| ctrl-s or alt-s | Swap: run `orbit memory swap` on the pane's terminal, requiring the operator's typed confirmation. |
| esc | Return to Ops. |

The actions are chords because the browser filters on what you type: a bare `c`, `r` or `s` fired while
filtering. Each action has a ctrl chord, which every terminal delivers, and an alt chord for a terminal that sends
Option as alt: in Orbit's Ghostty config only the left Option key is alt (`macos-option-as-alt = left`), and the
right one types a character (`ç`) that the filter takes, so a right-Option chord did nothing until the ctrl chords
arrived (2026-10-16). The footer names both keys for each action.

The menu row and its background pane keep their inbox count, consolidation flash, last swap and waiting-proposal
numbers. From 25 pending rows the row flashes `· consolidate`; a waiting index adds `· proposal waiting`. The row's
preview says that Enter opens the browser and names its action keys; while a proposal waits, its first line says so
and names the swap key. Consolidate starts no second run while a proposal waits: it prints one line naming the swap
and review keys, waits for a key so the line stays readable, and its result reads `proposal waiting: swap or review
it` (until 2026-10-16 it re-printed the whole review, which the browser drew over at once). It writes only the
three proposal artefacts, and the plugin guard continues to block agent writes to the live index and inbox.
Review is read only: the summary, its Markdown drawn by `ops/markdown_view.mjs` at the viewer's width, followed
by `diff -u MEMORY.md MEMORY.proposed.md`.

Swap remains the operator's alone. `memory-swap.mjs` checks the inbox snapshot, strict proposal lint and archive
targets before reading confirmation from the terminal (never stdin). It waits for a **quiet point**, with no live
program lane, chain run or dispatched agent in the project. A refusal names what is live and stays in the
browser bar after ctrl-s or alt-s. The exact typed override `swap live` lets the operator proceed knowingly;
ordinary `swap` still confirms at a quiet point. Waiting keeps a run's agents on the same memory and preserves
design-map study exposure control. The check runs again before files move. Consolidate stays free at any time:
it only writes the three proposal artefacts. The swap keeps recoverable copies, installs the
proposal, drains the inbox and commits only the named paths. The browser never performs these writes itself;
`tests/memory-workflow-contract.test.mjs` pins the inbox CLI and swap as the only writers.

## DIAGRAMS: architecture, checked against the code

Ops → **🗺 DIAGRAMS** (in MAINTAIN) lists the project's architecture diagrams with their last check. It is available
when `.orbit/config.json` names `diagrams` ([CONFIG.md](CONFIG.md), [DIAGRAMS.md](DIAGRAMS.md)). The row's badge is
read from `<state>/diagrams/row`, which `orbit diagrams check` writes, so the menu starts no Node and runs no project
command for it: **fresh** (green) when every diagram matched the code, **N of M stale** (bold amber), **could not be
checked** (reverse amber) when the project command failed, and **not checked yet** before the first check. The preview
is the last check's summary per diagram and whether a scheduled check is on.

Enter opens the list. Enter on a diagram runs the project's `render` and opens the HTML in the browser (`open`, or
`ORBIT_OPENER`); `c` checks every diagram now. Neither runs a model. The daily check is `orbit diagrams schedule
daily`, a launchd agent on macOS or a crontab line on Linux, refused from a dev copy like the other schedules; `orbit
update` turns it on by itself for a project that names diagrams, and `orbit diagrams schedule off` opts out.

## UNBLOCK: what holds the backlog back

Ops → **🔓 UNBLOCK** ends WORK. The row reads
`UNBLOCK · <N> holds · <Q> to answer · frees <M>`, counting each downstream row once, or `UNBLOCK · nothing held`.
Its cached pane shows every cluster in rank order, each hold's kind, reason or owner, what it frees,
and the downstream tree. A project without a backlog hides the row; the menu's `u` toggle reveals
it as unavailable and names the missing backlog configuration.

A task's optional JSON `answered: { date, by }` mark means its latest dated `Operator decision` or
`Agent decision` line still answers the current hold. The pane and text queue show `answered: <date> by <by>`;
answered holds stay in the queue, its ranking and `frees`, while `to answer` counts only unanswered task holds.
Retained discoveries have their own `found` count and remain questions until minted or declined.
The queue uses task-file Git history to compare the decision's introduction with the last change to `status`,
`owner`, `depends_on` or `blocked_reason`. A later change clears the mark, including a same-day change or
a change subsequently restored; unrelated body edits and criterion marks do not. A decision added together
with a state change answers that state. Decision dates choose the latest note (the last line breaks ties),
and Git order establishes freshness even when changes share a date. Missing task files or insufficient
history leave the hold unanswered, rather than suppressing its question.

`/unblock` lists answered holds once with their dates, asks unanswered items by default, and re-asks an
answered hold only on the operator's explicit request. With all holds answered, it reports them and stops
without edits or a pull request. A hold can remain real while having no further question to answer.

Enter opens the ranked queue full screen. These keys work inside that view:

| Key | Action |
|---|---|
| `u` | Start `/unblock` in the day's worktree through the same launcher as BACKLOG's ctrl-u. |
| `n` | Show the read-only dry run in the full-screen view; it starts no session. |
| `ctrl-r` | Read and display the queue again. |
| `esc` | Return to the Ops menu. |

The dry run is also `node "$ORBIT_HOME/ops/unblock_view.mjs" --repo "$PWD" --dry-run`.
It prints the day's `chore/refresh-unblock-<date>` branch and worktree and whether the launcher
would cut from fresh `origin/<base>`, reuse an existing branch, or reuse its checked-out worktree.
It uses the launcher's own decision function but never fetches or changes branches, worktrees or tasks.
Its worktree root is `--root`, else an inherited `ORBIT_WT` (unscoped, or scoped by `ORBIT_MAIN` to the same
repository), else the repository's `paths.worktrees`; a snapshot scoped to another repository lends it no root.

For every cluster with unanswered items it shows their questions and protocol options by kind, and what each answer would write:
TODO, WONTFIX with an archive move, an owner handover, a dependency edit, or a decision line alone.
Decision choices depend on the task and relevant code; the preview names that task-specific step
rather than inventing choices before the session reads them. Every item offers a stop.
Answers are written before the next question, then linted and landed as one backlog-only PR to the
project's base. The scoping session asks the operator and records an `Operator decision` in either yolo mode.
With YOLO on it lands within the repository's rules without landing consent; otherwise it requests that consent.

BACKLOG's ctrl-u remains a direct session shortcut. UNBLOCK makes its queue and effects inspectable
before starting that session. REFRESH remains the broader backlog housekeeping action; neither viewing
UNBLOCK nor its dry run performs REFRESH or applies an answer.

## KEEP AWAKE: this Mac's idle-sleep assertion

Ops → **KEEP AWAKE**, beside LOAD in CONFIG, opens explicit **On**, **Off** and
**Back to Ops** choices. Focus and preview never toggle it; Back is initially
selected. HOME shows the observed state for the host running Ops and its OS user,
shared by every Ops window and project checkout. A remote project does not change
this scope. Unsupported platforms show Unsupported and remain usable.

The On row carries its age: minutes below an hour, hours below two days, then
whole days (for example, `KEEP AWAKE · On · 24d`). After more than one day it uses
the warn style to draw attention to a manual assertion left on; work assertions
are held separately by sessions and the drain. The pane gives the start date in
UTC and age in words. Missing or future start times show On without an age.
This is visibility only: there is no expiry or automatic Off.

It starts **Off**. **On** prevents **idle system sleep on battery or AC**, while
allowing the screen and disks to sleep normally. Continued wakefulness uses more
power. It survives navigation, menu-cache teardown, Ops exit and closure of the
launching terminal, until explicit **Off** or machine restart. There is no login
auto-enable. Off releases only this feature's assertion: other applications or
external caffeinate processes may still prevent sleep, and Orbit never adopts or
terminates them. It does not promise closed-lid operation or override explicit
sleep, shutdown or other OS sleep causes. Permanent macOS power settings are a
separate user choice; this control never changes them.

| State | Meaning and recovery |
| --- | --- |
| Off | No assertion owned by this feature; On explicitly starts one. |
| Starting | Helper startup is in progress; no observed assertion yet. |
| On | The owned live child and its idle-sleep assertion were observed. |
| Stopping | Off requested release; waiting for the owned child to exit. |
| Failed | Startup, assertion or stop failed; detail explains whether it may still be active. Choose Off to release/retry stopping, then On to retry startup. |
| Unknown | Missing/stale observation, failed inspection, incomplete startup or unsafe/corrupt state. Wait for the next local refresh and read the detail; no green On is retained. |
| Unsupported | macOS only; no power commands run on this platform. |

The existing local refresh transaction updates KEEP AWAKE and HOME together.
Another window's change or unexpected helper exit appears in its next completed
local refresh. Stable row IDs and pane generations preserve keyboard focus.
Before collection, and after stale observations, the view shows Unknown.

An Orbit-owned detached Node supervisor holds a direct child running
`/usr/bin/caffeinate -i -w <supervisor-pid>`. No terminal tab or load slot is used;
its working directory is `/`. The supervisor retains no agent/project environment
and stays idle after Off so all callers share the same control endpoint. It has
no UI polling timer; startup/release waits are bounded and child exit is an event.
The `-w` binding releases the assertion even if the supervisor is forcibly ended.
Readiness checks process identity and `pmset -g assertions`, not just spawn success.
Private records and unique control contenders live in
`~/.cache/orbit/keep-awake-<host-boot-hash>/`, independent of `ORBIT_STATE_DIR` and project
repositories. The boot identity stays stable across network/host-name changes and
separates hosts sharing a HOME. An initialization marker makes a missing ownership
record Unknown rather than first use. Authenticated loopback requests and direct child ownership avoid
signaling a recycled saved PID. A restart invalidates the old boot identity.

CLI equivalents are `node "$ORBIT_HOME/ops/keep_awake.mjs" status`, `on` and `off`
(JSON by default; `--text` gives an action result and nonzero exit on failure).
Status and rendering do not write to the project or repair state implicitly.
If private records are corrupt, control refuses: inspect that cache's state and
its recorded process identity first. After verifying its owned helper has exited
(or after restarting), move aside the corrupt cache and explicitly choose On.
Never kill a PID solely because it appears in a stale file. Permission/inspection
failures must be resolved before retrying; external helpers remain untouched.

The flag and assertion lifetime follow [Apple's caffeinate manual](https://raw.githubusercontent.com/apple-oss-distributions/PowerManagement/main/caffeinate/caffeinate.8).

## LOAD: machine load

Ops → **💻 LOAD** (in CONFIG, after TOKENS) reads the machine through the same readers as
`orbit chain headroom`. Its pane has five lines, then a dim hint for salvage:

| Line | Reading |
|---|---|
| Memory | macOS kernel pressure (normal, warn, critical) and reclaimable GB from `vm_stat`'s inactive, speculative and purgeable pages. Linux pressure and available share from `/proc/meminfo`'s MemAvailable / MemTotal (under 20% warns, under 10% is critical). |
| CPU | Idle percentage from the 1-minute load average over the core count (`1 − load ÷ cores`, never below 0), then the load and core count, then the idle share in a 250 ms sample of all CPUs ("this instant"). The verdict and `orbit load check` use the load-average figure: a short sample of a bursty machine swings from 70% to 0% idle between refreshes, so the preview, the row and the full view used to disagree. Without a load average (or a core count) the sample stands in. |
| GPU | macOS `ioreg -r -d 1 -c IOAccelerator`, PerformanceStatistics “Device Utilization %”; Linux `nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits`. With multiple devices, shows the busiest utilisation; JSON retains each device's reading and NVIDIA memory in MiB. |
| Processes | The user's process count / per-user limit, or unlimited. |
| Verdict | The worst machine resource's level. Critical memory or the process block threshold is critical; memory warning, low CPU idle or high GPU utilisation warns. Missing readings show unknown with their reason, never zero. |

The row reads `LOAD · <level> <worst resource>`, for example `LOAD · warn memory`, with yellow for warn and
amber for critical. Known pressure takes precedence over unknown; ties use memory, CPU, GPU, processes order.
When all readings are normal it reads `LOAD · normal memory`. Before the first reading it says
`LOAD: machine load`. `chain.headroom.gpuWarnPct` defaults to **90**: utilisation at or above it warns
`headroom-gpu`, never blocks. An unreadable GPU warns `headroom-unknown` in headroom.

`ops/load.mjs` builds the pane and row as pure functions. Its reader calls only memory, CPU, GPU and process
readers, with no account or GitHub calls. A separate background watcher refreshes it every 10 seconds on the
TOKENS polling interval (`_OPS_TOKENS_POLL`), so account requests cannot delay LOAD. Enter opens the same pane
full screen, refreshed on that interval until esc, q, enter or ←. Each poll and each `orbit load check` appends
one sample to `~/.cache/orbit/load-history.jsonl` under a shared writer lock, `load-history.jsonl.lock`, held only
for that one line's append. Several open menus share the machine: a pane that finds a sample under nine seconds old
adds none, so the history gains one sample per interval, and a check always adds its own. A pane reads the last
hour from the end of the file, not the whole history. Samples older than 14 days are pruned about once a day, when
the file's first line is a day past retention: the file is read and filtered outside the lock, and the lock covers
only adding lines appended since and swapping the file in. A check or pane render ended by SIGINT, SIGTERM or SIGHUP finishes its append, releases the
lock and exits with the signal's code (128 + n); SIGKILL or a crash cannot release it.
The repository and its program/run records stay untouched; the menu also writes its temporary presentation cache.

The pane's **Forecast** line names the first 15-minute slot expected to cross memory or CPU thresholds, or
`no pressure forecast`. The pane makes it from the whole history once and keeps it in
`~/.cache/orbit/load-forecast.json` for every open menu, for five minutes; a kept forecast a minute old or more ends
`· as of N min ago`. It is a display's cache: `orbit load check` and `orbit load forecast` never read it. It also names insufficient kinds and missing timing or baseline evidence; no predicted
pressure with missing evidence is not a promise of spare capacity.

```bash
orbit load forecast [--horizon <minutes>] [--json]
```

The default horizon is 60 minutes; positive whole minutes up to 10080 (one week) are accepted. Exit is **0** even
when pressure is forecast, or **2** on usage. The command reads existing history and local state only: no sensor
poll, network, cache write, expired-HOLD cleanup or history append. JSON includes `kinds`, `slots`, `insufficient`,
`timing_unknown`, `baseline_at`, `baseline_reason` and `state_errors`; each slot has `crosses` and `incomplete`.

Samples retain the time (`at`), memory, CPU idle percentage, GPU and process readings, including nulls and their
reasons, plus running BATCH unit IDs and kinds. Units come from the current main checkout and the adopted-project
registry, including standalone runs and program members. Each unit's `agent-launched.pid` and descendants supply
RSS bytes and CPU cores through local `ps`; unrelated processes are recorded as `untracked`, never charged to a
unit. A sample also sums the untracked processes by class in `classes`: `orbit` (this Orbit checkout's own menus,
panes and observer), `tests` (a test runner or type-check), `agents` (Claude Code and Codex) and `other`, so an
overload with no unit running can still be told apart. The class is read from each command line as it is sampled.
No command text or environment is recorded. Missing process trees stay unknown. Kinds come from the named
tasks' front matter (archives included); mixed-kind, pool and missing-task units remain `unknown`.

Following [the calibration report](research/program-calibration.md), the forecast takes a median within each
unit, then a median across units of a kind. The default minimum is **five distinct units**, not five polls;
`insufficient` reports the count and supplies no resource constant. Completed local units' median durations
estimate dispatch times, respecting serial unit order, program stages, lane limits and recorded holds. A running
unit without a duration estimate, or already beyond its typical duration, occupies the remaining horizon; its
successors have unknown timing. The peak concurrent estimate in each slot never counts serial successors twice.

A machine sample at most 15 minutes old supplies background load: subtract its attributed trees once, then add
the projected units. RSS can double-count shared pages and `ps` CPU averages differ from load average; these are
advisory estimates. Linux memory uses LOAD's under-20%-available warning; macOS keeps observed kernel pressure
and warns when projected extra RSS exhausts reclaimable memory, without inventing a conversion to future kernel
pressure. CPU uses `chain.headroom.cpuIdleWarnPct` (default 10% idle). GPU/process readings are retained, but not
forecast as additive costs. Incomplete slots expose known load as a lower bound; missing readings never become
zero. A history write failure is reported on stderr (`load history: <reason>`) and in `orbit load check --json`'s
`history`, and does not change the actual capacity check's verdict.

In the full view, **s salvages CPU** (`orbit load salvage --ask`). It lists your processes using at least 1% CPU
whose working folder no longer exists, such as a test watcher or dev server left running after its worktree
was removed. Those are the only processes it offers, because nothing can still be waiting on their work. Agents,
test runs and servers in live folders are never offered, however busy. When there is nothing to salvage, it
says so and names the three busiest live processes, so you can see where the CPU is going. It ends processes
only after you type `yes`. Each pid is re-checked first, then sent SIGTERM, then SIGKILL if it is still
running three seconds later.

```sh
orbit load salvage [--json | --ask | --kill <pid>...]
```

With no flag it lists; `--kill` ends only the pids that are still candidates when read again (exit 1 if any was
skipped or survived); `--json` prints `candidates`, `busiest` and their total `cpu`.

`orbit load strays [--json]` reports aged strays, including idle processes in deleted folders,
agent debug browsers whose job profile folder is gone, Docker virtual machines with no running
containers, and containers with no live session ownership evidence. The age floor is **one day**.
It excludes this command's ancestors and live session process trees; ordinary processes in live
folders, containers with live bind mounts or Compose working folders, and containers labelled
`orbit.session.pid` with a live owner are excluded. Debug browsers must have both
`--remote-debugging-port` and an agent job `--user-data-dir` under `agent-jobs`, `jobs`, `.orbit`,
`.claude` or `.codex`. This is an advisory ownership snapshot: container launchers are not retained
by Docker, so an unlabelled container with no live project mount has no observable session owner.
Only the local Docker Unix socket is read; remote contexts are omitted.

The command **only reports**: it ends no process and offers no kill. macOS memory comes from
`top -l 1 -stats pid,mem,cmprs`: MEM counts compressed pages already, so CMPRS is not added twice.
Where a footprint reader is unavailable (including container footprints and other platforms),
the row says memory is unknown; RSS never stands in for a footprint. JSON gives `rows`, `count`,
`memory_bytes` (the measured subtotal), `memory_unknown`, and `omitted` with probe failure reasons.
Missing or timed-out Docker probes omit container and VM classifications; denied folder reads
omit that candidate. A memory-refused `orbit load check` adds the count and measured memory total
with a pointer to `orbit load strays`; unknown footprints are named separately. A fitting check
performs no stray scan. Ignore this advisory if you want to keep these processes.

Before heavy local work, agents run:

```sh
orbit load check [--mem-gb <n>] [--cpu <cores>] [--json]
```

Estimates are optional nonnegative numbers (fractional cores allowed); GB means 1024 cubed bytes. Exit **0**
means it fits the readable resources, **1** refuses, and **2** is usage. It refuses on warn or critical memory
pressure even without an estimate, on requested GB exceeding reclaimable macOS or available Linux memory,
or on requested cores exceeding idle percentage × core count. Equal capacity fits. GPU and processes are
advisory for this per-task check; unreadable resources never refuse and are named in the output. JSON includes
`reading`, `verdict`, `refusals`, `unreadable`, the machine `load` verdict and `history`, whether this reading
entered load history. On exit 1, wait and re-check or reduce the work and run serially. This is a snapshot, not a
reservation or a forecast, and does not change the BATCH lane pre-flight's blocks.

Two advisory warnings join `load.warn`. Each raises a `normal` or `unknown` level to `warn`, naming itself as the
resource, and neither ever refuses:

- `git-maintenance`: automatic git maintenance or gc is on (or unset) in the main checkout; its detail prints the
  two `git config` commands that turn it off, which the machine hygiene step also runs (How it loads and updates).
- `fseventsd-wedged` (macOS): one `ps -axo pid=,pcpu=,rss=,comm=` sample shows `fseventsd` at or above **50% CPU
  or 1 GiB resident**. A healthy fseventsd idles near 0% and tens of MB; the wedge this names sat at 100 to 166%
  and about 3 GB for 19 days. Its detail names the readings and the thresholds, says that `sudo killall fseventsd`
  and `sudo launchctl kickstart -k system/com.apple.fseventsd` both fail under System Integrity Protection ("150:
  Operation not permitted"), and that a reboot is the remedy. WORKTREES says what feeds it.

`history` is separate from the verdict, so a fit stays exit 0 when recording fails:

| `history` | Meaning |
|---|---|
| `{"status": "recorded"}` | The sample was appended once. |
| `{"status": "recorded", "error": "prune: <reason>"}` | The sample was appended; the read or prune after it failed. |
| `{"status": "failed", "error": "<reason>"}` | The sample is not in history. The verdict still describes the machine. |

A caller that needs the sample as evidence, such as a program's pre- and post-suite samples, reads `history.status`,
not the verdict: on `failed` it has no sample, and it re-runs the check once the cause is fixed.

**A busy history lock.** `failed` with `state lock busy: <cache>/load-history.jsonl.lock; inspect the writer before
removing an abandoned lock` means another writer holds the lock, or a writer died holding it. Orbit never removes it:
the lock is an empty directory by design, and its date is when it was taken, so an empty or old directory alone is
not proof that no writer is live. Inspect it first:

```sh
ls -ld ~/.cache/orbit/load-history.jsonl.lock ~/.cache/orbit/load-history.jsonl   # when taken; last history write
pgrep -fl 'ops/load.mjs'                                                          # any live load writer (a pane, a check)
```

A writer holds the lock for milliseconds, so one that is still there after a few seconds, with no `ops/load.mjs`
process alive, was abandoned (a lock dated the history file's last write
points to a writer killed during its append). Removing it is the operator's decision: an agent reports what it
found and stops, unless the operator authorises that removal. The operator, or the agent they authorised, then
runs `rmdir ~/.cache/orbit/load-history.jsonl.lock` (it refuses a non-empty directory) and re-runs
`orbit load check --json`, expecting `"status": "recorded"`.

## TOKENS: model and GitHub budgets

Ops → **📊 TOKENS** (first in CONFIG) shows how close you are to the limits that can stall agent work, so a
limit is not found only when a session or a `gh` call is refused mid-flow. It is `ops/tokens.mjs`, which gathers
every provider into one pane:

| Provider | What it reads |
|---|---|
| Claude Code plan | The newer of the account's OAuth usage reading (`claude-plan-limits.json` in the Orbit cache) and the 5-hour/7-day limits saved by Orbit's status line in `~/.cache/orbit/claude-rate-limits.json`. Both supply vendor used percentages and reset times. |
| Claude Code | Token use (input, cache creation, cache read and output) summed from the transcripts under `~/.claude/projects` (`CLAUDE_CONFIG_DIR` honoured) over the last 5 hours and 7 days. A message spans several transcript entries and a resumed session repeats earlier ones, so each message id counts once; synthetic messages are skipped, and a file not written this week is not read. Each transcript's counts are kept in `~/.cache/orbit/tokens-usage.json` by the file's size and modification time, so a poll reads only the transcripts written since the last one; the totals are the same as a full read's. The transcripts hold no plan limits, so this shows a percentage of the budget the machine file sets, or a raw count. |
| Codex | The newer of the ChatGPT account usage cache (`codex-plan-limits.json`) and the `rate_limits` of the newest `token_count` event in the rollouts under `~/.codex/sessions` (`$CODEX_HOME/sessions`, or `OPS_CODEX_SESSIONS`): the primary and secondary windows' used percent, span and reset, plus `credits` (`has_credits`, `unlimited`, numeric balance), `rate_limit_reached_type` and `spend_control_reached` from that same event. `rate_limits` null (an API-key session) or no rollout this week is "no data", never 0%; a window whose reset has passed shows no percentage. |
| GitHub | `gh api rate_limit` (core and graphql: remaining, limit, reset) at most once every 60 seconds, through `~/.cache/orbit/tokens-gh.json`. These are GitHub's hourly REST and GraphQL request ceilings for the token (5,000 calls and 5,000 points): free, with nothing to use up, so they collapse to one dim `API/hr` line, the higher percentage and the earlier reset, until either reaches the warn threshold, when both show in full as `REST/hr` and `GraphQL/hr`. The data keeps `core` and `graphql`, which BATCH's pre-flight reads. Then this UTC month's Actions spend, for the billing scope the machine file names (`github.enterprise`, or `github.org`; the older `github.billing` reads as `github.org`): `…/settings/billing/usage/summary?year=Y&month=M`, `…/settings/billing/budgets` and `…/settings/billing/usage?year=Y&month=M`, at most once every 15 minutes through their own cache, `~/.cache/orbit/tokens-gh-billing.json`. The budgets answer is read to its last page, at most 20, before usage; a failed page or a further page beyond that bound fails the whole read. The `allowance` window is what the month's included usage has covered (the discount), against `github.includedUsd` when the machine file sets it: at the warn threshold it warns, and it never stops anything, since paid usage starts where it ends and the budget is what stops work. GitHub's billing answers do not say the allowance's size. Unset, it states the dollars covered with no percentage. The `actions $` window is the month's net Actions amount against the `actions` budget at that scope; a budget with `prevent_further_usage` whose net has reached it reads `usage blocked` in amber and is a stop whatever the percentage (and blocks BATCH, `headroom-actions-budget`). Net $0 against a $0 budget is included minutes, not spent. Each `repository`-scoped `actions` budget (GitHub names it by the repository's name or `owner/repo`) has its own `repo budget` window, that repository's net against its amount, read the same way; spent with usage stopped it reads `usage blocked` here and blocks only that repository's checkouts (BATCH, programs and the drain). A failed or refused call keeps the last good reading of the month with its age and why; without one the pane says `Actions spend unavailable: <reason>`, never $0. With no billing scope it shows one dim hint naming the keys and runs no billing call. The gh token needs billing read access to the scope. |
| Antigravity | The Google subscription's model quota, as Antigravity itself reports it: `agy -p /usage` (its `/usage` slash command, alias `/quota`, the figures `agy`'s Settings page shows) run under the Router's subscription worker home, `~/.orbit/router/workers/google-sub` (`orbit router provider-home --provider google-sub`), in the environment that home's launches get: its own HOME, the update check off and no Gemini API key, so neither the operator's HOME nor an API key is ever used. At most once per `planFetchMinutes` (the interval is claimed under a lock before `agy` starts, so concurrent panes and failures are throttled too), with a 20-second deadline after which its process group is killed. The report is one tab-separated line per model group and window, `<group>`, `Five Hour` or `Weekly Limit Remaining`, `<n>%`, `<ISO reset>`: the row is the `Gemini Models` group's `5h` then `7d`, used being 100 less what remains; an untouched window's epoch reset is no reset. The pane also lists every other group the report prints (`Claude and GPT models`), dim and not judged. Only the validated figures go to `~/.cache/orbit/antigravity-quota.json`, never the output. No worker home: no row, and nothing runs. A missing `agy`, a non-zero exit, a timeout or a report with any line Orbit does not recognise keeps the last good reading while its reset is ahead and says `quota read failing <age>: <why>`; with no good reading the row is `unavailable · <why>`, never 0%. At 100% Antigravity's other models, and the Router's other providers, carry the work (`then other models`). The quota is the subscription's alone: not Google AI credits, not a Gemini API key's prepaid credit, not Orbit's own token counts. |
| Router paid budget | When the ledger (`~/.orbit/router/paid-usage.json`) contains launches, day and total bars include unresolved reservations across midnight, whatever their provider (Beam's dollars, and a reservation a retired DeepSeek profile left, count here): the $25 local-day target prefers subscriptions and the $75 total is the ceiling, and the total names any `usage unknown`. Subscription price estimates are excluded. These are local routing budgets, not vendor spending caps. A spent router limit reads `then subscriptions`: the router routes around it. Beam has no row of its own; DeepSeek is retired, and TOKENS reads no DeepSeek balance. |
| Command providers | Any the machine file adds, below. |

HOME's LIMITS uses these same readings, grouped (HOME, above). Opening TOKENS never settles usage or activates
routing.

**Account fetch.** Opening Ops starts the first TOKENS build in the background. `ops/plan-limits.mjs` reads
Claude Code's existing OAuth login (macOS keychain, falling back to its credentials file) and Codex's
`auth.json` login (`CODEX_HOME` honoured), then asks their usage endpoints for plan windows and Codex credits.
Each provider is fetched at most every 15 minutes, including failed attempts; the 10-second pane rebuilds share
that interval. Set `planFetchMinutes` in the machine file to change it, or `0` to turn account fetching off.
No model inference is used. Tokens never enter the caches, logs or output. Missing login, refused credentials,
timeouts and unexpected responses retain the last good reading and a generic error in the provider cache.
A Claude login whose access token is past its `expiresAt` is not sent: the attempt records `login expired`, and
Claude Code rewrites the token when it next refreshes it (Orbit never refreshes a token or runs a CLI). When the
newest attempt failed (a machine with no CLI login has nothing to read, which is not a failure), the pane says
`account read failing <age>: <error>` under that plan (Claude Code plan and
Codex alike), beside whatever status-line or rollout reading it shows; with no reading left, HOME's row names the
cause (`usage unavailable · account read refused · waiting for the status line`).
The requests honour `HTTPS_PROXY`, `ALL_PROXY` and `NO_PROXY` (`lib/proxy-fetch.mjs`), so the fetch also works
where the only egress is a proxy.
TOKENS and headroom choose the newest account or local reading; the pane labels its age with `account`,
`status line` or `rollout`. A passed reset clears that window's percentage until another reading arrives.

**The machine file.** Budgets belong to accounts, not projects, so TOKENS reads `~/.config/orbit/tokens.json`
(or `$ORBIT_TOKENS_CONFIG`), never `.orbit/config.json`. Every key is optional:

```json
{
  "warn": 80,
  "stop": 95,
  "planFetchMinutes": 15,
  "github": { "enterprise": "your-enterprise" },
  "budgets": { "claude": { "5h": 40000000, "7d": 600000000 }, "openrouter": { "month": 50 } },
  "providers": [{ "name": "openrouter", "command": "~/bin/openrouter-usage", "timeout_ms": 5000 }]
}
```

`warn` and `stop` are the thresholds, 80 and 95 when unset. `github.enterprise` or `github.org` (`{ "org": "your-org" }`)
names the billing scope whose Actions spend TOKENS reads, the enterprise first when both are set; unset, no billing
call runs. `github.billing` is the older name of `github.org` and keeps working; `github.includedMinutes` is no
longer read, as spend is dollars against a budget. `github.includedUsd` is the size in dollars of the plan's monthly
Actions allowance (50,000 minutes at $0.006 is 300; a plan differs per account, so there is no default): TOKENS and
BATCH's pre-flight warn on it, and removing it drops the percentage, leaving the dollars covered. `budgets` maps a provider's name to a limit per window
label: Claude Code's `5h` and `7d` in tokens, and any command provider's windows that print no limit of their own.
`accounts` is retired and ignored: it stated DeepSeek's, TypeSafe's and Reflection's allowances for rows that no
longer exist, and a file that still has it loads with no error, so it can be removed at leisure.
`planFetchMinutes` also paces Antigravity's quota read.
A provider is a command (run by `sh -c`, 5 seconds unless `timeout_ms`) that prints
`{ "name": "...", "windows": [{ "label": "...", "used": 30, "limit": 40, "pct": 75, "resets_at": "..." }] }`, where
`limit`, `pct` and `resets_at` (ISO or epoch) are optional: the percentage is its own `pct`, else `used` against its
`limit`, else against the machine file's budget. One that fails, times out or prints bad JSON is shown as broken,
and the others still render. A file that is not valid JSON is named in the pane and the defaults apply.

**The row** reads `📊  TOKENS · <provider> <pct>%` for the provider with the highest severity, then the highest
window percentage: plain under the warn threshold, yellow from it, amber from the stop threshold. With no percentage
anywhere, and before the first build, it reads `📊  TOKENS: model and GitHub budgets`. It never flashes.

**Codex credits.** When `has_credits` is true and neither stop indicator is non-null, Codex stays yellow instead
of amber at the stop threshold. Once a plan window reaches 100%, the provider line and menu row say **on credits**
in yellow: Codex can keep running. At or above the stop threshold, `has_credits: false`, a non-null
`rate_limit_reached_type` or a non-null `spend_control_reached` makes it amber (stopped). Older events with no
credits reading are judged on their windows alone. A stopped provider takes precedence over Codex on credits
in the menu row. The pane shows the credit balance under Codex's windows (for example `27.0K left`), `unlimited`,
or `balance unavailable` for a missing or malformed balance. The reading and its age still come from the rollout:
Codex records limits only while a session runs.

**The pane** is read in a second. Each provider is a header line, then one line per window, with a blank line
between providers:

```
● Codex  on credits · read 3h ago
  5h           ████████████████████████████████ 100%  resets 13:00 (1h 0m)
  credits      27.0K left

● GitHub  1003%
  allowance    ████████████████████████████████ 100%
               $300 of $300  resets 2026-11-01 (25d 12h)
  actions $    ████████████████████████████████ 1003%
               $1002.98 of $100  usage blocked  resets 2026-11-01 (25d 12h)
               pace: allowance ended Oct 3 · budget ended Oct 4
               top: repo-a $941 ($741 net) · repo-b $333 ($233 net) · repo-c $28
               runners: macOS $941 ($741 net) · Linux $361.98 ($261.98 net)
  repo budget  ████████████████████████████████ 100%
               repo-a $741 of $700  usage blocked  resets 2026-11-01 (25d 12h)
  API/hr       █░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   4%  resets 12:40 (40m)

● Claude Code plan  31% · status line 1m ago
  resets disagree: account Tue 05:00 · status line Tue 06:00 (7d)
  5h           ██████████░░░░░░░░░░░░░░░░░░░░░░  31%  resets 14:00 (2h 0m)
  7d           ████████████████████░░░░░░░░░░░░  62%  resets Tue 06:00 (3d 18h)

○ Claude Code  no budget set
  5h           1.2M tokens

yellow from 80%, amber from 95% · ~/.config/orbit/tokens.json
```

- **The header**: a level mark (`●` with a percentage, `○` without one, `✕` broken), the title and its state: the
  worst window's percentage, `on credits`, `no data`, `no budget set`, `unavailable` or `broken`, coloured by
  level. A reading more than 10 minutes old adds its age in dim text (`· read 3h ago`), so it cannot pass for a
  live one.
- **A bar per window**: one width for the whole pane, sized to the width the pane was given (up to 60 cells),
  filled to the window's used percentage and coloured green under the warn threshold, yellow from it and amber from
  the stop threshold. The percentage, the amount against its limit or budget and the reset time follow it; where
  they do not fit beside the bar they go on the next line, under it. A window with no percentage (no budget)
  shows its amount where the bar would be, with no bar.
- **Actions spend**: `allowance` first in GitHub (`github.includedUsd`, yellow at most, even when full), then `actions $`
  with `pace:`, `top:` and `runners:` under it, then a `repo budget` row for each repository budget. `pace:` says when
  the allowance and the budget run out at this month's pace, from gross spend per elapsed day on GitHub's UTC calendar:
  `ends Nov 5`, `ended Nov 5` or `lasts the month`. Under a day into the month, on a failed read, or before anything
  says how large the allowance is, there is no estimate. `top:` (the three repositories that used most) and `runners:`
  (the split, storage left out) show gross, so they stay while net is 0, with `($N net)` beside what has been billed.
- **Reset times** show the absolute time and the time left: `resets Tue 05:00 (1d 19h)`. Every window in `--json`
  carries its `source` (`account`, `status line`, `rollout`, `transcripts`, `gh`, `billing` or `command`) and
  `as_of`. When an account and a local reading both exist for Claude Code plan or Codex and their resets for one
  window, both still ahead, differ by more than 5 minutes, a yellow note names both (`resets disagree: account
  <when> · <local source> <when> (<window>)`) and the window keeps the newer reading's reset.
- **The legend**, one line at the foot: what the colours mean in words and the machine file
  (`yellow from 80%, amber from 95% · ~/.config/orbit/tokens.json`; the file is left out where it does not fit).
  Any error in the machine file follows it.

No line is wider than the pane. The description of the view (what it reads and how often) is not in the menu's
preview: **Enter** opens the pane full screen with the description under the legend (`tokens.mjs --about`),
redrawn every 10 seconds (`_OPS_TOKENS_POLL`) until esc, q, enter or ←.

**Cost.** `_ops_tokens_watch` runs beside the menu's background build, as MERGE QUEUE's watch does, and every 10
seconds rebuilds the pane and writes the row's `<level> <provider> <pct>` or `warn codex on credits`
(`--row-file`); `ops_view.sh` only reads
them from the cache, and fzf's tick runs no command and no network call. Built from local files, with `gh`
cached, the pane takes well under half a second over a week of transcripts. Closing the menu stops the watch.

## Chain watch

`wt chain [run]` (or `node ops/chain_watch.mjs [run]`) prints every event of a chain run, one line each,
by default the live run, else the newest. The units-2026-09-29 supervisor had hand-built a
Ghostty tab for this (`tail -F` of the run log through jq); nobody needs to open one now, and the supervisor
brief does not ask for one. Each line is the hand-built watch's: local time (HH:MM), the event, `unit N` (or
the next unit, or `-`), then `PR #N`, the merge SHA's first 9 characters, `closed N`, `routed N`, `ctx N%` and
the reason, each only when the event carries it, reading only fields the run-log contract (`run.mjs` EVENTS)
promises a watcher. It reads `.orbit/chain/` in the main checkout (`CHAIN_RUNS_DIR` overrides it) and writes
nothing. Until 2026-10-03 the Ops menu header also showed every live run's latest events under the main
checkout line; that band is gone (it cluttered the main menu and said little about how far a run had got or
whether it was waiting on you), and chain status now lives in PROGRAMS, above.

## WORKTREES: map and clean up

`p` on the WORKTREES row, while exactly one Morse transfer waits, places `orbit morse transfer abort <ticket>` at the
prompt ("p pretype", in Keys and glossary); a FOR YOU transfer row places the same for its own ticket.

Ops → **🧹 WORKTREES: map and clean up** (in MAINTAIN, or `wt map`) answers "what does the repo look like and
what can go" in one view. It replaced two rows, MAP and CLEAN UP, that scanned the same
worktrees twice and disagreed: the map (`wt_map.py`, now retired) carried its own copy of the clean-up
verdict, wrong for by-path holds, finished background sessions, Agent View jobs and detached HEADs; and
enter on CLEAN UP removed worktrees with no look first.

**Enter opens the view and removes nothing.** The menu pane is the quick summary (the trunk band, then
`_wt_clean --summary`), built in the background like every pane. Enter opens the full view (`_wt_view`),
an `ops_fzf --mode view` list with a bar under it that explains the highlighted line. Top to bottom:

- **WORKTREES AND AGENTS** lists each provider session with its worktree, known task IDs, state
  and keys. Blocked and waiting sessions say **needs you**. Failed, crashed and silent runs also
  rise to the top. An idle session, a stopped session and a completed turn have distinct states.
  The preview gives the session or run ID, full folder and last reported activity when available.
  A failed, timed-out or expired listing adds an `unavailable` band. Other sources still supply rows.
- **TRUNK AND BRANCHES**: `origin/<base>` as a line through time (● is now, a ┳ marks where each branch
  split off), every branch with commits not in it (a ◆ per commit, up to eight) pointing at its folder,
  parked branches with no folder (shown only: nothing in the view deletes a branch), and how far the main
  checkout is behind.
- **ELIGIBLE NOW**, **NEEDS A DECISION**, **KEPT** (grouped under the live agent holding each worktree, one `✗` line per
  blocker), **ORPHANED** and **PERMANENT**: the clean-up tree described under "Behaviour the tests pin".
- Per worktree, plain lines: `transfer` (a pending Morse transfer of the worktree: `→ <successor> · <state>:
  <reason>`, the ticket's successor and its state while it is `requested`, `pausing`, `stopped` or `assigned`;
  an acknowledged or aborted ticket leaves the row unchanged, docs/MORSE.md "Operator surfaces"), `inside`
  (the worktree whose folder holds it) and `open` (Ghostty tabs whose folder is in it, and shells running
  there). The bar names the ticket, its successor and its state. The transfers come from Morse's journal
  for the main checkout (`lib/morse/attention.mjs`, `ORBIT_MORSE_DIR` honoured), read-only; no journal or
  an unreadable one draws no marker (the unreadable journal is FOR YOU's attention row).

**NEEDS A DECISION** lists kept worktrees idle for more than seven days, measured from the newest
working-tree file/index change and the last commit, never the lock's age. Only unlanded commits and
local changes may block these rows; live holders, foreign locks, nested worktrees and unknown ages
exclude them. Each row names commits not on the base, whether its branch exists on origin (last fetched
remote refs), changed and untracked file counts, and idle age. `wt clean -n` prints the same group.
HOME / FOR YOU's **NEEDS YOU** counts it from the cleanup collector's cached `worktrees.row` and
points to WORKTREES. Its independent once-a-minute collector cannot hold up the fast local snapshot;
the view never makes a second cleanup judgement.

**ORPHANED** lists orphaned worktree folders: a folder directly under the worktrees root whose `.git` file names
`<main>/.git/worktrees/<name>`, where that admin folder is missing or does not point back at it, as after the main
checkout is cloned again while its worktrees folder is kept (and a brainstorm space moved aside, above). The admin
folder held the worktree's HEAD and index, so git cannot say what its branch, commits or uncommitted changes were, or
whether its work landed. Clean-up never removes one, attended or unattended: orphans are not eligible, kept or a
decision, and do not change those counts. `wt clean -n` prints the same group, `wt clean` names how many it left, the
Ops menu's WORKTREES pane counts them, and `wt clean --unattended` ignores them. A registered worktree, a folder with
no `.git`, one with an unreadable or malformed `.git` and a folder nested deeper are not listed. Removal is one explicit
operator action per folder: **`d`** on its row (it asks first) or **`orbit wt drop <path>`**, which says git cannot
check the folder, then, holding the clean-up lock, refuses while a process has its working folder inside it or a live
agent runs in it or holds it by path, and otherwise renames it into the trash that clean-up sweeps. `orbit wt archive`
refuses an orphan: there is no HEAD to snapshot. The rule guard refuses an agent's `wt drop` on an orphan: no session
owns one.

**`a` archives and removes the selected NEEDS A DECISION worktree.** From any shell,
`orbit wt archive <path>` explicitly makes the same decision for one registered worktree, regardless
of age. It creates a commit parented by HEAD with the working files, including untracked files,
using a temporary index (`read-tree HEAD`, `add -A`, `write-tree`, `commit-tree`). The worktree's own
index and files are not changed. Ignored files are **not** saved: `git add -A` honours ignore rules.
The durable ref is `refs/orbit/archive/<branch>/<date>-<short sha>`; nothing expires these refs.
The local branch stays too. `orbit wt archive list` lists the date, branch, commit and full ref.
Restore with `git worktree add <path> <ref>` (a detached checkout), then create a branch if desired.

Archiving refuses live holders (even idle ones), foreign locks, detached HEADs, a worktree nested
inside another linked worktree, a worktree containing another, and submodules or embedded repositories.
A normal linked worktree under the main checkout is allowed. Failure to write the snapshot keeps
the worktree. A final live-agent, lock, HEAD and snapshot-content check precedes the same locked
rename-to-trash removal used by cleanup. If this final check fails, the worktree and saved ref stay.
Unattended cleanup never archives.

**`orbit wt drop <path>`** fetches and judges just one worktree by cleanup's rules. It exits 0 when
removed, or 1 when kept, printing every blocker and the resume (`wt <branch>` / WORKTREES `r`),
archive or operator `orbit wt claim <path>` recovery commands. Neither command removes a permanent
checkout. An agent's call targeting another session's worktree is refused by the rule guard.

**Keys.** `c` runs CLEAN UP: the unchanged `_wt_clean`, which fetches `origin/<base>` and judges every
worktree afresh, never from the rows on screen, with its phase progress, its activity-log entry and the
completion toast; then the view reloads. `n` runs the dry run (`_wt_clean -n`) and waits for a key before
the view reloads. Each agent row offers the controls its mode supports.

| Selected row | Enter | Other controls |
|---|---|---|
| Claude background, including finished sessions from `claude agents --json --all` | `claude attach <id>`. Attaching to a stopped session can restart it. | `x` runs `claude stop <id>` on a live session. `d` runs `claude rm <id>` on a finished session. Claude may also remove its worktree and prints its reason if it refuses. |
| Codex daemon task | Open the `codex agents` terminal UI. The CLI has no machine-readable listing, so the row shows unknown state. | Use the provider UI for controls. |
| Claude, Codex, Mirror or Antigravity tab | Focus the recorded terminal. If the terminal is unknown, show the agent’s folder. | `x` can end a verified idle Codex tab or cancel the exec phase of a Mirror tab through its adapter. |
| Headless run, while it is live or its worktree is still registered | Show the selected run from `orbit dispatch status` with its log path. | The run records supply status and last activity. Once a run has ended and `wt clean` removed its worktree, the row goes; `.orbit/dispatch` keeps the run, and `orbit dispatch status` still shows it. |
| BATCH unit | Show its supervisor’s run status. | The supervisor owns unit control. |
| Worktree with no live agent | Inspect its cleanup or resume details. | `r` resumes eligible work and `R` starts fresh. |

WORKTREES rechecks the execution identity when a key is pressed. Stop and remove require a linked
worktree. A live peer keeps the worktree from being removed. The cleanup tree below the agent rows
retains its holder navigation.

The `wt` picker’s FROM column reads headless run records: `claude headless`, `codex headless`,
or `mirror headless`, even though all three use `.claude/worktrees`. It uses the newest matching run under
`$ORBIT_STATE_DIR/dispatch` (default `<main>/.orbit/dispatch`). Without readable provider evidence, `bg` means
a background worktree with unknown provider; it is not a pointer to Agent View. Unknown recorded providers
say `headless unknown`. The regression and origin cases in `tests/ops-worktrees.test.mjs` and
`tests/ops-backlog.test.mjs` pin these labels and navigation hints.

**`r` resumes an idle worktree with uncommitted or unpushed work; `R` starts fresh.** These keys use the same
context chooser as NOT LANDED and BACKLOG: a compatible saved conversation, then `handoff.md` plus the task
record, then the task record. The bar names the conversation, provider and age (time since its last saved
update), or the handoff / task record that `r` would restore. Choosing the other provider falls back to the
handoff or task record. When there is no matching task, the brief asks the agent to inspect and preserve the
existing worktree changes; WORKTREES is not limited to stranded backlog tasks. `R` bypasses both saved sources.
The handoff stays in place. Provider selection is followed by `_wt_take --check`'s read-only live-holder recheck;
  the new tab's wrapper reserves the worktree and checks holders and task-matched Agent View jobs again before starting. A live holder, active
launch, foreign lock, or vanished worktree refuses resume. Opening a session grants no landing consent.
Rows without uncommitted or unpushed work say why they cannot resume; pushed work can be followed through its PR.

**Ctrl-r reloads; esc, q and ← go back to the menu.** From a shell,
`wt clean` and `wt clean -n` print what they always did (`orbit wt clean [-n]` is the same function from a
shell without Orbit's zsh lines, a headless session's), and `wt map --plain` prints the view, as
`wt map` does when stdout is no terminal (an agent's shell, a pipe), so it never waits on an fzf no
one can see.

**Recover ownership in the current Claude session.** The operator can run
`! orbit wt claim <path>` (or `wt claim <path>` in Claude's `!` shell when the shell functions are loaded).
This also works for a clean linked worktree, before its first edit, without a stranded task or a new launch.
It reads the current session id from its ancestor process's Claude session record and re-locks the worktree
to that id and pid. A missing or unreadable current session record refuses recovery; it never picks the newest
transcript. Another live session/process is printed and keeps its lock, as do active launches and foreign locks.
The same session id already owns its worktree from a new process; a changed id with a different live old pid
still cannot take it. Return to that holder's session or wait for it to end before claiming. This is an operator
command; an agent's Bash call is refused by the rule guard.

**Branches landed by content or a merged PR head.** Besides HEAD being an ancestor of `origin/<base>`,
clean-up accepts either of these proofs for a branch:

- In both manual and unattended runs, the branch has exactly one merge-base with `origin/<base>` and changes
  at least one path since that merge-base. Every changed path must match HEAD on the base, including its blob
  and mode. This covers cherry-picks, independently re-done changes and merge commits. Empty or net-empty
  changes, missing or multiple merge-bases, shallow history, failed comparisons, and any differing path keep
  the branch. A change later reverted, edited or deleted on the base no longer matches.
- In manual runs only, the existing merged-PR list contains a PR of this branch whose `headRefOid` equals
  HEAD. This covers squash and rebase merges even when the base has since changed. An earlier PR head or a
  PR of another branch does not qualify. This uses the list already fetched, with no additional GitHub call;
  unattended runs ignore it and use only the content proof in addition to ancestry.

Before removing a non-ancestor branch, clean-up saves its HEAD under `refs/orbit/landed/<branch>` so even
never-pushed commits remain reachable. List them with `git for-each-ref refs/orbit/landed`; recover one with
`git branch recovered refs/orbit/landed/<branch>`. An existing saved ref advances only to a descendant;
otherwise the new ref gets a short commit suffix (the full commit if that suffix also holds unrelated history).
If the ref cannot be written, the worktree and branch stay. Dry runs write no refs. The remote branch is
untouched. HEAD, branch, landing proof and local changes are rechecked before removal; all other blockers apply.

**Already landed detached and dirty worktrees.** Manual and unattended clean-up may remove work already on the base,
including these two cases. Use `wt clean -n` to inspect the judgement first; all other lock, agent, nested-worktree
and unattended blockers still apply.

- A detached HEAD must be under `paths.worktrees` or `<main>/.claude/worktrees`, have a clean tree, and be an
  ancestor of `origin/<base>`. Its git directory must contain none of `rebase-merge`, `rebase-apply` (including
  `git am`), `sequencer`, `MERGE_HEAD`, `BISECT_LOG` or `modules`. Its HEAD reflog must exist, be nonempty and
  readable; every commit on both sides of its entries, and ORIG_HEAD when present, must be reachable from a
  remote ref or a tag. Local branches, private worktree refs and other detached HEADs do not count. A missing,
  empty or unreadable reflog, unreadable ORIG_HEAD, failed reachability check, outside path, in-progress state,
  dirty tree or HEAD not on the base keeps it, with the detached blocker naming the reason. The permanent
  brainstorm space is skipped before these checks. Repository-wide stashes survive worktree removal.
- A dirty worktree must match `origin/<base>` at every changed tracked path in **both** the working tree and
  the index, including deletions and file modes. Every untracked, non-ignored path must be a regular file with
  the same mode and filtered Git blob at that path on the base. Paths with spaces, newlines and nested untracked
  directories are compared individually. Differing content, staged-only content, differing modes, untracked
  symlinks and changed submodules keep it. Any assume-unchanged or skip-worktree flag keeps it even if status
  looks clean. More than **256 changed paths** or **16 MiB** total working-file and compared index/base blob
  bytes keeps it; these limits are conservative, not configurable. The dirty blocker reports how many changed
  paths are `already on the base`, such as `1/2 already on the base`; a cap or hidden flag stops comparison and
  reports zero verified matches with its reason. Unmerged paths, unreadable status, invalid path encoding or
  failed Git comparisons also keep it. A later change to the base can make an earlier match differ and keep it.

Ignored files, including installs and local `.env` files, are deleted with an eligible worktree, as before.
To preserve a worktree regardless of these proofs, use a foreign Git lock (`git worktree lock --reason keep <path>`).
To disable unattended clean-up, set `worktrees.autoClean: false`; manual clean-up still uses these rules.

**Finished sessions go with their worktree**. A landed worktree whose branch has a merged
PR and whose interactive agent is idle is cleaned, ending that agent: a `claude` or `codex` whose turn is
done (Claude's session status idle, Codex's last turn `task_complete` or `turn_aborted`) and that is not
working or waiting on you. ELIGIBLE NOW and `wt clean -n` name it (`session   ends idle session claude
4242`), as they name a finished background session (`stops finished session <id>`). `c` (or `wt clean`)
then ends it gracefully, so the conversation stays resumable (`claude --resume`, `codex resume`): SIGINT,
then SIGTERM if it is still running 4 seconds later, never SIGKILL. For Codex that is the `codex` terminal
process, never the shared `codex app-server` daemon, which serves other sessions. Once the agent has exited,
the Ghostty tab is closed when Ops opened it (`_agent_tab`, for a mint, a dispatch, program planning): the
launch notes that tab's terminal id under `~/.cache/ops/tabs/<shell pid>`, and the tab closes only while
its shell is still in the worktree. An agent still alive after both signals keeps the worktree, with the
reason `could not stop session`: nothing is removed under a live process. An agent that heads a live chain
run, or whose own process still runs in another folder, is never ended.

Finished background rows go too: `wt clean` reads `claude agents --json --all`, including rows whose process
has exited, and matches their `cwd` to the worktree or a folder inside it. After stopping a live finished
session and releasing its Orbit lock, it runs `claude rm <id>` before moving the worktree. Rows reported as
done, failed or stopped, and rows this run just stopped, no longer appear in Agent View (⌘2). An idle row
that was not stopped is not removed. Working or blocked rows keep the worktree even without a process.
A row that cannot be removed keeps the worktree and branch, restores its judged Orbit lock unless another
lock has taken its place, and reports `could not remove session row`. Main-checkout rows, brainstorm sandbox
rows and rows belonging to worktrees kept by cleanup are never removed.

**The merged-PR guard.** No session, interactive or background, is ended unless the worktree's branch has
a merged PR that carried its HEAD: one `gh pr list --state merged --limit 200` call, cached per repository
in `~/.cache/orbit/merged-prs` across shells. The list is refetched after a minute and dropped when `gh`
fails, so no merged PR is known and nothing is ended. A branch name an older merged PR used does not count.
Without one the session stays and keeps the worktree, with the reason
`no merged PR, so its finished session stays: claude (pid 4242)` (a `✗ session` line in the view). So a
fresh worktree with no commits of its own and an idle agent stays. A worktree with no agent in it keeps
the rules above.

**The last look, and one clean-up at a time.** A run's judgement of a worktree is seconds old by the time it
removes it, so just before the move into the trash `_wt_recheck` reads the live agents and rechecks HEAD,
reflog and content proofs. Retirement compares the
worktree's lock with the one that was judged. A launch that reserved the worktree in between, another session's
lock, or an agent that started there keeps it (`keep: its lock changed after it was judged`, `keep: an agent started
here after it was judged (<agent>)`), and so does a lock or a hold scan that cannot be read; a lock that has simply
gone (its session ended) changes nothing. When there are rows to remove, the judged lock is released in its
own transition, `claude rm` runs outside the transition, then retirement compares against no lock. A launch
that reserved the worktree while Claude ran keeps it. Without rows, the compare, unlock, move and prune run inside the
repository's lock-transition lock (`orbit-owner.lock` in its git common folder), which every reservation, claim and
Morse transfer takes too (plugin/lib/worktree-owner.mjs `withTransition`), so a launch that reserves at that moment
waits for clean-up and is then refused, never told it has a worktree clean-up then trashes. It is held for a few git
commands; a holder that died is taken over, and a live one is waited on `ORBIT_OWNER_WAIT` seconds (default 5), then
the worktree is kept (`keep: cannot take the lock-transition lock (lock busy: … held by pid <n> …; retry)`) and a
launch is refused the same way, to be retried. A worktree whose lock is a Morse transfer's (`orbit:transfer=<ticket>`)
is changing owner: it is kept, `locked (a Morse transfer, ticket <ticket>)`, and its lock is never released, even
when the folder is gone. A failed launch releases only the reservation it made (`_wt_untake` compares the reason it
wrote), never another Orbit lock. A run that removes also holds one lock per repository
(`orbit-wt-clean.lock` in the repository's git folder, a flock that goes with its holder, so none is ever stale)
from its start to its last removal, not across the detached sweep. A second run waits `ORBIT_CLEAN_WAIT` seconds
(default 30), then refuses with exit status 75: `cleanup refused: another clean-up of <repository> is still running
after 30s (pid <n>, since <time>); try again when it finishes`. `wt clean -n` and the view take no lock and write
nothing (`tests/ops-worktrees.test.mjs`, "the last look before a removal").

**Unattended clean-up.** `orbit wt clean --unattended` (or `wt clean --unattended`) uses the same judge,
but **never ends a session** and never closes a tab. Add `-n` for a dry run. It removes only provably landed
worktrees that nobody is in: idle interactive agents, finished background session rows, live agents holding
files by path (working or idle), and every process whose working directory is the worktree or a folder inside
it keep it. This includes shells, dev servers, headless monitors and their providers; Ghostty tab records are
not needed. An editor whose working directory is elsewhere is invisible to it. A foreign lock still keeps its
worktree; an `orbit:launch=` reservation of **any age** also keeps it. A worktree younger than 15 minutes stays,
using the creation-time mtime of its git admin directory's `commondir` file, not the directory's changing mtime.
An unreadable creation time keeps it too. The main checkout and permanent brainstorm space are skipped.

The process probe must return the cleaner's own pid and readable cwd records: missing `lsof`, failed or
permission-limited visibility, or any failed live-agent probe refuses the run. The last look before each
removal still checks live agents and refreshes cwd visibility, and the lock-transition comparison still holds.
It makes no GitHub call, since it ends no sessions. It fetches `origin/<base>` unless `FETCH_HEAD` is under
10 minutes old; a failed fetch refuses the run. It removes at most **five**, oldest first, and reports the
number of eligible worktrees remaining. A held clean-up lock skips immediately with exit 0; a refused
`orbit load check` also skips. Deletion uses the same trash rename and gentle background sweep as manual clean-up,
with no retention period. There are no progress phases or toast; removals, operator attention and refusals
produce one summary line in the activity log, with counts and reasons.

**What runs the clean-up automatically.** Each launch (interactive task, headless dispatch, mint and brainstorm)
triggers `orbit wt clean --unattended` after reserving its worktree. A drain triggers it after its first gather
and after writing its final report, including STOP and SIGINT/SIGTERM ends. These runs are detached, ignore HUP,
and send output to `~/.cache/orbit/wt-clean/<repository-key>/cleanup.log`; failures never change launch output
or exit status. A per-repository stamp written at the start throttles launches and drain starts to one run in
10 minutes; drain ends ignore that stamp. The whole-run lock still prevents overlapping sweeps. No timer,
scheduled job or GitHub call is added; `orbit update` and Ops refreshes do not trigger it.

Unattended clean-up is enabled by default; set `worktrees.autoClean: false` in `.orbit/config.json` to stop
these triggers before they spawn anything and make the unattended command a no-op. Manual `c` in the view and
`wt clean` are unchanged and remain the only clean-up runs that end idle sessions. The BATCH supervisor still
runs its documented manual preview and clean at the end of a run (chain/briefs/SUPERVISOR.md section 3).

Orbit's TypeScript memory protection is `install.sh`'s `claude-settings` step: it merges
`claude/settings.json` into the user settings, setting `typescript-lsp@claude-plugins-official` to `false`
at user scope, so Claude sessions start no TypeScript server through that plugin. A pending or failed step
leaves that default unapplied; an operator can turn the plugin back on.

`wt` defaults to `<main checkout>-wt` (`paths.worktrees`), but task dispatch creates worktrees inside
`<main>/.claude/worktrees/<branch>`. Orbit ships no watchman ignore for them. Only projects running a
watchman client from the main checkout need this: add `.claude/worktrees` (and `paths.worktrees` if it is
inside the checkout) to the root `.watchmanconfig`'s `ignore_dirs`. Turn watchman off for any client run
from a nested worktree, since the ignored subtree can otherwise make that client see no files. After
editing `.watchmanconfig`, remove and re-add the watch: watchman reads it only when a watch starts.

**File events: why worktrees can wedge macOS.** The symptom: macOS `fseventsd` pinned at 100 to 166% CPU and
about 3 GB resident for days (19, on 2026-10-29, since the laptop's last reboot), memory pressure at warn and no
idle cores, so `orbit load check` refused every lane; `killall` and `launchctl kickstart` cannot restart it under
System Integrity Protection, so only a reboot clears it (LOAD, `fseventsd-wedged`). The cause is this model:
every new worktree runs the project's full package install (about 199,000 files under one dispatch worktree's
`node_modules` in the project measured), and every clean-up deletes them again, and each create and delete is a
file event that fseventsd, Spotlight (mds) and Time Machine each consume. `orbit wt footprint [--json]
[<worktree>...]` (`ops/worktree_footprint.mjs`) counts both per worktree: the files under its `node_modules`
folders (what an install writes) and all its files (what a clean-up deletes), so the volume can be measured
before and after a change. The remedy, in Orbit:

- **A gentle sweep.** `wt clean` still renames each worktree into `~/.cache/wt-trash` at once (atomic, off the
  worktrees folders); the bytes then go through `_wt_sweep_trash`, detached, one trashed worktree at a time under
  `nice -n 19` and `taskpolicy -b` on macOS (`ionice -c3` on Linux when present), with a line per worktree in
  `~/.cache/wt-trash/sweep.log`. After its own run, each sweep also recovers runs left by exited sweepers
  (including runs from before owner records existed). A live cleaner or sweeper keeps its run; a short file lock
  makes ownership claims exclusive. Failed deletions stay logged for the next clean to retry; unreadable or
  malformed owner records are logged and left alone. It replaced a bare, unthrottled `nohup rm -rf` of the whole trash.
- **Reuse.** Dispatch continues a task's existing worktree rather than cutting a second one, and headless
  dispatch keeps a current npm install (npm's `node_modules/.package-lock.json` no older than
  `package-lock.json`) rather than running `npm ci` over it again. `wt clean` keeps anything not proved landed, holding unique local changes,
  locked or held, so live work is never deleted and reinstalled.
- **The newWorktree hint.** Every run of the project's `commands.newWorktree` gets `ORBIT_WORKTREE_INSTALL=lean`
  and `ORBIT_WORKTREE_PURPOSE` (docs/CONFIG.md): the project's script can install only what that worktree needs
  from its package manager's shared store. Orbit never symlinks `node_modules` into a worktree.
- **The hygiene step.** `orbit update` keeps Time Machine and Spotlight out of the worktree folders and the trash
  and prints the checklist for what it cannot do: Spotlight's privacy list, and a reboot if fseventsd is already
  wedged (How it loads and updates).

**One judge.** Every ✓ and ✗ comes from the records `_wt_clean --preview` prints. `_wt_facts` adds plain
facts only (TRUNK, MAIN, BRANCH, TAB, PROC), and `ops/clean_view.mjs` lays both out without judging
anything.

**Tabs, shells and the warning.** An open Ghostty tab or a shell never keeps a worktree and never warns:
it is a plain `open` line. The view warns (`! running`, in yellow) only when an eligible worktree has a
process still running there that is neither a shell nor part of an agent, such as a dev server started
from a tab or an editor. The warning is display only: `c` removes the worktree anyway, so stop the
process first if it matters. In a kept worktree such a process is a plain `running` line. Never counted
as activity: a claude or codex process and everything it started (`_wt_clean` judges agents), a prompt's
`gitstatusd`, `caffeinate`, the tab status watcher (`tab_status.mjs`) and the view's own processes (the
shell that drew it, fzf, lsof, node).

**Speed.** Opening the view runs the judgement fresh: about 10 seconds on 17 worktrees, mostly a
`git status` per worktree, the same as `wt clean --preview` before it. The menu pane is cached and costs
nothing.

**A zsh trap.** zsh abandons the whole command line when the last stage of a pipeline is a function with
its own redirect and a program in it exits 130, which fzf does on esc. The MAP viewer had that shape
(`... | ops_fzf ... >/dev/null`), so esc there ended the `ops` loop and left the pane at its shell.
`_wt_view` and the NOT LANDED viewer (`_wt_stranded`) brace the pipeline
(`{ ... | ops_fzf ...; } >/dev/null`); keep any new viewer the same.

**Streaming Node producers.** BACKLOG's full task view, MEMORY's topic viewer,
NOT LANDED's rows, MINT's work-type picker, UNBLOCK, TOKENS, LOAD, MERGE QUEUE
(including a project's Node status command), PROGRAMS' program/member rows and
ACTIVITY's initial rows detach the producer's stdin and relay its stderr through a pipe. Node saves terminal modes at startup and
restores them on exit; a producer that starts before fzf must not restore those
modes beneath the live picker. Diagnostics remain visible. MINT checks the
picker's exit before extracting the type code, so Escape cancels without minting.
PROGRAMS' detail pipeline and cached viewport movement run under fzf's preview
and transform capture; those Node processes have no terminal descriptors.

## ARISTOTLE: open a teaching session

The unnumbered **🧠 ARISTOTLE** row follows EINSTEIN in WORK. Enter opens a provider picker:
**Open teaching session with Claude** (the default) or **Open teaching session with Codex**. Choosing one
opens a new Ghostty tab through the same tab opener as SEEDLING, running `orbit aristotle` or
`orbit aristotle --codex` on the adopted project. Esc cancels. The command retains its qualification
receipt and voice setup requirements; see [ARISTOTLE.md](ARISTOTLE.md).

The read-only preview shows each area, level and date checked from `<ideas>/aristotle/PROFILE.md`, the
newest session note's date, and counts of the profile's Unrecorded decisions, Taught since last quiz and
Stale lists. Counts include top-level entries, not nested evidence. The Stale count is the saved record;
the session checks git for newly stale areas at launch. With no profile, the preview says no baseline
exists yet and the first session is the baseline quiz. Session notes live in
`<ideas>/aristotle/notes/YYYY-MM-DD-<slug>.md`; dated notes directly under `aristotle/` are also recognized.
The background builder caches this preview through the existing menu publisher when Ops opens, without
another Node process; reopen Ops to refresh it. Moving to the row
only reads the temporary cache and never changes the profile, notes or repository.

## BUGBASH: hunt, cross-check, approve and bash

The unnumbered **🐛 BUGBASH** row follows ARISTOTLE in WORK (before DRAIN). `ops/bugbash_view.mjs` builds
both the menu row (`<cache>/bugbash.row`, rendered in the spinner colour while a hunt lock or bash drain is live)
and the read-only preview pane (`pane.__bugbash__`) through `ops/menu_state.mjs` when Ops opens, adding
no extra Node startup. Reading the view never creates `.orbit/router/` or writes to the repository.

The preview summarizes:

- live hunt status (`<state>/bugbash/live.lock` or `live.json`, flagging a stale `live.json` when its runner pid is gone) and recent hunts from `<state>/bugbash/runs.jsonl` (`run`, `sources`, `outcome`, `findings`, and `cost`);
- plans awaiting approval under `<ideas>/bugbash/<run>/PLAN.md`, distinguishing cross-checked runs (with default included/excluded counts) from runs still needing `--cross-check`, keeping any recorded `approval.json` without `minted.initiative` (and without a matching on-disk `EN` initiative) visible as `resume pending mint`, while isolating malformed or symlink-escaping plans under `INVALID plans`;
- active and open bugbash bashes (`EN` initiatives with a `bugbash:` policy): drain state, scoped `orbit router grant bugbash` exception standing, bash spend against `budgetUsdPerBash`, and for each member its `rung n of N`, `attempts`, and `budget used` (plus live reserve/unknown-cost markers and any `reproducer-challenged`, `reproducer-altered`, or budget stop).

Enter opens `ops/bugbash.zsh` (`_ops_bugbash`) with three actions, each invoking the bugbash commands directly ([BUGBASH.md](BUGBASH.md)):

- **Hunt now (optional focus):** prompts for an optional area (`--focus`) and runs `orbit bugbash hunt`, refusing while `<state>/bugbash/live.lock` or a live hunt runner holds the lock.
- **Approve a waiting plan:** picks an unapproved or unminted waiting plan (`bugbash_view.mjs plans`). When `resumePending` is true (an unminted `approval.json`), it resumes `orbit bugbash approve <run> --approve` immediately via `_ops_run` with the recorded `approval.edits` flags. Otherwise it runs `--cross-check` via `_ops_run` when needed, captures `planSha256`, and opens an `ops_fzf` review picker (`--mode view --size wide --wrap no`, `review-rows`, wrapped `review-detail` preview, and `$TMPDIR`-only `review-edit` scratch state): `space` toggles inclusion in place (`reload-sync`), `p` opens the story-points sub-picker (`1`, `2`, `3`, `5`, `8`, `default`, flashing a header notice on existing `BF` tasks), `e` (or `__policy__`) edits policy fields (`--mode input`) or resets policy edits, `ctrl-y` (or `__approve__`) validates `can-approve` and runs `orbit bugbash approve <run> --approve --plan-sha256 <sha256>` with the selected edit flags via `_ops_run`, and `esc` cancels without writing. When `fzf` is absent, it falls back cleanly to direct `orbit bugbash approve <run>`.
- **Drain an approved bugbash initiative:** picks an open bugbash initiative (`bugbash_view.mjs initiatives`, previewing `orbit drain <EN> --check`) and starts `orbit drain <EN> --provider auto` (in a Ghostty tab through `_ops_drain_launch`, or foreground outside Ghostty).

`_ops_tty_sane` (`ops/ops_menu.zsh`, gated on `[[ -t 0 && -t 1 ]]`) snapshots `_OPS_TTY_BASE` at `ops()` entry before restoring cooked flags (`icrnl onlcr opost isig icanon echo`) at `_ops_menu_step`, after `_ops_run`, on `_ops_terminal`, and before `_ops_bugbash_approve`, preserving caller `erase`/`werase` bindings and leaving piped non-TTY test sessions untouched.

## EINSTEIN: run and qualify investigations

The **🔬 EINSTEIN** row follows SEEDLING in WORK and opens the Einstein page: its actions beside a wide
preview of the page, redrawn every second. The page leads with the run's state: while a run is live, a band
with a turning spinner and its elapsed time, then its phase, provider, lens, cap and the notes in its run
folder so far; a `live.json` whose runner is gone is reported as stale with the lock to inspect; otherwise
`○ Not running`. Under it: the last run (local time, lenses, outcome and cost), the schedule's cadence or
`off`, the pool's open proposals against `einstein.maxOpenProposals` (amber at the limit, where scheduled
runs pause), the open proposals grouped by run with their rank, title, lens, impact and confidence, and
each lens's graduation rate: graduated / (graduated + parked + rejected). A lens with no verdicts has an
unknown rate. Notes are parsed with `parseProposals`. A prominent **INVALID** entry names each malformed
run, its validation reason and original evidence path; healthy proposals remain readable and Qualify
lists only healthy runs with open proposals. The pool summary distinguishes known open proposals
from invalid runs, each of which contributes one scheduling backpressure item. Invalid runs add no
proposals or graduation-rate observations. Notes stay in place and are re-read after repair. Escaping
paths, filesystem errors and corrupt host state still report errors. The page writes nothing and
launches no model or account probe.

The row follows the run too: `🔬 EINSTEIN · live 12m · investigating` in the spinner colour while one is
live, `EINSTEIN · 3 open proposals` while some wait, adding an INVALID run count when needed, and
`EINSTEIN: run now and qualify proposals` otherwise.
`_ops_einstein_watch` keeps the row and the menu pane current: idle it only tests for `live.json` once a
second, live it rebuilds every five seconds, and between rebuilds the pane's spinner and clock are redrawn by
the menu's tick (`ops_view.sh pane` fills the pane's `{{spin}}` and `{{elapsed}}` from `anim.__einstein__`),
so the animation costs no extra process.

**Run now** offers automatic signal scanning or a lens. In Ghostty it opens the run in a tab of its own,
titled `🔬 Einstein · <lens>`, and returns to Ops at once; the tab shows the run's phase lines, its notes as
they are written and the outcome line ([EINSTEIN.md](EINSTEIN.md), "Following a run"). Outside Ghostty it
runs in the foreground with the same lines. It refuses while a run is live, whoever started it. It uses the
existing provider, sandbox, headroom and live-run lock. On-demand runs ignore scheduled cadence and proposal
backpressure. See [EINSTEIN.md](EINSTEIN.md) for configuration and scheduling.

**Stop the live run** replaces Run now while a run is live. It sends the runner SIGTERM through
`einstein_view.mjs stop`, after checking that the recorded pid is a running Einstein runner; the run is
recorded as `capped` and its lock released.

**Qualify** lists runs with open proposals and opens the selected run’s `PROPOSALS.md` in a seedling with
Claude or Codex. It reuses the note’s registered, locked backlog worktree when available, otherwise cuts one
through the existing seedling flow. Qualification requires Orbit’s built-in backlog. The seedling keeps the
same sandbox (Markdown-only output, Codex's own temporary folder), read-only repository, credential and MCP
restrictions, and seedling host landing flow. A qualification refused before its tab opens, or whose tab never opens,
removes the backlog worktree it cut and its temporary folder (`_bs_discard`).

The qualification brief presents one problem at a time: evidence, test result, impact and confidence first,
then solutions and their Executable by AI labels. It asks the spec questions needed to graduate the problem,
including an RS investigation when the solution is unknown or cannot be executed by AI. Yolo does not
approve proposals automatically. Each verdict stays in the problem’s YAML `verdict` field in `PROPOSALS.md`:
`graduated: <task-id>`, `parked: <reason>`, or `rejected: <reason>`. Clarifications and decision lines go in
its Qualification section; run provenance, fixed sections, problem ids and lenses are preserved.

Graduated tasks are minted only in the seedling backlog worktree with
`origin: {by: agent, via: einstein, note: <PROPOSALS.md path, home-relative as ~/…>, run: <Einstein run id>}`. The host expands `~` and compares real paths, so the note binds to its run while the task file names no home folder.
`backlog_cli.mjs list --json --origin via:einstein` filters them; `actuals --origin via:einstein` uses the
same provenance filter. After qualification import, the seedling host step proposes or lands the task branch
under the SEEDLING rules below; NOT LANDED warns when landing fails, is declined or is refused.

After the seedling exits, a host step imports changed verdicts from a private launch receipt. It verifies
each graduated task and its origin in the registered locked mint worktree, then updates host-owned
`<state>/einstein/qualified.json` and `verdicts.json` under a lock. Parked and rejected proposals cease
backpressure too. Investigator-written verdicts present before qualification never qualify themselves.
The exit snapshot is sealed even when import fails; successful receipts replay without rereading notes or a landed worktree. Each operator-confirmed verdict also gets `qualification: <current Launch UUID>` in its proposal record, so reopening Qualify can reaffirm an interrupted graduation with its original minted task id. An older unsealed launch cannot import a newer session’s note. Failed imports report why and retain the receipt under `qualifications/` for inspection/retry; no sandbox
permission is expanded to permit host JSON writes. The row refreshes when the Ops menu reopens.

## SEEDLING (brainstorm): a read-only sandbox for idea sessions

Choose **💡 SEEDLING · start an idea or task** in WORK, or run `wt seedling` (`wt brainstorm` is an alias).
Seedling qualifies a clear fix quickly and investigates an uncertain idea in stages. The session keeps its idea
note outside the repository. On the built-in backlog it can also write qualified tasks in its assigned worktree.
On a project whose own backlog CLI declares `backlog.write`, it writes new tasks and the operator's decisions on
existing tasks as a changeset beside the note, which the host applies with that CLI after the session exits and
proposes as a pull request (docs/CONFIG.md, "Seedling changesets"). Otherwise a ready idea stays a draft in the note;
`wt mint`, a shell command, starts the project's mint interview from it.

**The flow.** When there are saved idea notes, the row first offers recent seedlings or **New seedling**.
Typing filters them by substring; a topic no row matches becomes the new seedling's topic on Enter, so you can
type the idea straight into the picker. **New seedling** asks for the topic in a few words (the shared input
box). Then choose the model: 🟠 Claude
on the configured supervisor model, or 🟣 Codex at high reasoning. It refreshes the brainstorm space, then opens a new Ghostty tab
there through `_agent_tab`, titled `💡 <topic>`. The tab keeps the lightbulb and topic through the live
status titles (`AGENT_LABEL`), for example `🟠 ⏳ 💡 Levy reminders by SMS`, and a Claude session is named
`brainstorm: <topic>` for `/resume`.

| Recent seedlings key | Action |
| --- | --- |
| type | Filter recent seedlings by substring. |
| Enter | Resume the highlighted idea, start New seedling, or, when nothing matches the typed text, start a new seedling with that text as its topic. |
| `ctrl-o` | Open the highlighted idea note in the system viewer, keeping the picker open. New seedling has no file and says so in the bar. A chord, not a bare letter: the picker filters on what you type. |
| `ctrl-r` | Review the highlighted parent's split proposal ("Review a Seedling split" below). |
| `ctrl-e` | Review child results and the next pending question for the highlighted parent. |
| `ctrl-l` | Launch the highlighted parent's approved split, or show its children again ("Launch an approved split" below). |
| Esc | Cancel. |

**Resume a seedling.** Recent notes show whether Enter resumes a conversation or continues from the note.
The launcher uses the same chooser as worktree resume: an available exact conversation for the chosen provider,
then the saved idea note, then a fresh brief. Claude resumes with `--resume <id>`. A saved Codex conversation is
refused: its policy diagnostic cannot inspect a resumed thread. Use the launch command's `--fresh` to start a new
session under the checked profile; the existing idea note is preserved. Missing Codex transcripts still use the note.
Changing provider starts a new conversation seeded with the note. No newest-thread guess is made in the shared
space, and transcripts stay in their provider's storage. Notes from another recorded project and critique
files are excluded. Legacy notes without session metadata continue from their text. **New seedling** starts a
new conversation; the launch command's `--fresh` also bypasses the saved conversation and note context.

A fresh Claude launch allocates a UUID and passes `--session-id <uuid>`. Before the tab opens, the launcher adds
`Project`, `Provider`, `Session`, `Launch` and, when present, `Backlog worktree` to the note's header, preserving
its existing content. Codex starts with `Session: pending`; Orbit's existing Codex notifier records the real
thread ID after a turn and still calls any chained notifier. Until that ID or its transcript is available,
resume falls back to the note. The brief tells both models to preserve these fields. A still-registered,
brainstorm-locked backlog worktree is reused when resuming; if it was cleaned up, a new one is cut. The permanent
space is refreshed on resumed opens too.

This is a label and resume change. `brainstorm.mcpServers`, `brainstorm.model`, adapter names, internal code names,
`chore/mint-brainstorm-*`, `<worktrees>/brainstorm` and the configured ideas folder retain their existing meanings.

**The brainstorm space.** One permanent checkout, `<worktrees>/brainstorm`, detached with no branch,
made with a plain `git worktree add --detach` (no dependency install, no env links, no git hooks) and
locked with the reason `ops brainstorm space`, which marks it. Every open fetches `origin/<base>`,
checks it out detached (even if a branch was checked out by hand), resets and runs `git clean -ffdx`,
with git hooks off, so its HEAD is `origin/<base>` and its tree is clean. Only a worktree carrying the
mark is ever reset: the main checkout, a worktree made at that path by hand and a foreign folder are
refused and left as they are. A space deleted by hand is unlocked, pruned and made again. An **orphaned** space,
whose registration in the main checkout is gone (the main checkout was cloned again while its worktrees folder was kept,
so the folder's `.git` file names a `<main>/.git/worktrees/<name>` that is missing or no longer points back at it), is
moved aside to a timestamped sibling, `<worktrees>/brainstorm.orphaned-<YYYYMMDD-HHMMSS>`, with every file it had,
and the space is made again; one line on stderr says where it went, and BRAINSTORM or EINSTEIN Qualify carries on.
Before the move its `.git` is rewritten to name an admin folder that does not exist, so git run in the moved folder
can never read or write the rebuilt space's HEAD and index; it is still an orphan, so WORKTREES lists it under
**ORPHANED**. A folder with no `.git`, one whose `.git` names another repository or is malformed, and a registered
worktree without the mark are still refused (`move it aside and retry`) and left exactly as they are. The space never shows
in the `wt` picker or a BACKLOG worktree tag (both read branches, and the picker skips it by path), `wt clean` never
judges it, and the WORKTREES view lists it under **PERMANENT** with the sessions open in it rather than
as a blocked worktree. Several brainstorm tabs share it: their launch sets
`AGENT_SHARE=1`, so the one-agent-per-worktree guard still refuses a second agent everywhere else,
including a plain `claude` typed in the space.

**The sandbox.** The session has the open web, reads everything but credentials (the repo, the backlog, cross-session
memory, the Ops files, the project's read-only data, the project's MCP servers' corpus, library docs through context7)
and keeps Markdown files in one place, the ideas folder `<ideas>/` (on the built-in backlog, task files in its backlog
worktree's backlog folder too). Its shell also writes scratch files of any kind in a temporary folder: Codex's own,
made for the session and removed when Codex exits (below), or Claude's sandbox's per-user one. The same walls stand in yolo (none of them
prompts), where a Claude launch adds only the flag that removes prompts and a Codex one adds nothing: `_yolo_own_flag`
leaves yolo's bypass flag off a command line that names a permission profile, since that flag replaces the profile.
Before the tab opens, Codex reports the policy those flags give it (`codex debug prompt-input`, no model turn), and the
launch refuses, naming what stands in the profile's place, unless the sandbox, approvals, network, writable roots and
denied reads are the profile's; a report that cannot be read refuses too. The same report lists the session's tools, and
the launch refuses one that offers sub-agent tools, naming them. Inside the tab, after routing chooses the worker
home and model, it checks again under that exact environment and argv before starting Codex. The worker's login and
config (`CODEX_HOME/auth.json` and `CODEX_HOME/config.toml`, resolved through symlinks) join the default denies and any
earlier home denies; its shell exclusions are retained, and any `CREDENTIAL_VARS` entry under
`shell_environment_policy.set` (or an unreadable config) refuses the session. A worker config granting extra roots, an
unknown enabled MCP server, or an unreadable query refuses the session. Relative or glob-bearing `CODEX_HOME` values
refuse too. Ideas folders are canonicalised before being named as writable roots. There is no bypass switch for these
checks.

| | Claude (configured supervisor) | Codex (high reasoning) |
|---|---|---|
| Web | `WebSearch` and `WebFetch(domain:*)` pre-approved, so no fetch prompts; the `WebFetch(domain:*)` rule also pre-allows every host for sandboxed commands (`curl`, `git` over HTTPS); no `allowedDomains`, no `strictAllowlist` | the `brainstorm` profile's `network.enabled = true`: direct, unrestricted network for commands |
| Edits | a seedling writes its note with `Edit` and `Write`, whether or not it has a backlog worktree (or from the shell), behind two barriers, since these tools do not run in the sandbox. The edit guard: a PreToolUse hook (`brainstorm.mjs edit-guard`, matcher `Edit\|Write\|MultiEdit\|NotebookEdit`) that refuses any path outside the ideas folder, `../` and symlinks resolved, any path not directly in that folder (a folder beneath it, or a `..` step, as written: the shell could swap such a folder for a link after the guard has judged it), any file that is not a `.md` file (as written and as resolved, so a symlink named `x.md` to `real.mjs` is refused too) and any payload it cannot read. Its command ends `\|\| exit 2`, which turns a non-zero exit (a guard that crashes or cannot load) into a refusal; `onFailure: 'block'` refuses a timeout too. Neither holds when hooks are off, so the settings pin `disableAllHooks: false` over a project's or user's `true`, and the deny rules stand without hooks: an `Edit(...)` rule for each of the sandbox's `denyWrite` paths (the Markdown-only globs among them) and one for every folder beneath each writable folder, all derived from the sandbox's own lists. Edits directly in the ideas folder need no prompt; `NotebookEdit` stays disallowed. Residual: a note swapped for a link inside one tool call, between Claude Code's own symlink refusal and its write (`docs/research/seedling-sandbox.md`) | `apply_patch` only inside the writable folders, and only `.md` files in the ideas and backlog folders (the profile's deny globs below); any file in the session's temporary folder |
| Shell | Claude Code's sandbox (`--settings`): `allowWrite` = the ideas folder; `denyWrite` = the space, `<worktrees>` and the main checkout (its `.git` too, so no commit, branch or backlog lock) plus three glob patterns per writable folder that together match every file in it with an extension other than `.md` (`markdownOnlyDenies`: a dotted name whose last character is not `d`, one ending in `d` but not `md`, one ending in `md` with no dot before it; classes lowercase, since macOS matches case-insensitively, and `-` first); `allowUnsandboxedCommands: false`, `excludedCommands: []`, `failIfUnavailable` | Codex's built-in `:read-only` permission profile extended with `write` paths (`default_permissions`): the ideas folder and, on the built-in backlog, the backlog folder, each with the same three patterns as `deny` globs, and the session's temporary folder, any file type (below); `approval_policy="never"` so nothing escalates |
| Credentials | `denyRead` and `Read(...)` deny rules (so the shell and the Read tool alike) on `~/.claude.json` (every project's MCP server entries and their tokens: the Supabase token source), `~/.claude/.claude.json`, `~/.claude/.credentials.json` (and Claude's `.credentials.json` wherever `CLAUDE_SECURESTORAGE_CONFIG_DIR` or `CLAUDE_CONFIG_DIR` moves it, plus `.claude.json` under `CLAUDE_CONFIG_DIR`, at their real paths too), `~/.codex/auth.json`, `~/.codex/config.toml` (and `CODEX_HOME/auth.json` and `CODEX_HOME/config.toml`, at their real paths too), `~/.ssh`, `~/.aws`, `~/.config/gh` (and gh's folder wherever `GH_CONFIG_DIR` or `XDG_CONFIG_HOME` moves it, at its real path too), `~/.netrc`, `~/.git-credentials`, `~/.config/git/credentials` (and `$XDG_CONFIG_HOME/git/credentials`, at its real path too), `~/**/.env*` and `~/Library/Keychains`; `SUPABASE_ACCESS_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` and `GITHUB_ENTERPRISE_TOKEN` scrubbed from sandboxed commands (`sandbox.credentials.envVars`). A deny rule holds in every permission mode, yolo's included | the same paths as `deny` entries of the profile, absolute; the same variables through `shell_environment_policy.exclude`, with any list the operator's Codex config already has; a Codex user, routed worker, or repo `.codex/config.toml` (or `-c` override) that sets any of those variables under `shell_environment_policy.set`—or cannot be parsed—refuses the launch and names it |
| Other tools | mutating Supabase tools, worktree, cron, remote-trigger and workflow tools disallowed (`--disallowedTools`, which holds in yolo too); `Skill` and `Agent` pre-approved (a subagent inherits these settings, the sandbox and the hooks); `--no-chrome`; a PreToolUse hook refuses an `Agent` call that asks for `isolation` | apps (the Supabase connector auto-approves SQL), computer use and browser control disabled; no sub-agents (`agents.enabled=false` with both `multi_agent` flags off: `--disable multi_agent` alone leaves them on, since a model's catalog entry offers the tools and `codex features list` shows only the flags. Proved against codex-cli 0.166.0, `tests/brainstorm-codex-walls.test.mjs`; a session can still start another CLI from its shell, a child of the sandboxed shell with the credential files denied, which was not probed); every configured MCP server switched off except the two below |
| MCP | `--strict-mcp-config`: the project's `brainstorm.mcpServers`, the GitHub door `github_read` (below), the `design-map` server when the project has a built map (below), context7 (`https://mcp.context7.com/mcp`, docs), and for a UI seedling Refero (`https://api.refero.design/mcp`, read-only research; below) | the project's servers, the GitHub door `github_read` and the `design-map` server (approved without prompting), context7 (docs, from a plugin) and, for a UI seedling, Refero at its official endpoint. `codex mcp list --json` discovers every enabled server, plugin-provided ones included; the launch switches off other names and asks again under its final flags. Any unexpected server still enabled refuses the launch, with its definition file when located |

Where gh's token cannot be reached. A login keychain answers `security find-generic-password -w` without a prompt, and
gh's keyring library reads through that binary, so before this wall a sandboxed shell could read a keychain item in
both profiles. `security` reads the keychain's file in its own process, so denying `~/Library/Keychains` refuses the
lookup, the file and a hard link to it. Claude's sandbox also takes the `Read` deny rules, so that layer holds it
alone as well (`seedling shell cannot read a keychain secret`). git's plain-text credential store (`~/.git-credentials`
and `$XDG_CONFIG_HOME/git/credentials`, defaulting to `~/.config/git/credentials`) and Codex's `config.toml`
(`~/.codex/config.toml` and `$CODEX_HOME/config.toml`) are denied in every layer the same way; a `CREDENTIAL_VARS`
entry under `shell_environment_policy.set` in any Codex user, routed worker, or repository config (which Codex applies
after `exclude`) refuses the launch and names it. gh's config folder, git's XDG credential file, and Claude's
config/credentials folders follow the launch's environment: a `GH_CONFIG_DIR`, `XDG_CONFIG_HOME`, `CODEX_HOME`,
`CLAUDE_CONFIG_DIR` or `CLAUDE_SECURESTORAGE_CONFIG_DIR` that is not absolute, or whose path or symlink target contains
glob characters, refuses the launch because the walls could not name the path (setting a default location such as
`~/.claude` or `~/.config` counts as no relocation). Limits: a variable set only by a shell profile the launch's process
never loaded is not seen, a custom `git credential-store --file=<path>` outside the default/XDG locations is not named,
and the keychain wall was proven on macOS only — Linux's Secret Service over D-Bus is not tested because no machine with
a Secret Service ran it (on Linux, use `gh auth login --insecure-storage` into `hosts.yml` or host-exported `GH_TOKEN`,
and see `docs/research/seedling-sandbox.md`).

Where the `.md` wall holds: Claude Code applies write globs on macOS and skips them on Linux and WSL2 (its sandbox
mounts concrete paths there), and Codex's documentation calls `write` and `deny` globs less portable off macOS; the
folder grants hold everywhere. A name with no dot (`Makefile`, `evil`) passes the patterns: nothing executes or imports
one from an ideas or backlog folder. Recorded observation (2026-10-12, macOS, Claude Code 2.1.296 and Codex CLI 0.160.1,
scratch folders, one haiku turn per Claude mode and `codex sandbox` with no model turn): in the writable folder a new
`t-new.md`, `archive/new.md`, `T.MD` and a dotless `evil` were allowed and `evil.mjs`, `EVIL.MJS`, `.env`, `x.sh`,
`x.cmd` and `t.md.bak` refused with `Operation not permitted`; the main checkout and the snapshot refused; `~/.claude.json`
and a `.env` unreadable; `curl https://example.com` answered 200. Claude's verdicts were the same under
`--dangerously-skip-permissions` and `--permission-mode default`, and a baseline run without the three patterns
allowed `evil.mjs`. The glob dialect has no negated class: `[!d]` is read as a literal `!` or `d` by Claude Code (Codex
reads it as a negation), which is why the patterns enumerate their classes.

Codex's temporary folder. `:read-only` has none, so the launch makes one for each session (a new private
`orbit-seedling-*` folder under the host's temporary root: `_bs_tmp` in Ops, passed as `--tmp`, or `seedlingTmp`) and the
tab removes it as soon as Codex exits, before any host step, with `command rm` (so a Ctrl-C during landing, or an `rm`
alias in the operator's shell, cannot keep it). A launch refused before its tab opens, or a tab that never opens,
removes it too, with the backlog worktree that launch cut while it is untouched (`_bs_discard`). A split child on Codex
makes its folder at the claim and records it in the attempt (`seedling_split_launch.mjs`); its tab removes it the same
way, a refused build removes it before marking the child failed, and `open-failed` removes it too. An Einstein run on
Codex makes one the same way, removed when the run ends, and passes the same preflight (`codexPreflight`;
docs/EINSTEIN.md). The profile writes it, any file type,
and `shell_environment_policy.set` points `TMPDIR` at it and `TMPPREFIX` inside it, since zsh makes here-documents from
`TMPPREFIX` (default `/tmp/zsh`). The rest of /tmp stays read-only, so a here-document in macOS's bash or `sh` (made in
/tmp whatever `TMPDIR` says) is refused; a shell tool on zsh is not. With the network on, Apple's `git` launcher keeps its
`xcrun` cache in the per-user temporary folder, also read-only: the `git` entry is there from the space's refresh, and a
tool it has never cached prints `couldn't create cache file` once and still runs. BF-MW2WV7DAYZPC records the probe.

Not `codex -s read-only`: the CLI flag replaces the permission profile, so the ideas folder would be
read-only too. Staging data comes from `ops/brainstorm.mjs supabase-mcp`, which starts the main
checkout's configured `mcp-server-supabase` with its token (`~/.claude.json`, local scope), pinned to
the configured environment's ref with `--read-only` whatever that config says: `execute_sql` runs in a read-only
transaction and `apply_migration` refuses. the project's MCP servers runs from the main checkout, which holds its
key. The snapshot has no `node_modules`, so the brief sends backlog CLI reads to the main checkout
(`cd the main checkout && the backlog CLI list --json`); writes there are refused like any other. Limits:
Claude's sandbox also lets commands write its own per-user temp directory (scratch, never repo
state). A shell command typed after `!` in a Claude session runs outside the sandbox; Socrates is
asked for by the session itself, through the authenticated review described below.

**The GitHub door.** A seedling's shell cannot run `gh`: `~/.config/gh` stays a denied credential file, because that
login can write to the repository and the seedling has the open web. Its reads come through `github_read`
(`ops/github_read_mcp.mjs`), an MCP server each agent starts on the host side, outside the shell sandbox, as it starts
the project's brainstorm servers. It writes nothing. It reads three things, in the project's own repository only: a
pull request's title, state, body and checks (`pull_request`), the open pull requests (`open_pull_requests`), and a
workflow's recent runs (`workflow_runs`). There is no passthrough to `gh`: each tool builds one fixed `gh pr view`,
`gh pr list` or `gh run list` from a checked number, count or workflow name, so creating, merging, commenting and
dispatching have no spelling, and another repository cannot be named. The repository is the main checkout's `origin`,
read on the host and always passed to `gh` with its host (`github.com/owner/repo`; `ssh.github.com` and
`www.github.com` read as github.com), so `gh`'s default host is never asked. The door reads only a host `gh` holds a
login for: a host its `hosts.yml` lists (under `GH_CONFIG_DIR`, `XDG_CONFIG_HOME/gh` or `~/.config/gh`; a keychain login
is listed there too), or github.com when `GH_TOKEN` or `GITHUB_TOKEN` is set. Any other origin (gitlab.com, a custom
SSH host alias, a local path, none) reads nothing, runs no `gh` and says why. `gh` gets only that host's own token:
github.com's two variables there, none for an enterprise host, which reads with its stored login, and never
`GH_ENTERPRISE_TOKEN` or `GITHUB_ENTERPRISE_TOKEN`, which `gh` would send to any host but github.com. `CLICOLOR_FORCE`
and `GH_FORCE_TTY` are dropped (`gh` colours its JSON on a pipe under either, `NO_COLOR` or not), with `GH_REPO`,
`GH_HOST` and the debug variables. An answer is kept for a minute and `gh` runs at most once every five seconds, so one
session spends at most 720 lookups an hour of the account's shared API pool; a failed lookup is not kept. It returns an
allow-list of fields, never `gh`'s whole answer, with anything shaped like a GitHub token blanked, and it returns
neither the login nor the remote's URL. Codex's launch check accepts the door only at this main checkout. What it
opens: pull request text in a private repository, to a session with the open web. The session could already read that
repository's code. An Einstein run (docs/EINSTEIN.md) has the door too, the same server with the same reach, so an
unattended investigator with the open web reads that pull request text as well. Its agent keeps `GH_TOKEN` and
`GITHUB_TOKEN`, the door's login when `gh` has no other, and its shells lose them as a seedling's do; every other
credential variable is removed from the run's environment.

Recorded observation (2026-11-05, macOS, Claude Code 2.1.309 and Codex CLI 0.166.0, one turn each under the launch's
flags in a scratch folder): `gh pr view` in the shell failed with `operation not permitted` for both agents, and the
door's `pull_request` returned the title and state. **The keychain route is closed.** The configuration folder deny
does not cover a login `gh` keeps in the macOS keychain, and before BF-MW3DJI45M3EV a sandboxed shell could read a
keychain item with `security find-generic-password -w`. Denying `~/Library/Keychains` refuses that lookup in both
profiles: `seedling shell cannot read a keychain secret` (`tests/brainstorm-codex-walls.test.mjs`) creates a throwaway
item, reads it on the host, and fails to read it from each sandbox. That proof is macOS only (see "Where gh's token
cannot be reached" above).

**The BRAINSTORM design map.** A valid configured design map adds its folder and search command to the
brief. `ops/brainstorm.mjs command` and `ops/brainstorm_brief.mjs` accept repeated
`--domain <canonical-domain>` flags to include directives for those domains. The normal menu launch has
no domains and carries the pointer only. The pointer and snippet together stay within 1,200 characters;
a missing or invalid map contributes no content. See [domain selection](DESIGN-MAP.md).

**The design-map server.** When the project has a built map (`index.json` in `designMap.dir`), a seedling's servers
include `design-map`, for both agents: `ops/design_map.mjs mcp --dir <map>`, whose `search`, `get` and `directives`
change nothing and whose only write is its query log. The agent starts it on the host side, outside the shell sandbox,
as it starts the project's servers and `socrates`, so its search has the network and the reranker's key, and the log
is written in the main checkout, which the shell may not touch. No wall changes: the shell keeps its sandbox and the
server is pre-approved like the project's servers (`mcp__design-map`; `default_tools_approval_mode="approve"`), named
under `--strict-mcp-config` and held by Codex's inventory check to exactly that command and those arguments. A
`design-map` registered by `orbit design-map setup` does not reach the seedling: the launch's definition replaces its
command and arguments. The entry carries `ORBIT_DESIGN_MAP_RUNTIME` for both agents, since without it the server ranks by
BM25 alone. Codex hands a stdio server only a short list of variables, so its entry also names the rerank backend's key variable (`TYPESAFE_API_KEY` by default) in
`env_vars` (the name, never the value) and waits up to 180 s for a call. The brief sends the agent to these tools first
and to the CLI search only when the server is absent. A project with no built map gets neither the server nor those
words, and a `design-map` of the project's own under `brainstorm.mcpServers` stands in its place.

**A UI seedling.** A topic carrying the `#ui` tag (or a `ui:` prefix), or `--ui` on `ops/brainstorm.mjs command`,
makes the seedling UI-scoped ([UI-DESIGN.md](UI-DESIGN.md)): the brief gains a `## UI design` section (the Refero
skill, the cross-domain map query, the `## Design handoff` note section and the evidence record), and the sandbox
gains one read-only research server, Refero at `https://api.refero.design/mcp`, for both agents: Claude under
`--strict-mcp-config` beside context7, Codex with the plugin's `refero` kept on and defined at that endpoint. Nothing
else changes: the same denied tools, the same `.md` wall, the same credential denies, and a `refero` server at any
other host still refuses the launch. The sign-in is the operator's, once, in the client (the /mcp menu of a Claude
Code tab, `claude mcp login refero`, `codex mcp login refero`); a seedling that finds it missing records
auth-required and goes on. A seedling
cannot create a Claude Design artifact: it hands creation to the task tagged `ui` it mints. A plain topic gets none
of this.

**The backlog worktree.** When the project's backlog is Orbit's built-in file backlog (`backlog.cli` is
`ops/backlog_cli.mjs` or a shim to it), a new seedling first cuts, outside the sandbox, a backlog worktree (a resumed one reuses its recorded tree when available):
`chore/mint-brainstorm-<topic slug>` from fresh `origin/<base>` under `<worktrees>`, named like a MINT worktree
(`backlog_mint.mjs`, with `-2`, `-3` when the name is taken), and passes it to `brainstorm.mjs` as `--backlog-wt`.
Its backlog dir becomes a second writable path, and the session may mint tasks there (the CLI's `new`), edit their
summaries, acceptance criteria, points and `depends_on` in the files, change status and run `lint`, all by running
the main checkout's CLI in that worktree (`cd <backlog wt> && node <main>/<cli> ...`; the worktree has no
`node_modules`). What changes:

| | Claude | Codex |
|---|---|---|
| Edits | the edit guard allows the backlog dir beside the ideas folder, on the same terms (files directly in it; a folder beneath it is denied to the edit tools), and edits to those two folders need no prompt | `apply_patch` in either folder, `.md` files only |
| Shell | `allowWrite` adds `<backlog wt>/<backlog dir>`, with its three `.md`-only deny patterns. A `denyWrite` entry wins over an `allowWrite` beneath it, so `<worktrees>` is no longer denied whole: `denyWrite` lists the space, the main checkout, every other worktree under `<worktrees>`, and everything in the backlog worktree beside its backlog dir (its `.git` among them). Nothing else outside the session's folder is writable anyway | the `brainstorm` profile gets the backlog dir as a second `"write"` path, with the same `deny` patterns |

Backlog writes use private `orbit-write-*` directories with a `.md` payload, and the `orbit-status-lock`
directory serializes task changes. Before launching or resuming the sandbox, the host reserves the old
`.status.lock` with an empty `moved-to-orbit-status-lock` directory inside it. Keep that reservation: it makes
older CLIs refuse writes instead of racing the new lock. It creates no git artifacts. Ordinary CLI writes
prepare the same reservation themselves; an existing legacy lock without that marker is refused for inspection.
On SIGINT, SIGTERM or SIGHUP, the backlog CLI finishes its task write, releases `orbit-status-lock` and exits
with the signal's code (128 + n). The permanent legacy reservation stays in place.
The Markdown deny patterns stay unchanged, including inside scratch directories.

The backlog worktree is cut locked, with the reason `orbit:brainstorm=<topic slug>` (`BACKLOG_LOCK_PREFIX` in
`ops/brainstorm.mjs`), beside the space's `ops brainstorm space`. Both reasons are foreign to the worktree owner
(`plugin/lib/worktree-owner.mjs`): in yolo the rule-bypass guard neither refuses the session's writes there as "a
worktree no session owns" nor claims the worktree, no launch is handed it, and the edit guard above stays in charge
of what the session may write. Unlike the space's mark the reason is `orbit:*`, so `wt clean` does not keep the
worktree as `locked`. A live agent in the brainstorm space named `brainstorm: <topic>` holds every tree whose
lock has that topic's slug, including numbered collision branches. It keeps the tree between turns too;
WORKTREES shows who owns the seedling backlog worktree. After the session exits an untouched tree is released
and removed, and one holding uncommitted task files is kept as dirty. Claude's process registry supplies its
name. A Codex launch with a backlog tree puts an `[orbit-seedling:…]` marker in its prompt argv, encoding its launch token, project,
topic and backlog worktree. The live-agent collector reads the full process command line and verifies those
host-supplied facts against the project's configuration and Git worktree registration: the process must be in
the marked brainstorm space, and its backlog branch and lock must match the topic. Missing or malformed
markers, foreign projects, unrelated branches and unregistered paths supply no identity. Editable notes are
resume state, not ownership authority: changing, replacing or reopening one cannot create, redirect or revoke
a live launch's hold. This works while
Session is still `pending`, after notification and between turns, without assigning a shared daemon's newest
thread to a topic. The process must still be alive: a saved note alone holds nothing. Ordinary unnamed Codex
sessions retain the ordinary folder and by-path rules; launches made before this marker was introduced do too.

A project with `designMap.log` has one more host step, with or without a backlog worktree: after the agent exits, the
tab runs `orbit design-map collect-log`'s script, which moves the session's spooled search rows into the log
(docs/DESIGN-MAP.md, "Optional query log"). Its failure never replaces the agent's status in the tab.

Nothing in the sandbox can commit or push: `.git` is denied. After the agent exits, the tab's host shell runs
`ops/seedling_land.mjs --main <main> --worktree <backlog wt> --base <base> --note <idea note>` outside the sandbox.
It checks for backlog-only changes on a `chore/mint-brainstorm-*` branch and runs the built-in backlog lint before
staging. With yolo on, it commits the backlog folder with the task ids, titles and home-relative idea note, pushes
and opens a pull request. Required checks allow auto-merge with a repository-supported merge method; otherwise
the host waits for every check to pass before merging. With yolo off, it asks once in the tab (default no): yes
commits, pushes and opens the pull request, and merges nothing. A later session updates an existing open PR;
an already merged branch is refused and its files retained. Only backlog paths authored since the branch fork (including staged, unstaged and untracked work)
whose content still differs from `origin/<base>` count as landing work. Changes made only on the base, or
authored content already held by the base, mean no action. An unreadable base or missing merge base fails validation. The tab keeps the
agent's exit status even if landing fails, and the sandbox gains no permission.

After the agent exits, its tab follows landing by default. Outside yolo, closing the tab at the
consent prompt declines publication and keeps the worktree. After consent, **Handoff accepted**
means a detached host worker owns lint, commit, push, PR publication and the project's merge policy.
It is safe to close the view at that point. Closing it leaves the worker running. The Einstein
qualification import also survives a hangup and hands off to landing with the same consent rule.

The view prints the task IDs and each landing step. `✓ commit` means this run made a commit.
`✓ already committed` identifies a retry with committed work. **Merge queued** means GitHub accepted
auto-merge or the host pinned the revision for the project lander. Outside yolo the PR **awaits review**
until someone merges it. **Officially in the backlog** requires a merged PR in the recorded repository,
with the expected base, PR number, head commit and task file revisions on that base. No changes produces
`Nothing to land`. Failed checks, queue removal and a closed PR leave the log, PR number and task IDs
available for recovery through Ops → NOT LANDED. A GitHub read error shows unknown and retries.

To reopen the latest attempt, run the **Reopen progress** command printed in the tab. From another shell
with the same Orbit state directory, you can also use the main checkout and the Seedling's backlog worktree:

```sh
node "$ORBIT_HOME/ops/seedling_land.mjs" --main "$ORBIT_MAIN" --progress "/path/to/seedling-worktree"
```

Both forms open a host view. Reopening reads the journal without starting an agent, committing, opening
a PR or requesting a merge. The terminal and tab title share one GitHub observation per minute per PR
while active. Closing every view stops polling. Reopening checks again, or displays the saved verified
merge for that attempt. Logs live in `$ORBIT_STATE_DIR/seedling-land/` (default `<main>/.orbit/seedling-land/`).
The per-worktree `<key>.json` journal names the attempt, its log, worker, task IDs and publication identity.
Each attempt keeps its own log. If the worker disappears before publication completes, reopen progress
to see the interrupted step and inspect the retained work in NOT LANDED.

**NOT LANDED** is the warning for a land that failed, was declined or was refused. It lists such a worktree for every task file its backlog dir adds or changes against
`origin/<base>`, committed or not, edits to tasks already on `<base>` included, until it lands; it lists and resumes,
and does not commit, push or open a pull request. One with no backlog change is not listed, and `wt clean` removes
it like any worktree with no work of its own. A project with its own backlog CLI (it may write a database or need
the network), or none, gets no backlog worktree, and its sessions launch exactly as before.

**The idea note.** One per session at `<ideas>/<date>-<topic slug>.md`, outside any repo;
the same topic on the same day continues the same note. Its sections: Idea, Who it is for, Verdict
(parked, rejected, duplicate or ready), Decisions, What already exists, Related task ids, Open questions, Socrates.
Decisions is a curated log, one line per `Operator decision (YYYY-MM-DD): ...` or
`Agent decision (YYYY-MM-DD, yolo): ...`, kept current with the reasons and considered options. It is the
source for criteria and specs alongside verified facts. When minting directly in the backlog worktree or through
`wt mint` from the note, the session copies the decision lines that bear on each new task verbatim into its body.
On the built-in backlog it sets `origin: { by: operator, via: seedling, note: <path>, session: <id> }` (docs/CONFIG.md),
writing the note path home-relative as `~/…` when under the home folder, and keeping its absolute path otherwise.
It reads Session from the current note header at mint time. Missing, blank or `pending` Session means the session
key is omitted; Launch and a guessed shared-checkout thread are never substitutes. An existing task that the
seedling edits retains its original origin.
The session never writes cross-session memory. Commercial or pricing ideas stay out of the ideas
folder: the brief sends them to the private commercial store (Google Drive `Commercial/`, which
replaced the archived private commercial repo), with only a pointer in the note.

**The adaptive brief** (`ops/brainstorm_brief.mjs`) is shared by Claude and Codex, on fresh launches and
when continuing a note. Its ordered stages are freestyle capture → intent clarification → split / research
route → proportionate investigation → decisions → qualification / mint → host handoff. Depth follows
uncertainty: a small already-specified fix gets quick qualification without a full interview or web survey.
The agent reuses known answers and asks one consequential missing question at a time. Early orientation reads
can inform clarification. Before substantive research it displays the corpus, domains and question that guide
the lookups; brief progress does not ask permission for every read. Deep research becomes a bounded RS task,
with sources and a stopping condition. Split proposals name the matters assigned to each session and require
explicit approval, renewed for further subdivision.

**Review a Seedling split.** In Ops → Seedling, highlight the saved root parent and press **Ctrl-R**.
You can do this while the parent tab is open. Scroll through the host's review to see the project,
parent ID and note, proposal ID and revision, full checkout SHA, shared decisions and exact concurrent
count. Each child has a stable ID, display name, provider, scope, exclusions and expected output.
Two children can share a display name. **Ctrl-Y** approves every listed assignment together. The host
returns a **split proposal receipt** for the displayed snapshot. Capacity and tab opening belong to
admission. Review alone reserves zero slots and opens zero tabs.

**Esc** cancels a pending review. **Ctrl-D** declines the roster, including when you want to decline
only one member. EOF leaves the pending version without approval. Have the parent stage a higher
revision and review it to try again. On an approved version, reopening shows the original receipt.
Esc returns and Ctrl-D revokes unused approval. Enter in the recent Seedlings picker continues the
ordinary unsplit session. To keep working in one session, use Enter and skip split review.

The parent stages one fenced `seedling-split` JSON object in its ordinary idea note. It supplies
`project` (absolute main checkout), `proposal` (stable ID), positive integer `revision`, `checkout`
(full commit SHA), `decisions` (verbatim single-line strings), `concurrency` (the roster size), and
`children`. Each child supplies `id`, `name`, `provider` (`claude` or `codex`), `scope`, `exclude`
and `output`. Use single-line text, unique child IDs and at most 64 KiB of proposal JSON. Parent and
child IDs in the review identify the participants independently of their names or provider sessions.
Ops assigns a root ID on the first review, including for an older note without launch metadata.
It stores the version history in the main checkout's `.orbit/seedling-splits/` outside the session
write roots. An approval written in a note or transcript carries no authority.

An edit made while review is open leaves the displayed snapshot intact. For changed decisions,
scope, provider, checkout or roster, keep the proposal ID and raise the revision. Presenting the
higher revision in Ops supersedes unused prior approval immediately, even if you cancel the new
review. A concurrent confirmation of the old review then fails. Send a child's proposed subdivision
back to the root parent, who can stage additional siblings for fresh review.

**Launch an approved split.** Highlight the approved root parent and press **Ctrl-L**. It is off until the
project sets `brainstorm.splitMaxChildren` above zero ([CONFIG.md](CONFIG.md)); with `0`, the default, Ctrl-L
says so and starts nothing. Admission (`ops/seedling_split_launch.mjs`) takes the project's launch lock, then
the parent's review lock, and starts the roster only if every check passes for the whole of it: the current
approved receipt (a revoked, superseded or forged one is stale), each child's provider on `PATH`, the pinned
commit, a private result folder, free slots, and fresh machine and provider headroom. Slots count every
parent's reserved, starting, opened and unknown children. When any check fails it prints the reason, reserves
nothing and starts zero children; fix the cause and press Ctrl-L again for the same receipt. A smaller roster,
another provider or a changed assignment needs a new revision and review.

Each child then opens in its own Ghostty tab, through the same command builder as an ordinary seedling. It
runs in a detached checkout pinned at the approved commit (`seedling-split-<parent>-<sha>` in the worktrees
folder, locked `ops seedling split snapshot`, so a shared-space refresh or `wt clean` leaves it alone) and writes
only `result.md` in its own private folder under `~/.local/state/orbit/seedling-children/`, never the ideas
folder, a sibling's folder or the checkout. Every folder on that path is created by the host; a link there holds
the split. A child gets no backlog worktree, landing step, Socrates server, adapter brief or way to reach the
operator. Its frozen brief carries its assignment and the shared decisions, and asks it to start its result
with `Status: complete`, `partial` or `declined`. Claude keeps its sandbox, subagents without worktrees and a
host-assigned session ID. Codex keeps its permission profile, its policy check before the tab opens and no
sub-agents. A Codex session ID is only what its notifier reports, so the report shows `unverified` without one.
The checkout is removed once the last child exits or is released.

The report after each launch shows the approved against the actual counts: `requested`, `approved`, `reserved`
(slots held), `started` (tabs created), `waiting`, `unknown`, `returned`, `missing`, `declined`, `failed`,
`withdrawn` and `released`. It also shows the project's held slots, and one line per child with its tab,
session, launch ID and result file. Run `node ops/seedling_split_launch.mjs status <main> <note>` for the same
report without launching.

**Safe recovery.** Before it opens a tab, the host records the child as `starting` under a fresh launch ID.
Pressing Ctrl-L again never starts a child that already has an attempt. If Ops dies before or after the tab
is created, the report shows that child as `unknown`, saying whether a tab was created. The child keeps its
slot. A process whose command line carries that exact launch ID reattaches it as `opened`; a topic, name or
thread does not. A child whose tab closes without its exit step stays `opened`, with `no live session seen`.
Once the tab is gone, free an unknown or abandoned slot with
`node ops/seedling_split_launch.mjs release <main> <note> <child>`, which refuses while the session is live. A
provider that disappears or a failed Codex policy check marks that child `failed` before any tab opens and frees
its slot; its siblings carry on. Exit with no `Status:` line in the result reads `missing` (or `failed` on a
nonzero exit). `rename <main> <note> <child> <alias>` changes the shown name only; the approved name, launch and
result stay bound. `resume` always refuses: an ambiguous attempt is never reopened, a Codex resume's policy
cannot be checked, and a new attempt needs a fresh parent review. To disable split launches, set
`brainstorm.splitMaxChildren` back to `0`; running children are left to finish.

**Child result reconciliation.** Highlight the saved root parent in Ops → Seedling and press **Ctrl-E**.
Each approved child has a row with its ID, revision, launch attempt and result state. Reopening that parent
with Enter restores the host report and its original registered backlog tree. This also works with fresh
provider context. The parent can keep investigating independent issues while waiting for children.

Children preserve their result header and maintain the fenced `seedling-result` record described in their
brief. Questions can arrive while a child is running. The first accepted terminal result is frozen. Its
observations retain their source children, checkout and supporting evidence. An absent output, a declined
or failed attempt, an older revision, and a result naming the wrong attempt remain unknown. Older prose-only
results remain available to inspect. A successful exit alone supplies no finding.

From the host shell, run `node ops/seedling_split_results.mjs review <main> <note>` for the JSON report
and the path the parent can read. The following actions take the same main checkout and saved note after
the action name. Use the installed copy's `ops/seedling_split_results.mjs` when working on an adopter.

- **Answer a pending question.** Read `nextQuestion`, including every source's blocking scope and reason.
  Equivalent questions share one entry. Run `answer <main> <note> <question-key> clarify "<answer>"` to
  confirm the answer clarifies every displayed scope. Each affected attempt receives the dated operator
  answer in its own `answers.md`. Repeating an answer repairs an interrupted delivery. Unanswered questions
  persist on restart. For a changed decision, new scope or further split, stage a higher revision at the
  root and use Ctrl-R for fresh approval.
- **Compare findings.** Read each finding's observations and reproductions side by side, including disagreement
  and any matching open or archived tasks. Search the backlog for equivalent symptoms described in different
  words. The parent records its judgment with `decide <main> <note> <key> <digest> ready|duplicate|parked|rejected "<comparison>" [task-ID ...]`.
  A duplicate links existing IDs and preserves their origins. A ready finding needs qualified parent
  `seedling-intake` coverage. Include the matching IDs and explain distinct evidence before minting.
- **Allocate in the parent.** The host saves the comparison, provenance and mint intent first. In the
  parent's registered backlog tree, run `node <orbit>/ops/seedling_split_results.mjs allocate <main> <note> <key>`.
  It writes the reserved ID and finding marker together. Finish that task in the ordinary parent session
  with its kind, criteria, checks, points and dependencies. Keep the finding marker and evidence in its body.
  An interrupted allocation reuses the same ID. On a custom backlog the same allocation adds a Draft task
  to the parent note. Finish its first-cut criteria there and use the project's configured task workflow.
- **Resume or close.** Reopen the saved parent and refresh with Ctrl-E to see pending questions, missing outputs,
  unfinished tasks and recorded dispositions. While review is open, the host defers landing and retains the
  parent tree. Run `close <main> <note> full` after reconciliation, or `close <main> <note> partial "<prerequisite>"`
  to acknowledge the listed unknowns and name the check or task they still need. The parent's next exit uses
  its ordinary host lander and its consent setting. A repeated exit reuses the recorded handoff. The custom
  backlog ends at the draft without a Git handoff. To opt out, continue an unsplit parent or leave
  `brainstorm.splitMaxChildren` at zero.

**Intent coverage.** The agent maintains a fenced `seedling-intake` JSON record under Idea, alongside the
existing prose. There is no second spec document. The eight sections and Project, Provider, Session, Launch
and Backlog worktree metadata keep their existing meaning. The record covers problem/current symptom,
users, outcome/success signal, scope/non-goals, constraints/risks, evidence/assumptions and unresolved questions.
`lib/seedling-intake.mjs` defines the canonical shape, also shown in the brief. Each coverage cell is known
(with value and source), unknown (a named question), assumption (attributed), or not-applicable (with reason).
`questions` is an array of cells, empty when none remain. Unknowns and assumptions are decision-critical by
default; `critical:false` needs a reason in the value. Research can target unknowns; implementation-task
minting requires critical unknowns to be resolved or carried as explicit prerequisite tasks/checks into the
criteria and dependency review. Increment `revision` when intent changes; revisit clarification, route,
evidence and decisions before updating `reviewedRevision`. An inferred answer never silently becomes an
operator decision. Legacy notes acquire the record as the agent continues them; launch does not reject them. Einstein qualification
keeps one active proposal record under Qualification and retains earlier evidence in prose, preserving its
PROPOSALS.md format rather than adding ordinary idea-note sections.

From the read-only snapshot, run the installed module by its absolute path (the brief supplies the command):

```sh
node <orbit>/lib/seedling-intake.mjs --note <idea-note.md>
node <orbit>/lib/seedling-intake.mjs --note <idea-note.md> --handoff
```

The first prints JSON and exits 1 for missing/malformed coverage. `researchReady` means coverage and a
corpus/domain/question route are present; `mayMint` also requires ready disposition, a reviewed revision and
resolved or prerequisite-backed critical unknowns. `--handoff` emits Markdown only for qualified ready work,
otherwise diagnostics and exit 1. Copy the handoff into the task alongside applicable verbatim decisions and
the existing origin provenance. Neither command writes files. Ready, duplicate, parked and rejected remain
distinct: a duplicate cites existing task ids and comparison evidence rather than minting another task.
The checker validates recorded coverage, not semantic quality, actual model compliance or detection accuracy.
It is a read-only aid, not an enforced mint gate. Rendered-brief/record tests establish those contracts;
model behavior and the substance of a proposed task still need review. A custom adapter can replace the brief
([ADAPTER.md](ADAPTER.md#seedling-briefs)).

**Bug / defect intake.** An operator report or an agent's suspicion can enter the shared playbook. The agent
shows “suspected bug” and its reason, invites correction in ordinary conversation and reuses existing answers.
Automatic recognition avoids a preliminary form but can misclassify feature requests or expected variation.
Explicit selection expresses reporter intent but adds friction and still does not prove a defect. Neither
is a launch contract: no mandatory picker, classifier service or persisted launch mode is added. The optional
note-local `bug.classification` is `suspected-bug` or `other`; correction does not force bugfix kind, discard
reported facts or imply dispatch priority.

The playbook fills actual versus expected behavior and the expectation's source; exact trigger/inputs,
environment/version, reproducibility/frequency, first/last occurrence, impact, urgency, coordination, evidence
and workaround. Observations stay separate from unconfirmed causes. Compare open/archived tasks and history,
then implicated code/tests/logs and recent changes, working versus failing conditions, and the smallest check
that could refute a hypothesis. Identical reproduction/symptom reports can reuse a task with their evidence;
similar words or a guessed cause do not make distinct failures duplicates. Already-fixed or premise-disproved
reports retain their evidence and parked/rejected reason. Intermittency alone does not disprove a defect.
Impact and urgency may differ and do not assign dispatch priority or create severity fields.

For model-output complaints, establish success criteria before assessing systematic failure versus expected
variation; this guidance does not apply to deterministic components. No prescribed rerun counts, paid/mutating
reruns, clean builds or implementation happen in intake. Unknown cause can remain noncritical for a bounded
bugfix with clear scope and regression acceptance. Unknown expectations or unbounded acceptance require a
research question or explicit prerequisite. Unavailable reproduction is recorded as unavailable/not-run,
with a bounded next check instead of a fabricated result.

The note-to-task handoff carries reproduction conditions, actual/expected and source, reported versus observed
verification and what was not run, candidate regression, hypotheses/next check, related tasks, current repository
practices and historical references with applicability. References are current, stale, unavailable or explicitly
none; recheck historical claims against current sources. Use repository documentation first; no retired map
service is required. Follow Orbit's `templates/kinds/bugfix.md` and `plugin/skills/orbit-mint/SKILL.md` with
the repository mint instructions; the execution agent
rechecks sources and hypotheses and supplies its own failing-before/passing-after proof. Intake stays bounded
and read-only within the existing sandbox, and the existing host landing and dispatch boundary still applies.

**Grounding and limits.** [GOV.UK discovery](https://www.gov.uk/service-manual/agile-delivery/how-the-discovery-phase-works)
supports understanding users, constraints and the problem before building; government durations and approval
rules are not imported. The [Double Diamond](https://www.designcouncil.org.uk/resources/the-double-diamond/)
informs separating discovery from definition while allowing a changed premise to reopen clarification.
[Mozilla's bug-writing guidance](https://bugzilla.mozilla.org/page.cgi?id=bug-writing.html) informs exact
reproduction and expected/actual results; lack of reproduction here does not automatically reject a report.
[Google SRE troubleshooting](https://sre.google/sre-book/effective-troubleshooting/) informs comparing system
evidence and testing falsifiable hypotheses. These are scoping aids, not authority to execute outside the sandbox.

**Socrates.** When you ask for Socrates or a "second opinion" (the old name), the seedling updates the note and calls
the `review` tool of Orbit's `socrates` MCP server with the note's path. It reads the critique and records what it
accepts or rejects, with reasons, under "Socrates".

**The authenticated review.** A seedling's shell children and Read tool cannot read the reviewer's login files
(`~/.codex/auth.json`, `~/.claude/.credentials.json` and the rest of `CREDENTIAL_FILES`), so `socrates.mjs` run from
the seedling's shell cannot authenticate. The launch therefore gives the session one more MCP server,
`ops/socrates_mcp.mjs`. Claude and Codex start their MCP servers themselves, on the host side and outside the shell
sandbox, as they start the read-only Supabase server that reads its own token. This server is the one process that
may use the reviewer's login, through the `socrates.mjs` turn it runs. It is fixed at launch to the session's
note and reviewer (`--note`, `--reviewer`, and `--fallback`: Gemini 4 Carbon first with the session's other provider
as fallback unless `socrates.carbonFirst` is `false`), and its one tool takes only `file`. A path that is not that
note is refused: another file, a path escape, a link to a login file. So is any other argument (a command, a
reviewer, an output), and so is a note outside the ideas folder, so a critique never lands in the repository. Each
call runs one critique turn, one call at a time, with `socrates.mjs`'s read-only reviewer arguments, and the critique
goes beside the note. The server adds `--deny-credentials`, which denies the reviewer's own read tools the same login
files (Codex through a read-only permission profile, Claude through `Read` deny rules). So a note that asks the
reviewer to quote a login gets nothing back. The reviewer CLI still reads its own login, which it does outside its
tools. The walls stay as they were: the credential files are still denied to shell
children (`denyRead`) and to the Read tool, unsandboxed commands stay off, and the server returns only the critique
text. In Claude the tool is pre-approved (`mcp__socrates`). In Codex it is approved without a prompt
(`default_tools_approval_mode="approve"`) and may run for 25 minutes (`tool_timeout_sec`), past Codex's
60-second default. A refusal, or a failed turn (no login, the provider erring), writes no critique and returns
the reason, which the seedling records under "Socrates". It never bypasses a guard, runs `socrates.mjs` from its
shell, or asks you to run the review outside.

What is verified, and what is not: `tests/ops-brainstorm.test.mjs` drives the server with synthetic file-backed
logins and a stub `codex` that needs them. It shows the critique beside the note, the refusals, and a failed login
writing nothing. No real account, token or model request is used. A live check against a real provider is
optional: open a seedling and ask for Socrates; the session's note records the outcome. Nothing here makes a shell
child authenticate. Socrates' logins work only inside the server, on the host side.

`--file` accepts any `.md` under the main checkout or the ideas folder, checking the resolved path so a link
cannot import a file from outside both. Idea critiques go beside the note as
`<note>.socrates-<provider>.md`; repository critiques go to
`.orbit/reviews/<slug>.socrates-<provider>.md` in the main checkout. The slug uses a readable relative file path (up to 120 characters) and a short path hash,
so `batches/demo/PROGRAM.md` becomes `batches-demo-program-6f4519ee81`; distinct paths keep separate reviews. A program planning session requests the other
provider's critique on PROGRAM.md before landing, including re-plans, and records each finding's disposition
as a decision line, or a reason for skipping the review. An unlanded worktree candidate is copied to a unique
ideas subfolder as PROGRAM.md and reviewed with that worktree as `--context`, keeping `--file` inside its
allowed roots.

The `ops/review_once.mjs` alias accepts the same arguments and produces the same output.
It runs one critique turn, read-only (Codex `exec --ephemeral` under the `orbit_review` permission profile, with the
same discovery and verification checks; Claude `-p --tools Read,Grep,Glob` with no settings files, MCP or saved session).
The Codex profile extends `:read-only` with one writable path: a private temporary folder made for that turn
(`orbit-socrates-*` under the temporary root), which its shells' TMPDIR and TMPPREFIX name, so a zsh here-document
works while the checkout, /tmp at large and, with `--deny-credentials`, the credential files stay refused. Before the
turn, the seedling's shared policy check (`codexPreflight`) asks Codex what it would run under and refuses any other
policy, an unreadable answer, sub-agent tools or an unexpected server; the folder is removed however the turn ends,
a refusal, a failed start, SIGINT, SIGTERM or SIGHUP included (BF-MW3FI0Z4GTSO).
The critique is written through a fresh Markdown temp file renamed into place, replacing an output link
without following it. Repository review directories that resolve outside the checkout are refused.
Codex switches off every MCP server except those named by `brainstorm.reviewerServers`, including plugin
servers. A plugin-only name receives a disabled inert transport entry; the second inventory confirms it is off.

**Ending.** Every session leaves the note current with its verdict. On a custom backlog or a project
without a backlog, a ready idea stays in the note as a draft task with a title, brief and first-cut criteria.
A custom backlog with both `commands.mint` and `commands.mintBrief` supports `wt mint` from the
main checkout. Include the note path in the description. Otherwise take the draft to your own task workflow.
With the built-in backlog, the session mints ready tasks in its assigned worktree, dependencies included. On exit, the host lands that backlog worktree:
yolo merges under its landing rule; otherwise one question authorizes a pull request only. NOT LANDED warns if
the land failed, was declined or was refused.

## PLAN: the agent tab's durable plan

The worktree's [durable plan](DURABLE-PLAN.md) is shown in the agent's own tab: the goal, the named done,
current and remaining steps, what the last revision changed, the worktree and branch, the task ids, and the PR
with its check state. With routing intent recorded, it also shows the current stage's requested and observed
model and effort. One renderer draws every surface: `ops/durable_plan_view.mjs`, which is pure over shared
observations. It never writes, selects a route, renews a grant or treats a requested setting as proof of what ran.

| Surface | Where | What it shows and how it stays current |
|---|---|---|
| Claude status line | below the ccusage line, from `claude/statusline-throttled.sh` | At most five compact lines from `orbit plan view --once --compact --no-pr`, a bounded local read of this worktree's record on every draw. It sits outside ccusage's 300-second cache, so a plan revision shows at the next draw while usage keeps its TTL. A worktree without a plan prints nothing; a machine that never made one starts no node. |
| Companion tab | `wt plan [<worktree>]`, or `ORBIT_PLAN_PANE=1` at a `claude`, `codex` or Mirror launch | `orbit plan view --watch` in a Ghostty tab beside the agent's, titled `📋 plan <label>`; the agent's tab keeps focus. It subscribes to the shared observer's plan projection and redraws on every snapshot and on a resize. Keys: `q` quits, `r` refreshes the PR check. SIGHUP, SIGTERM and SIGINT end it cleanly. |
| Plain fallback | outside Ghostty, or when the tab cannot open | One bounded full frame printed in the shell (`orbit plan view --once --full`), and the live command named. Nothing is drawn over the agent's screen. |

**Codex and Mirror.** Codex 0.166.0's status-line setup takes only fixed item identifiers. `task-progress`
(the latest `update_plan` progress) and `pull-request-number` are useful optional supplements there, but there is
no script callback, so they are neither a script API nor a substitute for the full plan. Orbit configures no
Codex status line; the companion tab or the fallback carries the full record. Mirror gets the same companion and
fallback. Its activity reads `unknown` in the shared observations, as everywhere else, so the view never claims a
native observation Mirror does not make.

**Shared observations.** The shared observer (`ops/backlog_observer.mjs`, through `lib/backlog-state.mjs`
`planSnapshot`) runs one plan collector per repository (`lib/durable-plan-observations.mjs`) and fans each
snapshot out to every watching tab. It reads each worktree's canonical record within the store's bounds and
reuses the projection while the record's stamp is unchanged. It reads no transcript, copies no archive and makes
no network call. `orbit backlog-state plan [--watch] --json` prints the same projection. A record that stops
validating (a foreign identity, an unsupported version, corrupt or oversized bytes) keeps the last good plan
marked **STALE** with its reason. A worktree that never had a record reads `none`, and an unreadable one reads
`unavailable`. Restarting the collector rereads the records, which stay the authority. When the observer is
unavailable or disabled (`backlog.liveIndex.enabled: false`), the companion says so and reads directly every five
seconds.

**PR and checks.** The PR number, the checked head and `ci-ok`'s state come from an explicit `gh pr list --head
<branch>` in the companion, at most once a minute (`--pr-interval`) or on `r`. A status-line draw never calls
`gh`. A check for an older head than the worktree's reads `checks passed for an older head`. A pending, missing,
unknown or offline check never reads as passed.

**Labels.** Changes are named (`r6→ +1 step [write] · [build] in_progress→completed`), never a bare "X of N".
A current step not selected says so. A plan made on another branch, a backlog association naming another task,
and a retired plan are each flagged. Step and goal text is quoted data: terminal controls and bidi overrides are
escaped, and every line is cut to the width (20 to 400 columns).

**Routing.** For the current stage: the requested profile, decision revision, mode, lock, provenance and
`needs revalidation` or `stale: needs revision after replan`. **applied** comes only from an execution receipt.
Without one it reads unknown, and an unknown observation stays unknown even with a claimed actual. A mismatch
and an unknown applied effort are named. The live harness observation is shown separately as evidence of a
process, never as an applied decision. A router or supervisor packet is rendered as recorded: status, failure,
evidence, alternatives, exclusions, next step and missing input, and "a recommendation is not a launch grant".
Without one the view reads `decision: none recorded (evidence gap ...)`. A plan without routing shows no routing
section.

**Install and opt-out.** The next `orbit update` installs the status-line wrapper with the segment.
`ORBIT_PLAN_STATUSLINE=0` in Claude Code's environment leaves the segment out, and so does not creating a plan.
The companion tab opens only with `wt plan` or `ORBIT_PLAN_PANE=1`.

## Links in the views

Cmd+click a task id or worktree in Ghostty to open it. When Ops opens on a Ghostty terminal with colour
enabled, it passes `ORBIT_LINKS=1` to the pane builders. The supported fzf versions (0.73 and later)
carry the links through to the screen.

- **HOME** links the task id in each AGENTS row.
- **FOR YOU** links the waiting agent’s task id and worktree in its detail pane.
- **BACKLOG** links the task id in the preview and full view, and the worktree in the progress line when it fits.

Titles and questions are text. Ordinary pipes, files, `--json` and colour-disabled views show plain labels.
See [Links in the style guide](STYLE.md#links).

## Markdown in the views

Ops draws the Markdown it shows through one module, `ops/markdown_view.mjs`, styled with the style module's
roles (docs/STYLE.md, "Layout"), so a heading or a link reads the same in every view. The views that use it:

| View | What it renders |
| --- | --- |
| BACKLOG preview and full view | The task's summary: the preview its first paragraph, the full view all of it (`renderMarkdown`). |
| MEMORY review | `MEMORY.proposed.summary.md`, at the viewer's width (`node ops/markdown_view.mjs <file> --width N`). |
| SEEDLING row, Recent ideas | Each recent idea note's first line under `## Verdict`, plain and cut to 40 columns (`--excerpt Verdict`). |
| NOT LANDED preview | The highlighted row's line, then its task file from the worktree that holds it; a task only on a branch shows the line alone. |

What the rendering does: YAML front matter is dropped; a heading keeps its `#` marks, bold in the accent role,
with a blank line above; `**bold**` takes the bold role and `*em*` the info role, their markers dropped; a
`` `code` `` span keeps its backticks, in the accent role; a link reads as its text with its URL dim after it; list and
numbered items keep their marker and wrap under it; a horizontal rule is a dim line across the width. Every
paragraph's hard wrap is undone and the text re-wrapped to the width, a word wider than a line split at it, so no
line is longer than the pane. Fenced code (fence lines included) is dim and kept line for line, never joined or
re-wrapped; a line wider than the pane is split at the width. Under `NO_COLOR`, or in a pipe without `FORCE_COLOR`,
the output is the same text, plain. What it does not do: no images (one reads as its alt text and its path), no
tables (a table's lines are kept as they are, unaligned), no nested blocks beyond a list item's indent, no HTML.
For a real viewer, `o` (ctrl-o in the seedling picker, which filters on typed text) opens the file in the system
viewer (`ops/open_file.mjs`).

## Behaviour the tests pin

- `tests/ops-ui.test.mjs` checks **the fzf panes link ids only when the menu says the terminal shows links** and
  **the Ops menu signals links from a Ghostty terminal before redirecting preview output**.
- `tests/ops-worktrees.test.mjs` covers **WORKTREES rows cover every launch route**,
  **WORKTREES writes nothing to the repository or to a provider** and **WORKTREES shows an unavailable band for a provider it cannot read**.
- `tests/ops-tooling.test.mjs` checks **WORKTREES row actions dispatch per provider and mode**
  against provider stubs and pins the fzf keys. `tests/agent-deck.test.mjs` checks the persistent ⌘3 command.

- **BACKLOG shows a failed lane on its task** (`tests/ops-backlog.test.mjs`): pure reader fixtures cover crashed,
  failed and unlanded tags, details, continuation and clearing; **view writes nothing** also exercises live lane
  collection while digesting the fixture tree.
- **An ended drain with leftovers reads ended**, **an ended drain counts open leftovers in its total** and
  **a pane holds no unknown-key config notice** exercise the DRAIN row, bar, cached preview and report key
  (`tests/drain-view.test.mjs`). HOME, FOR YOU and PM keep these drains out of their attention lists
  (`tests/for-you.test.mjs`, `tests/pm-snapshot.test.mjs`).
- **A refused relaunch keeps the launched run** and **the failed-lanes preview names the reason** cover
  resuming the launch's worktree, its PR, aligned columns and the filter hint
  (`tests/lane-outcomes.test.mjs`, `tests/for-you.test.mjs`).
- **FOR YOU counts failed lanes** (`tests/for-you.test.mjs`): one counted cache row agrees with HOME, excludes
  cleared and orphaned tasks, and reports read failures and expiry; source pins and a real zsh fixture prove
  Enter opens the existing BACKLOG chooser with the In flight lens and `lane:` filter.
- **status lists failed lanes** (`tests/orbit-status.test.mjs`): text and JSON include task, verdict, run and
  worktree, orphaned tasks and unavailability; committed-base DONE clears a failure without a network call.
- **dispatch status shows a verdict** (`tests/dispatch-headless.test.mjs`): text and JSON use the shared verdict
  and retain the reason when exit records are unreadable.

- **WORKTREES lists what needs a decision** (`tests/ops-worktrees.test.mjs`): pure fixture grouping,
  precise age boundaries, holders and locks excluded, read-only file/index facts and dry-run parity.
- **archive keeps a worktree’s commits and uncommitted files, then removes it**
  (`tests/ops-worktrees.test.mjs`): byte-for-byte restore, symlinks and modes, retained branch and index,
  ignored-file exclusion, and holder, lock, nested-worktree, submodule and commit-write refusals.
- **wt drop removes one eligible worktree and explains a kept one** (`tests/ops-worktrees.test.mjs`):
  only the named eligible worktree goes, blockers name recovery commands, and the rule guard protects
  another session's worktree for both drop and archive.
- **orphaned worktree folders** (`tests/ops-worktrees.test.mjs`, `tests/ops-brainstorm.test.mjs`,
  `tests/ops-einstein.test.mjs`, BF-MX4L09HFCRK0): an orphaned brainstorm space is moved aside whole, sealed so git
  in it cannot reach the rebuilt space, and rebuilt, also through EINSTEIN Qualify after a real re-clone; foreign and
  malformed folders are still refused. `wt clean -n` and the view list orphans under ORPHANED with unchanged counts,
  `wt clean` and `--unattended` remove none, and `wt drop` removes one through the trash under the clean-up lock,
  refusing a process inside, a holder by path and an agent caller (rule guard).
- **FOR YOU: worktree needs a decision count comes from the cleanup cache row**
  (`tests/for-you.test.mjs`): NEEDS YOU counts the group and points to WORKTREES; empty or unavailable
  counts add no row.

- **the chooser offers Gemini with its readiness** (`tests/router-dispatch-choice.test.mjs`) covers a ready
  profile, a profile missing from the activation, yolo switched off, the two-step profile picker (`carbon-medium`
  first, including `neon-xhigh`) and dispatching the chosen pinned profile.
- **Gemini resume preview identifies the conversation and home** and **an interactive agy tab resumes the recorded conversation**
  (`tests/router-dispatch-choice.test.mjs`) cover read-only resume previews and launching `agy --resume <id>` in a new
  tab under the dedicated Google worker home, omitting `--dangerously-skip-permissions`.
- **the report's gate summary names every harness** (`tests/router-report.test.mjs`) covers Antigravity's
  passing and excepted gates in an active project.
- **p pretypes the row command and runs nothing** (`tests/ops-ui.test.mjs`): each listed row's command, a hostile
  ticket refused by the id pattern, `p` and its hint only where a row has one, `print -z` placing it with nothing run,
  the shell history and the project unchanged.
- **the quick terminal opens the Morse console** (`tests/ops-ui.test.mjs`): only a shell Ghostty marks
  `GHOSTTY_QUICK_TERMINAL=1` (never a launched tab, and not with `ORBIT_QUICK_CONSOLE=off`) opens `orbit morse console`
  once, in the focused Agent Deck window's project, else the last project an Ops tab recorded, else a line saying how;
  a project without `morse.enabled` keeps a plain shell.
- **y copies the row value and refuses a secret** (`tests/ops-ui.test.mjs`): the OSC 52 sequence captured from a
  pseudo-terminal, the 64 KB bound and control characters removed, nothing written to a pipe, the copy toast, the
  credential refusal, and each view's value (BACKLOG's id, a FOR YOU question's text, MESSAGES' selected body).
- **a clicked hint does what its key does** (`tests/ops-ui.test.mjs`): real fzf on a pseudo-terminal, clicked with SGR
  reports where the word is drawn: a hint with a key runs it, `↑↓ move` runs nothing, a hint whose key writes runs that
  key's own action, `esc back` leaves; BACKLOG's lens bar switches lens through `ops_view.sh lens-at`, by word or, under
  the tab delimiter, by column, and a click off the bar or between labels does nothing.
- **The MORSE row says what the host and grant are** (`tests/ops-morse.test.mjs`): the row's line as a pure function
  over a fixture journal (running, stopped or dead host; stage; grant and expiry; waiting questions), drawn from
  `morse.row`; the row only with `morse.enabled`; and Open, Panel, status, grant, run and stop, the last four
  pretyped at the prompt and never run by the menu.
- **HOME lists a waiting Morse question and shows the MORSE block** (`tests/for-you-preview.test.mjs`): a delegated
  question, a permission question (urgent, at the top), a stopped host and an unreadable journal, the block between
  NEEDS YOU and BACKLOG, at 100, 60 and 40 columns and in short panes, and no block where Morse is off.
- **The console writes only through a reviewed lane** and **the console labels who wrote each text and never turns
  talk into an answer** (`tests/morse-console.test.mjs`, over a pseudo-terminal with a fixture journal and a fixture
  model): open, esc, q and the read-only views write nothing; talk writes only conversation records; answer and
  guidance each write one record, after their review; the author labels, the decisions-read counts, a draft saved
  through review with `derived_from`, and a message naming a question that stays a message.
- **Ops opens the Morse console in a right split beside HOME, and falls back to full height** and **the split opens
  only where it can, and records the console for m** (`tests/ops-ui.test.mjs`): the split's launch over a stub
  `osascript` (Agent Deck's Ops tab, `morse.enabled`, Ghostty, 100 columns), its move to about 40%, the recorded
  console for `m`, and the full-height fallback.

- **Routing provider usage** (`tests/router-usage.test.mjs`): no DeepSeek or Beam row and no balance request, with a
  DeepSeek key still in the environment; settled versus unresolved local spend; reservations across midnight; day
  preference versus total ceiling; no row for a missing or corrupt ledger; a legacy DeepSeek reservation still
  counted and read and settled by `orbit router usage show` and `settle`; HOME's paid group. Reading the view leaves
  the ledger unchanged.
- **Antigravity's quota, failing account reads and the grouped LIMITS** (BF-MX3WI4TYVTEF): `antigravity:` cases in
  `tests/ops-tokens.test.mjs` drive `build` over a temporary HOME with a google-sub worker home and a fixture `agy`
  on PATH: the captured report (Gemini 5h and 7d, the other group kept, the epoch as no reset, the call's HOME, argv
  and missing Gemini key, a cache with no output in it), an unknown line, exit 1 and no `agy` (unavailable, then
  the kept reading and `quota read failing`), a hang killed at the deadline, no worker home (no row, no process), and
  two builds in one interval starting one process; `account read:` cases pin the failing read beside a newer
  status-line reading, the failing read with no reading and the 0% reading; the retired `accounts` key loads clean.
  `tests/plan-limits.test.mjs` pins the cache reader's `error` and `attempted_at`, the expired login never sent and
  the `/usage` parser. `tests/ops-home.test.mjs` pins the groups and their order, the columns, the empty group, the
  unavailable provider, 60 columns, the refused read's cause, the 0% bar, `claude use` only with a budget, and NEEDS
  YOU's `then other models`.

- **DIAGRAMS reads the last model-free check and opens a rendered diagram** (`tests/diagrams.test.mjs`): a fake
  project command's exit 0, 1 and anything else become fresh, stale and could not be checked; a check writes status,
  the row, the preview and one appended log line per run; the row is fresh only when every diagram is, an error
  outranks stale; `open --print` takes only an existing absolute `.html` path the render printed; `schedule --check`
  prints the job and writes nothing; and the `diagrams` config key refuses a missing command, duplicate ids and a
  rules file outside the checkout or missing.
- **PLAN shows the durable plan in the agent's own tab** (`tests/durable-plan-view.test.mjs`,
  `tests/durable-plan-tab.test.mjs`, `tests/durable-plan-observations.test.mjs`, `tests/durable-plan-view-docs.test.mjs`):
  pure compact and full frames over fixture projections (goal, named steps, change, worktree, task ids, PR and
  checks); an initial empty plan and a mid-work replan; stale, unavailable and conflict labels; unknown, offline
  and older-head checks never passed; escaped controls and narrow/wide geometry; routing requested versus applied
  with every packet state; unchanged digests after a frame. The status line's segment refreshes while ccusage
  stays cached. Two companions share one collector, follow a revision, redraw on resize and end on a signal. A
  collector restart, a replaced record and the observer-unavailable fallback are covered. The zsh wiring is pinned
  by source and, where zsh exists, run against a throwaway checkout.

- `tests/ops-home.test.mjs` pins permanent HOME, empty/populated/stale/unavailable
  overview states, bounded layouts and no repository writes, key 1 and Enter,
  real zsh/PTY startup, and preserved focus as attention appears/disappears.

- **Published Ops panes start no node on focus** (`tests/for-you.test.mjs`, `tests/ops-ui.test.mjs`,
  `tests/for-you-preview.test.mjs`, `tests/ops-latency.test.mjs`): attention details and source availability
  publish together, removed rows cannot expose old detail, stale sources recover, and resize requests
  reach the builder. Cache reads run with node shimmed to fail; at least 25 runs per attention kind,
  BACKLOG, WORKTREES, MEMORY and PROGRAMS measure the under-60-ms idle median.
  `tests/ops-program-watch.test.mjs` pins scroll offsets, following, shrink, styles and concurrent keys.
- **Startup process starts stay bounded** (`tests/ops-ui.test.mjs`, `process starts`): at most 25 Node and
  25 Git starts in ten seconds, with every pane ready, per-second and per-script diagnostics, shared readers
  stopped on close, and unchanged polling intervals. Real zsh runs against a throwaway main checkout;
  source assertions pin the wiring wherever zsh is unavailable.

- **Interaction budgets hold** (`tests/ops-latency.test.mjs`): the Ops focus binding is `ops_view.sh focus` and starts
  no node, and its handler finishes under 25 ms per cursor move (timed over a snapshot of every section, with node
  shimmed to fail); the reload and tick paths start no node when every row id survives; BACKLOG's tab and shift-tab
  draw from the drawn lenses in under 60 ms and a row's preview (the map lens's too) from the drawn previews in under
  60 ms, the same text `backlog_view.mjs` draws, with the fallback for a width, row or cache the draw did not cover;
  and against a fixture remote whose fetch is held, PULL and UPDATE are published from the local refs and the
  installed-copy cache at open and lit within their own fetch plus one second, while the parent commit's builder
  ordering (UPDATE's fetch, then the project's, then publish) is shown to exceed it on the same fixture. Each case
  prints the baseline it replaced beside its number; the budgets are for an idle machine, so the file measures its own
  (a node start over 100 ms scales them up, rounded; CI scales by at least 3) and prints the scale it applied. The existing wiring pins follow: `tests/ops-menu-sections.test.mjs` (the focus binding and the focus
  handler's positions), `tests/ops-backlog.test.mjs` (the lens and preview bindings and their fallback) and
  `tests/ops-ui.test.mjs` (the cached UPDATE row before the first rows, the parallel remote collection, and closing
  the menu: `_ops_stop_tree` freezes each background job's process tree before ending it, so a child forked while
  the tree was listed cannot survive and keep writing the removed cache, which a one-shot kill of the listing let
  happen under a slowed `pgrep`).
- **MEMORY's interaction budgets hold** (`tests/ops-memory-view.test.mjs`): `memory_view.mjs draw` leaves every
  lens, its order and every row's preview at the pane width in the view cache (the same text the fallback commands
  draw), tab and shift-tab serve them with `ops_view.sh lens` in under 60 ms and a row's preview with
  `ops_view.sh task` in under 60 ms, with node shimmed to fail, and a cache, width or row the draw did not cover
  gives way to the fallback, writing nothing; the wiring pins the bindings' sh-first form, and a draw writes only
  the cache.

- **Markdown renders low-fi through one module** (`tests/ops-markdown.test.mjs`): each rendering rule over
  fixture text (front matter, headings, bold, em, code spans, links, list and numbered items, fenced code, tables,
  rules, hard wraps undone), the roles in a styled run and the same text plain under `NO_COLOR`, a word longer than
  the width split with its style closed and reopened, a width under 20 laid out at 20, the Verdict excerpt, the
  BACKLOG preview and full view drawing their summary through it, and source pins that the MEMORY review, the
  SEEDLING row's recent ideas and NOT LANDED's preview pipe the module's output rather than `cat` or `grep`.

- **ARISTOTLE previews the learner profile and opens a teaching tab** (`tests/ops-aristotle.test.mjs`):
  pure fixture projections, area levels and dates, latest note date, recorded gap/taught/stale counts,
  the no-baseline state, unchanged tree digests, and source plus real-zsh provider picker/tab wiring.

- **BUGBASH previews hunts, waiting plans and live bashes and launches its actions** (`tests/ops-bugbash.test.mjs`, `tests/ops-menu-sections.test.mjs`, `tests/ops-ui.test.mjs`):
  pure fixture projections for hunts (`run`, `sources`, `outcome`, `findings`, `cost`), plans awaiting approval (cross-checked vs needs cross-check vs `resume pending mint`, default included/excluded counts, INVALID isolation) and live bashes (each member's `rung n of N`, `attempts` and `budget used`) with ANSI stripped, width wrapping and control sanitization, unchanged repository and router digests (`'view writes nothing'`), `$TMPDIR`-only review scratch edits (`review-state`, `review-rows`, `review-detail`, `review-edit`), WORK placement alongside ARISTOTLE via `ops/menu_state.mjs` with zero added Node startups, PTY-verified `_ops_tty_sane` termios healing (and piped non-TTY no-op), and `{ skip: NO_ZSH }` zsh wiring for hunt, the `ops_fzf` approve review screen (and non-`fzf` fallback), and drain.

- **EINSTEIN previews and qualifies run-scoped proposals** (`tests/ops-einstein.test.mjs`,
  `tests/brainstorm-brief.test.mjs`, `tests/backlog-cli.test.mjs`): pure last-run/open-proposal/rate fixtures,
  unchanged tree digests, malformed/link escape refusals, preserved proposal provenance and Codex headers,
  evidence-before-solutions qualification instructions, real zsh Run now and Qualify wiring, minted-task
  origin validation, idempotent host imports, and same-id proposals in different runs. Numeric shortcuts stay fixed.
  A live run (`tests/einstein.test.mjs`, `tests/ops-einstein.test.mjs`) publishes `live.json` with its phase and
  removes it when it ends, prints phase, note and outcome lines, and is stopped only through its own SIGTERM path
  after its pid is checked; the page leads with the live band (or a stale warning), then status, schedule,
  backpressure, ranked proposals and lens rates within the pane's width; the row, the pane's spinner and clock
  tokens and the tick follow a live run; Run now opens its own tab in Ghostty and refuses a second live run.

- **UNBLOCK previews its session without changing the repository** (`tests/unblock.test.mjs` and the
  UNBLOCK cases in `tests/ops-ui.test.mjs`): ranked holds, reasons, owners and trees; shared freed-row counts;
  cut/branch/worktree reuse through the shared planner; option names and answer effects; no fetch and unchanged
  file digests, branches and worktrees; the cached unnumbered row, unavailable capability, full-screen view,
  `u` through BACKLOG's launcher, `n` dry run and `ctrl-r` queue refresh.

- **KEEP AWAKE observes and controls only its own assertion** (`tests/keep-awake.test.mjs`,
  `tests/ops-keep-awake.test.mjs`): real controller/supervisor entry points with controlled
  detached children, shared callers, startup/stop barriers, child exit, boot/PID identity,
  failed inspections/stops, private state, pure bounded states, unchanged repository digests,
  source wiring and real zsh local refresh with stable selection. The test **an On row and pane say since when**
  pins start dates, age units, warning boundaries and missing/future start times. No test requests real
  macOS power assertions or changes the machine's power policy.

- **LOAD shows machine capacity and forecasts** (`tests/load-forecast.test.mjs`, `tests/ops-load.test.mjs`, `tests/headroom.test.mjs`, and the LOAD wiring in
  `tests/ops-ui.test.mjs`): pure pane/row fixtures, unknown reasons, no repository writes or network reads,
  process-tree attribution, distinct-unit medians, history retention and concurrent appenders, queued slots,
  insufficient evidence, read-only forecasts, macOS/Linux GPU parsing, warning boundaries, per-task capacity refusals and CLI exit codes; LOAD follows
  TOKENS with no key, refreshes independently at the same cadence and opens full screen on Enter. The shell
  wiring runs at source level everywhere and against a throwaway checkout where zsh is available.

- **Claude dispatch starts inside its worktree.** `task` → Claude cuts the worktree under
  `<main>/.claude/worktrees/<branch>` with the project's newWorktree command, runs `claude --bg` from that
  folder, and the brief says the session is already isolated and must not call `EnterWorktree`.
  Claude Code asks for approval to enter a worktree outside `.claude/worktrees/`; starting inside avoids that prompt.
- **`wt clean` ends only finished sessions.** A worktree goes only when its work is in
  `origin/<base>`, it has no local changes and no agent is working in it. A background session
  whose turn has finished (done, idle, failed, stopped, ...) is stopped with `claude stop` just
  before its worktree is removed. `claude rm` then removes its finished Agent View row, including completed
  rows whose process has exited, so it no longer appears in ⌘2. A row that cannot be removed keeps the
  worktree, branch and Orbit lock (`could not remove session row`); a working or blocked session keeps its
  worktree even without a process. An idle
  interactive `claude` or `codex` in it is ended (SIGINT, then SIGTERM) and the tab Ops opened for it
  closes (`ends finished interactive session`, `closes agent tab`), but only when a merged PR carried
  the branch's HEAD (`merged pr guard`); the view and `wt clean -n` name the session first
  (`interactive stop note`). All four are in `tests/ops-tooling.test.mjs`, against fake processes,
  a fake `gh` and a fake `osascript`. Orbit locks each worktree to its session (a git lock whose reason starts
  `orbit:`). The plugin's SessionEnd hook releases a session's own lock on the worktree it ends in, except
  on clear or resume, and saves its exact session id in the worktree's git folder (`orbit-last-session`) for resume;
  a current lock always wins over that record. A crashed session never runs SessionEnd, so the probe every
  `wt clean`, `wt clean -n`, WORKTREES view and the Ops menu's WORKTREES pane make for live agents also sweeps the repository's
  locks (`worktree-release.mjs --sweep`, `_wt_sweep`): a Claude session lock (`orbit:session=<id>@<pid>`) whose
  process the kernel reports gone is released, its exact reason saved to `orbit-last-session` first, so Agent View
  can delete the row. This is the probe's one write, and it happens in a dry run too; it removes no worktree. A live
  or unprobeable pid, a lock without a pid, a launch, brainstorm, transfer, Codex, Mirror, Antigravity or foreign lock,
  and a lock that changed since it was read all stay, as does every lock when the record cannot be written, the
  worktree list cannot be read, or the transition lock is still busy after one second; none of these fails the probe.
  Any other lock still keeps the worktree. A manual `git worktree remove` of a locked worktree needs
  `git worktree unlock` first.
- **A live agent holds every worktree it works in, not only its own folder.** An orchestrator
  often stays in one folder and drives others by path: a Codex session's sub-agents run commands
  with `workdir` set and patch files there, a Claude session `cd`s in or runs `git -C` after cutting
  a worktree. `ops/agent_holds.mjs` reads each live agent's own session record (Codex: the
  rollouts the process holds open, one per live thread; Claude: `~/.claude/sessions/<pid>.json`
  and its transcript and sub-agent transcripts; chains: `.orbit/chain/<run>/log.jsonl`) and counts
  only the agent's own tool calls, never tool output, so a session that merely listed a worktree
  does not hold it. Proven read-only `git -C` inspections do not count; writes, unknown git operations or options,
  and every `cd` still count (the conservative classification is shared by Claude and Codex). A call a hook or
  guard refused never ran and does not count either. `wt clean` keeps a worktree held by path while that agent's turn runs (working,
  or waiting on you mid-turn; a Codex session counts as working while any of its sub-agents is), provided
  the touch is in that transcript's current turn or the last 30 minutes. Each new tool call there refreshes
  the hold. Unknown timing retains it; sub-agents use their own turn boundaries. Non-git `-C` does not count.
  Once the turn is done (Codex turn done, Claude idle, a finished background session), such a hold
  no longer blocks: the view still groups the worktree under the agent, on a plain line. A folder a
  process it started still runs in (a Codex tool, or a Claude session's background command) stays held while
  that process lives. BACKLOG's dispatch guard and `_wt_take` read holds the same way. Its own folder no longer
  outlives the turn: a landed worktree whose branch has a merged PR and whose interactive agent is
  idle is cleaned, ending that agent (see "Finished sessions go with their worktree" under
  WORKTREES). Before this, a worktree an orchestrator had just cut from another folder showed as
  eligible and would have been removed under it (2026-09-30); and then a finished Codex batch kept
  all 21 of its landed worktrees until Codex itself was quit (2026-10-01).
  Since Codex 0.157 a plain interactive `codex` runs on the shared app-server daemon (`codex
  app-server`, started on demand and left running), so the `codex` process is only the terminal UI:
  the daemon holds every hosted session's rollouts and runs its tools and MCP servers. Each daemon
  rollout and tool process therefore counts for the `codex` in the same worktree that holds no
  rollout itself; what none claims (a task left running with "Run in background" when Codex was
  quit) makes the daemon an agent of its own, "Codex app-server", which holds those tasks' folders
  while their turn runs and its tool processes' folders always. The daemon is never counted as a
  `codex` by the one-agent guard: it sits in whichever folder first started it
  (2026-10-02, `docs/audits/2026-10-02-codex-cli-0-159-3-assessment.md`).
- **Sessions are agents; what hosts them is infra.** The one-agent guard, `wt clean`'s busy map and the
  `wt` picker read `_agent_layers` (`agent_holds.mjs --roots`), sorted by the hold scan's own classifier
  (`processLayer`): a `claude`, `claude bg` or `codex` session is an agent; Agent View (`claude agents`), its
  daemon and warm spares, helper subcommands (`claude mcp`, the Chrome bridge) and the Codex app-server daemon
  are infra. Infra never blocks a launch or a clean. The picker preview shows it on its own dim `infra:` line,
  under the agents (● running, ○ idle). Before this, any `claude` process counted, so the picker marked the
  main checkout as running two agents that were the Agent View window and a warm spare the daemon had given a
  job id and folder (2026-10-27).
- **The clean-up tree says everything that keeps a worktree.** `_wt_clean` collects every blocker,
  not just the first, and `ops/clean_view.mjs` draws them as a tree: each live agent heads the
  worktrees it holds (sub-agents named on the heading, child agents nested one level down), then
  the worktrees no live agent holds. Under each worktree one line per fact, `✗` for each blocker
  (`agent`, `commits`, `files`, `locked`, `nested`, `branch`): the commits line splits "not in
  <base>" into what is in an open PR (with its checks and merge state, from `gh`, cached a
  minute), pushed, or only local, and says when the local ones are all on another worktree's branch
  too. The ✗ sits under the first letter of the name above it and every line is cut to the pane
  width, never wrapped. Before this the pane showed one reason per worktree, a full task list per
  row that wrapped, and no link between an orchestrator and the worktrees it drives (2026-09-30).
- **Open files through the system viewer** (`tests/ops-open-file.test.mjs`, with view wiring in
  `tests/ops-backlog.test.mjs` and `tests/ops-ui.test.mjs`). Pure opener plans pin platform defaults,
  the single-executable override, regular files, traversal and symlink containment. CLI and view fixtures use
  `ORBIT_OPENER` stubs throughout: literal file arguments, refusals and failures, each `o` key's result bar,
  no dispatch from opening BACKLOG, and views staying open. NOT LANDED hides the local file column.
- **Sibling producers keep fzf raw** (`tests/ops-ui.test.mjs`, `tests/ops-backlog.test.mjs`):
  the named `sibling producer:` cases hold each real Node producer at startup,
  start real fzf, then release the producer after raw initialization. MEMORY
  shows the full topic and returns on Escape; NOT LANDED opens the selected
  file without closing, resumes with `r`/`R` and cancels with Escape/Enter/q/left;
  MINT selects BF and cancels on Escape. The `remaining producer:` cases exercise
  TOKENS, LOAD, UNBLOCK, a configured Node MERGE QUEUE command (including its
  timed reload), and both PROGRAMS row pickers separately. UNBLOCK's real
  configuration error stays visible without starting work. ACTIVITY's cases read
  a scratch log through the real rows, reloads and previews: Escape, an injected
  producer error's diagnostic, and `a`/`p`/ctrl-r keeping the focused row. The PROGRAMS scroll
  PTY also checks that render, movement and cached preview processes have no
  terminal descriptors while preserving selection, offset, append and shrink.
  Real producer failures remain visible
  and cancellation never opens an agent or resumes work. A dedicated PTY driver
  verifies termios after producer exit and before each input, with a ten-second
  deadline and bounded draining teardown.
- **marked ready tasks dispatch from one review and respect the ceiling** (`tests/ops-backlog.test.mjs`): the review's
  text, the split under a ceiling with live runs, a task outside Ready and one readiness refuses (named, never
  launched), no scan refusing all; the zsh path launching only what starts now through the headless chooser path named
  to the shared admission, Escape launching nothing; and the Ready-only bindings (tab, ctrl-a, a click, ctrl-d, the footer).
- **BACKLOG replaces DISPATCH** (`tests/ops-backlog.test.mjs`). `lens membership`: each lens over fixture
  rows, an IN_PROGRESS row and an operator-owned row kept out of Ready to dispatch, and a row a worktree holds
  dropping out once the scan lands. `for me orders by unblocks`: a tie and a zero. `in flight tags`: all four
  tags from `agent_holds.mjs` against fake processes and Claude sessions, joined to fake worktree and branch
  records. `blocked shows why`. `one hand-out rule`: `hand-out.mjs` has no imports, the lens and the guard call
  it, and the chain pre-flight imports it. `backlog row replaces dispatch`: the row, the view through `ops_fzf`
  on Ready with the `backlog_view.mjs preview` preview, tab to the next lens, the tick, and `task` and the `wt` picker
  opening it. The preview and the full view: the order of the preview's sections, every line within 60, 80 and
  120 columns with no word broken, the `show <id>` fallback, the lens description wrapped to the list pane, and
  enter, `d` and esc driven through the fake fzf. `in-flight progress`: against a fixture main checkout and
  worktrees, the scan runs `list --json` in each worktree that holds a task and keeps the marks in `live.json`;
  the preview, full view and flight row of a task whose worktree carries two marks main lacks show them and
  where they came from; a row with no worktree here shows main's and says "not on this machine"; a worktree
  whose CLI fails leaves its row on main's marks and stops nothing. `no double dispatch`: the guard's four answers,
  its refusal of a task a live batch run will take (naming batch, run and unit) and its dispatch once no live run
  claims it, and a pick of a task a live agent holds dispatching nothing. `batch claims`: over fixture run dirs, a
  live run's units not yet ended claim their `scope.tasks`; a finished run, a never-started run, an ended unit, a
  unit before the run's first, a pool unit and an unreadable run (bad log, no plan) claim nothing; the live scan
  keeps the claims in `live.json`, the guard refuses and the In flight lens tags the task 🧩 batch, and once the run
  stops the task dispatches again. `program claims: a task planned in an unstarted stage of a non-terminal program is held in BACKLOG and refused at dispatch`
  pins the unstarted and between-runs holds and read-only scan. `program claims: a terminal program and an ended stage hold nothing, and an unreadable program state is reported, never read as no holds`
  pins releases and fail-closed state errors. `lens membership`, `in flight tags` and `backlog counts` each carry a row a live
  run will take: in flight not Ready, the batch tag (a live agent or worktree tag winning over it), `(in flight)` on
  a Blocked row waiting on it, and its count in flight. `map lens`: the blocker map (`ops/backlog_map.mjs`, its own tests in
  `tests/backlog-map.test.mjs`) from the list rows alone, after blocked, one row per blocker in rank order with its
  quadrant tag, `ready`/`blocked`/`cycle`/`in flight` tag, kind and impact; its preview at the pane's width (the banners, the table,
  the selected blocker's group of the flow, it marked), and the lens key redrawing the preview. `backlog counts`: the row text and the header. `stranded tag`: a task only on an unlanded
  branch, from `stranded_tasks.mjs`. `draft tag`: over fixture rows, `draftTag` names each readiness code once
  (`draft (no_criteria)`, `draft (uncovered)`, `draft (exit_invalid)`, `draft (uncovered, exit_invalid)`) and none for a
  fully specified row or one with no criteria field; the Ready lens shows the tag before the title with its membership
  unchanged; and through `backlog_view.mjs rows`, only a built-in backlog's rows carry it. `view writes nothing`: the
  data path calls only `list`, `blockers` and `unblockers` and the fixture tree (files, contents, mtimes, refs) is
  unchanged.
- **The blocker map reads true** (`tests/backlog-map.test.mjs`, `tests/backlog-map-render.test.mjs`). The facts:
  a diamond keeps both of its join edges; a three-task cycle with a fourth task behind it is one cycle of three, its
  tasks in the cycle bucket and their points counted toward no other blocker. The renderers: golden files of five
  fixtures (chain, diamond, cycle, mixed, wide, with real-length ids) at 80 and 56 columns; each blocker in its table
  cell with `ready to start`, `blocked on <ids>` or `in a cycle`, an empty cell `—`; a property test over the fixtures and
  generated graphs (random DAGs and random graphs with cycles, up to 200 tasks) that every edge appears exactly once
  in the flow, as a line read back from the painted text or as a label in its waiting task's box, with the layers,
  borders, folds and unmisreadable lines checked too; `map --mermaid` drawing every edge exactly once, cycles dashed
  and amber; a 200-task backlog rendered in under 20 ms. `tests/backlog-cli.test.mjs`: `map`, `map --json` and
  `map --mermaid` on real task files, a cycle's banner first.
- **/unblock ranks what holds the backlog back** (`tests/unblock.test.mjs`). Over fixture ledgers: each kind
  (blocked, decision, prerequisite) is recognised and nothing else is; items rank by the rows they free, direct
  and transitive; two interacting holds fall into one cluster, ranked by its combined count, and an unrelated one
  stays separate; an empty or fully actionable backlog gives an empty queue. `unblock_queue.mjs` prints a real
  backlog's queue, and `unblock.mjs` cuts the day's branch and worktree from a scratch remote and reuses them on
  a second run. `tests/ci-workflow.test.mjs`: a pull request touching only `backlog/` runs the backlog lint
  alone, any other one, every push to main and every merge-queue group the full matrix; a new run on a ref cancels
  the one in progress except in a merge queue, and no paths filter can leave a required check pending.
- **REFRESH sorts and lands stale rows** (`tests/backlog-refresh.test.mjs`). Over fixture ledgers: closable,
  unblockable (including a `blocked_reason` naming none of its dependencies, which is unjudged, and a null one,
  `tests/backlog-refresh-blocked-reason.test.mjs`), each unjudged reason and kept rows with agent, worktree or run
  holders; an empty or fresh backlog
  gives four empty piles; `--summary`'s counts and holder reasons. Real worktree records and live batch claims
  exclude held rows from explicit picks, a stopped run releases its claim, late holds (after selection or during
  criterion checks) drop the task, and a failed live gather refuses changes.
  On a scratch repository with a scratch remote and a stand-in `gh`: with no terminal nothing changes; a
  pre-answered pick cuts `chore/refresh-<date>`, closes a closable row, moves an unblockable one to TODO, drops one
  whose check fails and leaves the main checkout on its base, clean; a second run the same day is refused while
  the day's commit has not landed (`tests/backlog-refresh-apply-resume.test.mjs` has the reuse that is brought
  to fresh `origin/<base>`, the refused dirty or unlanded day branch, and the rollback of a failed apply); a yes
  pushes, opens one PR to the base branch, waits for its checks and merges it.
- **The BACKLOG pick syncs first** (`tests/ops-tooling.test.mjs`). On the Claude and the
  Codex paths the view opens on a main checkout already fast-forwarded to a fixture origin that moved; with
  local changes, or a fetch that fails, it opens with the reason in its header, the pick dispatches nothing
  (no session, no worktree), the checkout is not moved, and nothing offers to dispatch anyway.
- **The chain watch and the PROGRAMS tiles** (`tests/ops-chain-watch.test.mjs`). `renders one line per event`:
  the hand-built watch's lines from a fixture log, through the module and the command, every field in the
  run-log contract. `derives every chain state`: building, pushing, needs you, handing over, finished and
  stopped from fixture logs, `pr-opened` in the contract and the briefs. `progress counts units done of
  planned`: a capped, an uncapped, a later-first-unit and a repeating plan. `lock held by the unit agent`: a
  held, a foreign-held and a stale lock, and the real process tree. `renders live runs as a grid`: one, two,
  four and five runs at a wide and a narrow width, the command and its counts, the pane republished only when
  it changed and the tick redrawing it, and with the menu open a live run's tile appearing and moving by
  itself. In `tests/ops-tooling.test.mjs`, `header carries no chain band` (the header stays the main
  wordmark, and the last result line, while a run is live) and `batch row flags a run that needs you` (the row's three forms, and
  with the menu open the flag following the supervisor's status).
- **WORKTREES is one view, and enter removes nothing** (`tests/ops-worktrees.test.mjs`).
  `worktrees row opens the view`: one row and its label, an eligible fixture worktree surviving enter
  on it, esc back to the menu. `clean key re-judges`: a fixture changed between draw and key press, so
  `c` removes what is eligible then, after its own fetch, and `n` removes nothing. `trunk band`: the
  band's lines and `_wt_facts`'s records. `tab warns only when active`: a tab or shell is a plain line,
  and a real orphaned process in an eligible worktree warns while `wt clean` still removes it. `one
  judge`: a by-path hold, a finished background session, an Agent View job and a detached HEAD read the
  same in the view and in `wt clean -n`, and `wt_map.py` is gone. `wt map opens the view`: the alias, and
  `wt clean` / `wt clean -n` output. `keeps menu uplift`: the cached pane with its loader and summary,
  and the clean key's phases, toast and log entry. `a worktree row shows its pending transfer`: `transferMarker`
  over fixture rows and the real attention reducer's tickets (a pausing ticket shows `→ <successor> · pausing`,
  a released one `assigned`, an aborted or acknowledged one leaves the row as without transfers; the tip names the
  ticket), and the renderer's CLI over a journal with one pending ticket draws the marker, writes nothing to the
  journal, and draws nothing with no journal.
- **WORKTREES makes fewer and gentler file events** (`tests/ops-worktrees.test.mjs`,
  `tests/worktree-footprint.test.mjs`, `tests/dispatch-headless.test.mjs`, `tests/machine-hygiene.test.mjs`).
  `orbit wt clean`: the real command removes the landed fixture worktree, keeps the dirty, unmerged and
  launch-locked ones with their reasons, and its detached `_wt_sweep_trash` empties `~/.cache/wt-trash` through
  `nice -n 19 taskpolicy -b rm` PATH shims, logging `swept 0-done` in `sweep.log`. `newWorktree contract`: a
  fixture newWorktree script records `ORBIT_WORKTREE_INSTALL=lean` with `ORBIT_WORKTREE_PURPOSE=wt` and
  `dispatch`, and the hint never leaks into the shell. `orbit wt footprint`: a fixture worktree's known
  `node_modules` count in text and `--json`, and a missing worktree at exit 1. `continues its existing
  worktree`: the same task dispatched headless twice is cut and installed once. The hygiene tests run its every
  line on darwin and linux with an injected runner.
- **Landed detached and dirty worktrees** (`tests/ops-worktrees.test.mjs`).
  `a detached worktree is removed only when nothing in it is unique` pins root ownership, in-progress markers,
  reflog and ORIG_HEAD reachability, stashes and the permanent space. `a dirty worktree is removed only when every change is on the base`
  pins working/index content, modes, hidden flags, symlinks, comparison failures and the caps in both modes.
  `the view renders a dirty blocker with how many changes already match the base` pins the rendered matching count.
- **WORKTREES row actions and restore context** (`tests/ops-worktrees.test.mjs`). `worktree actions` tests
  cover pure row decisions, conversation age / handoff / task-record bar text, terminal ancestry, hidden
  targets shared by worktree facts, and the new keys. Real zsh fixtures pin enter selecting the recorded
  terminal (the active folder holder wins over an old by-path hold) and unknown background tabs reporting Agent View. `worktree resume` tests cover taskless work,
  saved conversation and handoff launches, fresh starts without consuming saved sources, clean rows becoming
  ineligible, a live holder appearing after the draw, live task jobs running in another folder, and unchanged
  task records associated through folder names or unpushed commits. `tests/autonomy-flags.test.mjs` additionally pins
  the wrapper refusing a live holder even on an unlocked worktree.
- **SEEDLING is the WORK entry for new ideas and tasks.** `tests/seedling-entry.test.mjs` covers WORK order,
  help, the staged launch, cancellation, custom and absent backlogs, and recovery of a stranded mint.
  `tests/seedling-entry-docs.test.mjs` checks operator intake and the compatibility commands in help and docs.
- **`wt mint` uses the configured mint flow.** It runs the project's `commands.mint`
  with `--root <worktrees> <title>` (the built-in backlog uses branch `chore/mint-<slug>`), then starts
  the Claude tab on the output of `commands.mintBrief`. These keys live under `commands` in
  `.orbit/config.json` (docs/CONFIG.md). The optional description reaches that brief as its fifth
  argument (`tests/ops-tooling.test.mjs` pins the launch and description;
  `tests/backlog-cli.test.mjs` pins the brief).
- **Landing consent in the mint interview** (`landing consent in interview` and `blocking questions` in
  the project's own tests). The consent question sits in the step that confirms dependencies
  and promotion, before anything is committed; a yes runs push, PR and `prepare` with no further
  question and the landing asks you nothing (the old "Ask you before pushing" step is gone); a no stops
  at the commit and the final message opens with the not-landed line. Every question is a blocking one
  (AskUserQuestion, Codex `request_user_input` or a question-only turn), and a change to anything you
  confirmed is asked again with old and new values. In `tests/ops-ui.test.mjs`, a Codex turn that
  completes on a question reads as waiting.
- **A mint tab that has not landed never reads done** (`mint not landed` in `tests/ops-ui.test.mjs`).
  Against a fixture repository with a bare origin and a fake `gh`: an idle agent, an exited agent
  (the watcher stays until the task reaches `origin/<base>`), a pushed branch with an open PR
  (`📤 not landed · PR #42`) and a merged PR (done, before <base> is fetched); a failed exit stays failed
  and a non-mint tab shows exited without asking `gh`.
- **Stranded tasks** (`stranded tasks` in `tests/ops-ui.test.mjs`). Against a fixture repository: an
  unpushed mint, a pushed branch with no PR, a branch with an open PR, an archived task, a scaffold never
  committed, a branch only on origin, a branch on origin without the task's commit (not pushed), a
  commit on the local `<base>` and a detached worktree are listed with status, branch, pushed and PR; a landed task
  (archived on a branch, live on <base>) and a branch deleted on origin are not. Row 12 appears only
  with a count above 0, with no number key; where zsh exists, the NOT LANDED pane, its count, the menu rows
  and `wt stranded` agree.
- **PULL is first and flashes while behind** (`pull row flashes`). The rows for behind (two frames that
  differ only in PULL), up to date and local commits (both static); the tick alternating the frames and
  reloading once per new rows generation; and, against a fixture with a real origin, the menu state for
  each case and a commit landed on origin while the cache is open turning the flash on at the next
  re-check.
- **Every action ends in a completion toast** (`completion toast`). The toast lines for success, failure
  and a cancelled pick; every action row going through `_ops_run`; no countdown left in `_ops_toast`; and on
  a pseudo-terminal, `a success returns to the menu at once` (success, cancelled and not-performed back well
  under a second, with no countdown) while a failure waits for a key, and an action that crosses a second
  boundary still reading `0s` in the toast and the log.
- **The header carries the last result** (`result line`). `ops_view.sh last` over the toast's fixture
  arguments (✓, ✗ FAILED with the code, ↩ cancelled, ○ not performed, the same colours, the time and the dim
  `a: history` hint); `_ops_run` recording `_OPS_LAST` with every toast and `_ops_cache_start` writing it under
  the wordmark; and against a fixture, the reopened header carrying the latest action's line while
  a fresh `ops` starts with none.
- **No key is left over** (`no stray input`). The menu has no input line, number keys move to sections, esc is
  TERMINAL, the terminal is drained before the menu opens and after every toast; on a pseudo-terminal an
  arrow key typed during a successful action, during a failing one and at a failure leaves nothing to read,
  while a control read without the drain still finds `[C`.
- **TERMINAL and the activity log** (`terminal row`). The log lines `_ops_run` writes (time, action,
  exit code, the output between), TERMINAL's pane of the latest entries, nothing clearing the screen, and
  the row and esc both leaving with the way back (`ops`, and `a` in the menu, no `less -R`) and running nothing.
- **The pane's timestamp gutter** (`tests/ops-ui.test.mjs`, `gutter:` and `rule:`). `gutter()` over fixture
  chunks: several lines in one second stamped once and then a blank 9-column gutter, a second boundary stamped
  again, a styled line left as it is beside a dimmed plain one (and an empty line keeping its gutter), and a
  prompt split across two chunks going out at once with one gutter, undimmed. `ops_view.sh rule` pads to the
  width, and `_ops_run` prints it before the action. `gutter on a pane`: on a pseudo-terminal, `_ops_run` on an
  action printing a plain line and a `print -P` line shows the rule, a gutter on each line, the plain line dim
  and the styled one not, the completion line at column 0, and the activity log keeps the raw line.
- **Previews read the cache only** (`preview reads cache`). With `git`, `gh` and `lsof` shimmed to fail
  and log, the preview command prints a built pane as cached and a centred, turning loader for every
  other row, runs none of them, and marks the pane so the tick redraws it; every row is built in the
  background, the menu opens before the panes are ready, WORKTREES's pane is the summary, and closing the
  menu stops the build and removes the cache.
- **One progress helper** (`phase progress`). Under bash 3.2 rules (`set -euo pipefail`) and zsh:
  `n of N`, item counts with a percentage, a step's exit code and output, `--out`, stdin, the result
  file, spinner frames on the terminal and none on stdout; PULL, CLEAN UP (the WORKTREES `c` key) and REFRESH printing through
  it, and the REFRESH picker printing its phases.
- **PROGRAMS retires planning and preserves inspection** (`tests/ops-tooling.test.mjs`). Source assertions and
  real zsh fixtures pin only Program status and Run history, with or without `chain.plans` or a custom brief.
  Retired planning keys cannot launch work; both remaining choices reach their browsers. The empty rows and
  detail (`tests/ops-program-watch.test.mjs`) direct operators to DRAIN without writing to the fixture tree.
  `tests/operator-help.test.mjs` and `tests/operator-docs.test.mjs` pin retirement, the replacement and the
  project grant requirement. `tests/program-brief.test.mjs` keeps the CLI brief configured while pinning its
  absence from Ops. `tests/ops-chain-watch.test.mjs` pins the updated idle row beside the retained live tiles.
  `tests/ops-worktrees.test.mjs` pins the remaining worktree callers after the menu planner is removed.
- **Program status is a dashboard** (`tests/ops-program-watch.test.mjs`). `program status opens with unit and
  budget bars that fit 40 and 100 columns`, `program status lists the plan as a checklist by stage and lane with
  the current stage`, `program status shows merged and open PRs with totals` and `program status keeps the summary
  lines, live runs and metrics and points at the JSON without writing` pin `renderProgramStatus` over the program
  fixture with ANSI stripped, the last one digesting the fixture tree before and after. `program status wraps its
  text at the preview width on word boundaries` renders a long title, outcomes and task titles at 60 and 100
  columns: every line fits, every word is whole, and continuations hang under their text. `program status
  separates stages and aligns unit rows` pins the blank lines, the stage heading's `n/m units closed`, the indents
  and the PR state at each row's right edge. `program status shows each unit's dependency edges` pins the
  same-stage, earlier-stage and outside arrows and no arrow without edges, without writing; `status carries each
  unit's task titles and dependencies from the backlog records` (`tests/program-state.test.mjs`) pins `task_depends`.
  `dependency edge: a DONE or WONTFIX dependency reads done before the program`,
  `dependency edge: an open dependency reads open, not in this program, as a warning` and
  `dependency edge: a dependency with no backlog record reads unknown` pin the outside labels, the warning colour,
  the query's `task_depend_states` and that rendering writes nothing.
  `Program status preview runs the program browser per selection (source)` runs everywhere and pins `--wrap no`;
  `Program status preview is the dashboard in the real zsh view` runs where zsh exists. `program status names its
  last update` pins the `Updated` line over the fixture with an injected clock, counting the program's and its
  member runs' events and no other run's.
- **An ended program shows its completion view** (`tests/ops-program-watch.test.mjs`). `completionDetail: an
  ended program shows its headline, routed-to-you first, then stats, closed tasks, found work and faults` builds
  it over a fixture program log and member run logs that hold every event type it reads. It strips ANSI and pins
  each section's lines, keeping another program's runs and the unit-cap ending out. `completionDetail: an empty
  ended program says Routed to you: nothing and draws no empty headings`. `completionDetail: a routed task closed
  since, or with its route removed, shows cleared with its status; an open one stays open`. `renderProgramStatus:
  a terminal program shows the completion view in place of the live-state lines; a live one is unchanged; neither
  writes` digests the fixture tree before and after.
- **Program status and Run history reload only on a change** (`tests/ops-program-watch.test.mjs`,
  `tests/ops-tooling.test.mjs`). `program status change probe prints a reload only when the program or a run log
  changed` pins `changeAction`, `fingerprint` and `programFiles` over the fixture, then `program_watch.mjs
  --changed` with a stamp in a temporary directory: the reload action at first, nothing on the same tree, the
  action after an event in the program log and after one in a member run's log, nothing for another run, the
  fixture tree's digest unchanged around each probe, and the probe under 50 ms in process and beyond node's own
  start through the CLI. `Program status and Run history tick through the change probe, not a timed reload
  (source)` pins both functions' probe, `every(3):bg-transform` tick, unconditional ctrl-r and stamp clean-up;
  the real zsh views (`PROGRAMS program status keeps an empty view open and offers refresh and back keys`,
  `PROGRAMS and wt chain browse share every run, selected detail, refresh and no completion toast`) check the
  same in fzf's argv and that the stamp is gone once the view closes.
- **PROGRAMS retains its preview position** (`tests/ops-program-watch.test.mjs`). The cached-pane regression
  rebuilds a long pane mid-page and at the bottom, appends lines, releases the bottom pin, shrinks it, and changes
  the row. Indented details survive paging and a canceled preview's lock is recovered. Malformed viewport state
  is reported without overwriting it. Where fzf is installed, a real PTY drives the Program status browser,
  scrolls past the first screen, reloads reordered rows, checks the selected program and viewport, follows new
  lines at the bottom, and leaves with Escape.
- **PROGRAMS preserves past work** (`tests/ops-program-watch.test.mjs`). `PROGRAMS lists past programs from
  the committed record without local state` uses a landed fixture `batches/` with no `.orbit/programs`,
  checks titles/outcomes, current backlog marks, saved metrics, no waiting/live members and unchanged files.
  `committed program browser reports corrupt reports and unsafe plans without hiding other records` pins
  unavailable evidence and path checks; `local program state takes precedence over its committed definition
  and is listed once` pins the choice of source.
- **PROGRAMS names each program's state** (`tests/ops-program-watch.test.mjs`). `programState says working,
  parked, held or stalled with its why, or stopping and the terminal states, from its records` drives fixture
  programs through each state (initialised with nothing driving it, a live waiter, a stale waiter pid, an
  admission hold with and without a waiter, a parked and a rechecking worktree wait, a logged hold, an untimed
  HOLD, a live and a dead boundary lease, a live member run, the drain, each terminal reason, an older terminal
  record without a time) and pins the name, role, since and text of each, that no state is named live, waiting
  or dead, and that the status is untouched. `PROGRAMS counts held and stalled programs with their reasons
  beside the waiting ones, without writing` pins the menu row's held and stalled counts.
  `program detail draws who fires the next wake, the last decision, what surfaced and each lane`, `the lane line
  names the engine, state, what it waits on and the last ending with its response` and `a stalled program names
  what is gone, its last event and the logged cause, or that none is logged` pin the legibility lines in
  `statusDetail`, the dashboard and the browser's detail, with ANSI stripped and the fixture tree unchanged. `PROGRAMS rows put each state beside its id, coloured by role, with the id
  still the key` pins the row text with ANSI stripped, the role's colour on the state alone, the uncoloured key
  field, the committed-only `recorded` rows through the CLI and the unchanged fixture tree; `program rows
  include every initialised program and explain the empty state` pins `unreadable` for a corrupt
  `program.json`. `program detail opens with the State line above Next and keeps Next only while a step is
  pending` pins the `State:` line first after the title for a live, stopped, complete and dead program, in
  `statusDetail` and the dashboard, and no `Next:` once terminal; `program detail shows the recorded reason
  and timestamp when draining`, `... when ended after draining` and `... when ended without a stopping record`
  pin the drain's and the terminal reasons' State lines; `program detail reads the real decision, budget,
  waiter and terminal state without writing` pins an older terminal record without a timestamp.
- **PROGRAMS explains waiting** (`tests/ops-program-watch.test.mjs`). `program detail explains a memory hold
  even after an unrelated event`, `program detail explains a held worktree with holder age rechecks and parked
  state`, `program detail with nothing held has no Waiting on line and clears stale admissions`, `program detail
  explains a program hold with its reason, task and release command` and `program detail drops a released hold`
  pin the detail. `PROGRAMS counts waiting programs and reasons over fixture directories without writing` pins pure
  counts, exclusions and unchanged files; `PROGRAMS counts a logged hold among waiting reasons` pins a logged
  hold's reason in the count until its `released`, without writing. `PROGRAMS header and menu row include waiting reasons alongside live
  run counts` pins the text. `PROGRAMS waiting count is wired through preview cache and row refresh (source)`
  runs everywhere; `PROGRAMS waiting count reaches the real zsh pane and row and clears on terminal` runs
  where zsh exists. `tests/program-boundary.test.mjs` pins `boundary deferral logs only its start holder changes and
  parking with schema checked fields` and `admission holds log changed reasons or readings once and persist
  rechecks across next commands`; repeated holds still reach the eight-recheck cap.
- **MERGE QUEUE shows the coordinator** (`ops menu offers MERGE QUEUE` in `tests/ops-tooling.test.mjs`; the
  project's mergeStatus command, tested where it lives). The row for every advisory level, in reverse
  amber only for stop and never flashing; the rows carrying the advisory the watch writes; the pane built by its
  own watch job, never by fzf or the builder, and the watch stopped with the menu; enter's view a shared-style
  view that redraws itself without sourcing `agents.zsh`. Where zsh exists, with the menu open over a fake
  `gh`, a waiting prepare's status file turns the row busy with a loader that turns, removing it turns the row
  ready, and seconds of rebuilds make one GraphQL query.
- **MEMORY browses topics read-only** (`tests/ops-memory-view.test.mjs`): UTF-8 and line cuts match lint;
  every lens selects its rows, Proposal is conditional, each Attention reason is tagged, configured staleness
  and uncommitted edits are distinct, previews wrap and show twelve lines, full views show every line, missing
  indices explain step 1, and snapshots/browser commands leave fixture memory and git unchanged. Source pins
  and real zsh checks cover the browser bindings, `OPS_MEMORY_DIR`, and the retained review/swap actions.
- **MEMORY runs the memory loop** (`ops menu offers MEMORY`, `MEMORY pane reads the lint and the proposal`,
  `MEMORY consolidate opens Claude on /memory-consolidate`, `MEMORY review is read-only` in
  `tests/ops-tooling.test.mjs`; the swap in `tests/memory-swap.test.mjs`). The row for each count, flashing
  only at the trigger, with the proposal marker; MEMORY and conditional NOT LANDED remain in MAINTAIN. Where zsh exists, against temporary memory folders: the pane's lint line, last swap and proposal
  numbers with the folder byte-for-byte unchanged; consolidate opening Claude on `/memory-consolidate` in the
  main checkout, or showing the waiting proposal instead; review printing the summary and the diff and writing
  nothing; and the swap from Ops refusing with no terminal.
- **TOKENS shows every budget** (`ops menu offers TOKENS` in `tests/ops-tooling.test.mjs`; `ops/tokens.mjs` in
  `tests/ops-tokens.test.mjs`). Row 11 with no key for each level, yellow at warn and amber at stop, never flashing,
  and NOT LANDED in MAINTAIN; the rows carrying the level the watch writes; the pane built by its own watch job,
  never by fzf, the tick or the builder, and the watch stopped with the menu; enter's view redrawing itself.
  Against fixture homes: Codex's newest rate limits, null and missing rollouts as no data, a passed reset;
  Claude Code's usage over both windows with each message once and synthetic ones skipped, against a budget or
  raw; the status line saving the plan limits; GitHub through a cache that calls `gh` at most once a minute,
  and unavailable without `gh` or a login; Actions spend for the machine file's enterprise or organization
  (the `BF-MVWZRR37RAYF` cases: the exact calls, the window and breakdowns, a blocked budget and a $0 one, `github.billing` as
  the organization, the 15-minute cache at 14:59 and 15:00, the retained reading after a failure, the unconfigured
  hint, `usage blocked` in amber, no budget as the amount alone, the `API/hr` collapse and its expansion, the time
  left either side of a day, every window's `source` and `as_of`, and `resets disagree` for Claude Code plan and
  Codex); tests/headroom.test.mjs's `actions:` cases (block, warn, ok, unknown, the lines and the cache); the machine file's
  thresholds, budgets and command providers, a failing, slow or garbled one broken while the rest render; and
  the pane built in under 500 ms over a week of transcripts. The preview's layout (the `preview:` and
  `full-screen view:` tests), over fixture data at widths 50, 80 and 120: the providers in order, each a header
  with its mark and state and a blank line between them; a bar per window filled for 0%, 50% and 100%, wider in a
  wider pane, coloured green, yellow and amber by the thresholds and followed by the percentage, amount and reset;
  a window with no budget showing its amount and no bar; no line wider than the width; the legend in words at the
  foot, with no description paragraph and no raw thresholds line, and the description in the full-screen view
  only; and a stale reading's dim age (`read 3h ago`). Where zsh exists, with the menu open, a rollout turning the
  row yellow, then amber.
- **The menu fits its list** (`menu fits its list` in `tests/ops-ui.test.mjs`). At 78 columns no row is wider than
  the list; BACKLOG's counts shortened at 78 and dropped from the right at 60 and 40, and kept whole with room or
  no width given; UPDATE's note shortened; the footer's key help dropping keys from the right at any width; the
  rows and the footer built for `_ops_list_width`, and, where zsh exists, that width matching the list fzf 0.74.4
  draws at 60 to 210 columns.
- **SEEDLING (brainstorm) opens a read-only idea session** (`brainstorm row`; this and the seedling items
  below are in `tests/ops-brainstorm.test.mjs`). The Ops row and its preview, the
  topic box and model choice through `ops_fzf`, a new tab in the space through `_agent_tab` titled
  `💡 <topic>`, on the command `brainstorm.mjs` builds and the brief `brainstorm_brief.mjs` renders.
- **A picker that filters on typed text binds no bare printable key** (`a picker that filters on typed text
  binds no bare printable key` in `tests/ops-ui.test.mjs`, with the key assertions in `tests/ops-brainstorm.test.mjs`,
  `tests/ops-memory-view.test.mjs` and `tests/ops-backlog.test.mjs`): every `ops_fzf` call in pick or multi mode
  binds chords only (`ctrl-o` opens a seedling note, `ctrl-t`/`ctrl-v`/`ctrl-s` and `alt-c`/`alt-r`/`alt-s` act in MEMORY, `ctrl-f` is BACKLOG's
  fresh resume), because a bare letter fires on every such letter typed into the filter. View, menu and input
  modes have no filter and keep their letters. A typed seedling topic that matches no row reaches the launch as
  the new seedling's topic, and the topic box is skipped.
- **Recent seedlings resume their own work** (`seedling rows`, `seedling session`, `seedling resume`,
  `seedling picker`, `seedling notes`, `seedling Codex notification`, `seedling metadata` in `tests/ops-brainstorm.test.mjs`).
  Pure picker rows name the context source; reading rows changes no files. Both `wt` aliases reach the picker.
  Claude's allocated ID is in its argv and note header; the legacy `brainstorm.mcpServers` config is read.
  Exact Claude conversations resume; saved Codex conversations refuse until reopened with `--fresh` because the
  policy diagnostic cannot inspect their history. Missing transcripts and provider changes use the note, and fresh
  bypasses saved context while preserving note content. The recorded backlog tree is reused, including by the
  command without an explicit `--backlog-wt`; legacy or stale paths get a new tree. Critiques, foreign projects
  and escaped links are excluded. Codex notification recording preserves the chained notifier and ignores stale
  launch IDs. Both metadata writers replace a link swapped after validation through an exclusive temporary file
  and rename, preserving the outside target. Idea notes are direct children of the ideas folder.
  `tests/brainstorm-brief.test.mjs` verifies the brief and note sections.
- **The space stays apart** (`brainstorm isolation`). Never a `wt` picker row or a dispatch match,
  never judged or removed by `wt clean`, listed as PERMANENT in WORKTREES; several brainstorm sessions
  share it while a second agent in any other worktree is still refused.
- **Both agents start sandboxed** (`brainstorm sandbox launch`, `seedling access`). The exact Claude and Codex flags of the
  table above, Codex's server check refusing a launch when an unknown MCP server is on, the read-only
  Supabase server pinned to the configured environment's ref, and the worktree-subagent hook. `seedling access` pins
  both modes: the web pre-approved and no network allowlist, the worktree, cron, remote-trigger and workflow tools and
  each server's write tools denied, `--strict-mcp-config` with the project's servers plus context7, the credential
  files denied to the shell and the Read tool, the sandbox kept in yolo with a shell write to the main checkout, the
  snapshot, another worktree, the backlog worktree's `.git` or a non-`.md` file in either writable folder refused
  (the deny patterns compiled as Claude Code compiles them), Codex's arguments identical in both modes, and yolo adding
  only `--dangerously-skip-permissions`.
- **The design map is a host-side server** (`design-map server`). With a built map, both agents' exact server entry,
  pre-approved, with its runtime and the reranker key's name; with none, or a symlinked index, neither, and a registered
  one stays off; a user registration replaced and a project's own definition kept; Codex's inventory accepting exactly
  that command and those arguments and refusing another; and the server started from the launch's own words in a linked
  worktree, answering a search and writing the query log in the main checkout.
- **A brainstorm may change the backlog in one worktree** (`brainstorm backlog worktree`, `brainstorm edit guard`
  in `tests/ops-brainstorm.test.mjs`; `stranded brainstorm` in `tests/ops-backlog.test.mjs`). On the built-in
  backlog each new seedling cuts `chore/mint-brainstorm-<slug>` from `origin/<base>` (the next number when taken), before
  the tab opens; another backlog gets none, and its seedling has Edit and Write behind an edit guard naming the ideas
  folder alone (`brainstorm with no backlog worktree`, `brainstorm edit guard with the ideas folder alone`). With one: the backlog dir as the second
  writable path for both agents, no deny over it, the other worktrees, the space, the main checkout and the
  worktree's `.git` denied, and the edit guard allows `.md` files directly in the two folders and refuses
  the main checkout, a `../` escape, a symlink out, a folder beneath either, a non-`.md` file or a `.md` symlink to one, an unreadable payload and a missing path
  (`seedling settings pin hooks on and deny edits outside`, `symlink swapped after the edit guard`: hooks pinned on, and Edit deny rules that hold with hooks off). The brief's
  mint, edit, status and lint commands in that worktree; both the ordinary and Einstein qualification endings
  describe host landing after exit (yolo: merge once green; otherwise one question for a pull request only),
  retain the session's git-write prohibition and explain NOT LANDED's warning on failed, declined or refused lands
  (`tests/brainstorm-brief.test.mjs`). NOT LANDED lists
  a new task and an edit to a landed one, committed or not, in a worktree locked with the brainstorm reason, and
  not an untouched worktree. The worktree is cut locked `orbit:brainstorm=<slug>`, foreign to the worktree owner
  and the yolo rule-bypass guard, which lets the session Write and Edit task files there while an unlocked
  worktree is still refused (`brainstorm backlog worktree`, with `tests/rule-guard.test.mjs` and
  `tests/worktree-owner.test.mjs`); `wt clean` keeps an untouched locked tree while its named seedling is live in
  the space (working, waiting or between turns), removes it after the seedling exits, and keeps one with task
  files as dirty, never as locked (`brainstorm clean-up`). The view and dry run name the live seedling blocker.
- **Seedling landing progress** (`tests/seedling-landing-progress.test.mjs`,
  `tests/seedling-landing-progress-docs.test.mjs`). The view checks merge identity and base contents,
  shares GitHub reads across views, and reopens after a process-group hangup without repeating publication.
  The qualification import hangup cases in `tests/ops-einstein.test.mjs` cover the preceding host step.
- **The host lands seedling tasks on exit** (`tests/seedling-land.test.mjs`, `seedling host landing` in
  `tests/ops-brainstorm.test.mjs`). Scratch repositories exercise backlog-only validation, real lint and commit
  hooks, default-no consent, PR reuse/refusal and both yolo merge paths. Host commands follow the sandboxed agent
  and any Einstein import without replacing the agent's exit status.
- **Socrates is one turn beside the note** (`Socrates`). Driven against fake `codex` and
  `claude` binaries: read-only reviewer flags, the critique written next to the note, nothing in the
  checkout the reviewer read, a planted link at the critique's name replaced and its target untouched,
  a file outside the ideas folder refused, a failed turn or an unknown Codex server writing nothing.
- **The authenticated review keeps the credential walls** (`authenticated review`, `tests/ops-brainstorm.test.mjs`).
  The socrates MCP server, over synthetic logins a stub `codex` requires: one turn with the login a shell child
  lacks, the critique beside the note, the launch carrying the server with the walls unchanged; other files, path
  escapes, a link to a login, extra arguments, other tools and a repository note refused with no turn; a failed
  login writing no critique and returning its reason.
- **Every open resets the space** (`brainstorm refresh`). A first open makes a plain, marked, detached
  worktree (no `new-worktree.sh`, no `node_modules`, no env links); a stale space and a dirty one
  (edits, a staged file, untracked and ignored files, a branch checked out by hand) end on
  `origin/<base>` with a clean tree; the main checkout, an unmarked worktree and a foreign folder at
  the path are refused and left as they were. `tests/brainstorm-brief.test.mjs` pins
  the brief: the note path and sections, the four checks, the memory and commercial rules, the second
  opinion and the draft task ending, or with a backlog worktree the NOT LANDED one.
- **The `wt` picker stays current.** The picker rebuilds its list every 10 seconds while the keyboard has been
  idle for 3, and on ctrl-r, and keeps the cursor on the same worktree across reloads. Before this,
  the list was a snapshot and showed worktrees `wt clean` had already removed (2026-09-29).

- **Shared fzf style.** Every picker the Ops menu opens (the `ops` menu, `wt`, the BACKLOG view and
  its agent choice, the `wt mint` name box, the SEEDLING recent-note picker, topic box and model choice, the WORKTREES view (`wt map`) and the REFRESH picker in
  the project's refresh command) calls `ops_fzf` from `ops/fzf_style.sh`, never `fzf`. A picker
  passes only its content: `--title` (on the top border), `--prompt`, `--header` (context above the
  list), `--keys` (its own keys, comma separated) and `--preview`, plus a `--size` (`wide`, `half`,
  `narrow`, or `tip` for a bar under the list) and a `--mode` (`pick`, `multi` for tab marks,
  `view` for read-only views such as WORKTREES, `menu` for the Ops menu, which has no input line and number keys,
  `input` for a text box), and `--wrap no` for a preview that wraps its own text at `FZF_PREVIEW_COLUMNS`
  (Program status; the default `yes` lets fzf wrap). Behaviour flags such as `--delimiter`,
  `--with-nth`, `--track` and `--bind` go after `--`. `ops_fzf` alone sets the layout, the colours,
  the rounded border, the header, the key-hint line at the bottom (the mode's shared keys, such as
  `↑↓ move · type to filter`, then the picker's own) and the preview pane, which moves under the
  list when a side pane would be narrower than 40 columns. The colours are the Ghostty theme,
  TokyoNight Night, with a transparent background so each tab's tint shows through, and borders in
  its split-divider colour `#3b4261`. Personal `FZF_DEFAULT_OPTS` never restyle an Ops picker.
  `tests/ops-ui.test.mjs` fails if a picker calls `fzf` itself, passes a style flag after `--`,
  or reaches fzf with any style flag set twice, and checks every colour is from the TokyoNight
  Night palette. To change the palette, change `ops/style.sh` and `ops/style.mjs` together; `fzf_style.sh` owns the picker layout. See [the style guide](STYLE.md).
- **Live tab status.** When `claude` or `codex` starts in a Ghostty tab, `_agent_launch` starts
  `ops/tab_status.mjs` in the background. It pins the tab by its Ghostty terminal id, so it
  retitles that tab even after you switch away: a tab `_agent_tab` opens (a dispatch or mint) is
  told its own id through `AGENT_TERM_FILE`, and any other tab is the one focused at launch. It
  finds the agent among the shell's child processes, polls the agent's own session record every 2
  seconds, and titles the tab `<badge> <state> <label>`, for example
  `🟠 ⏳ T-7K3M9P2Q4R5W ops-ui-uplift`, whenever the state changes, with no keypress:

  | State | Shown | Claude (`~/.claude/sessions/<pid>.json`) | Codex (its root `rollout-*.jsonl`) |
  |---|---|---|---|
  | working | ⏳ | status `busy` | `task_started` with no later `task_complete` |
  | waiting on you | 🔴 ✋ | status `waiting` (a permission prompt or question) | an unanswered `request_user_input` call, or a turn that completed on a question (the last line of its last message ends in `?`) |
  | idle | ○ idle | status `idle` after a turn | `task_complete` without a final question |
  | interrupted | ⏸ interrupted | Ctrl-C exit (130) | `turn_aborted` or Ctrl-C exit |
  | exited | ○ exited | normal process exit (0) | normal process exit (0) |
  | landed mint | ✅ | the mint task reached the base or its PR merged | the same |
  | failed | ✗ | the agent exited with any other code | the same |
  | not landed | 📤 | in a mint worktree, instead of done (idle, or exited 0 / 130) while its task has not landed | the same |

  **Not landed**. In a worktree on a `chore/mint-*` branch (a tab `wt mint` opened), a
  done title becomes `📤 not landed`, or `📤 not landed · PR #N` with an open PR, while the branch or
  its working tree adds a `<backlog.dir>/t-*.md` file `origin/<base>` does not have (live or archived)
  and the branch's PR has not merged. The watcher checks that with git and, only while a task is
  unlanded, one `gh pr list --head <branch>` call, at most every 30 seconds (`OPS_TAB_LANDING_MS`), and
  stops checking once it has landed. After the agent exits it stays until the task lands (then the
  title turns done), the tab's shell exits, or another agent starts in the tab. A failed exit still
  shows failed. Codex in Default mode has no `request_user_input` (Codex 0.159 offers it only in Plan
  mode), so a turn that ends on a question is how it asks, and the tab shows that as waiting.

  **Seedling landing**. The launcher passes the journal and backlog worktree to the watcher
  (`AGENT_LANDING_FILE` and `AGENT_LANDING_WORKTREE`). After agent exit the title follows the same
  attempt as the host view. A verified merge shows ✅ done and says “has been merged” once.
  Unchanged work shows exited. A missing journal can show unlanded work from the backlog worktree.
  Older journals retain their local step but lack the task revision needed for a verified merge.

  **Spoken cues** (`tests/tab-speech.test.mjs`). The watcher also says a tab's change aloud and rings
  that tab's bell, so you hear which tab needs you while you look elsewhere. It works the same for
  Claude and Codex:

  | Sentence | When |
  |---|---|
  | `<name> needs your input` | the tab turns waiting (✋), or idle after the agent was seen working |
  | `<name> has finished` | the agent exits with code 0 |
  | `<name> has failed` | the agent exits with any other code but 130 |
  | `<name> has been merged` | the branch's pull request merges (the merged watch below) |

  Nothing is said for the first state seen after launch, a repeated state, working, or an interrupt
  (Ctrl-C, your own doing). The name is never a task code. In order:
  - a label the launch set (`AGENT_LABEL`, a brainstorm's topic), without its badge or leading code;
  - in the main checkout, `main checkout`;
  - on a task branch (`<type>/<code>-<slug>`), the whole slug with hyphens as spaces; the title's
    24-character cut does not apply;
  - on any other branch, its words after the first `/`, without dates or runs of 4 or more digits;
  - else the tool's name.

  On every cue, spoken or not, the watcher writes one BEL to the tab's own terminal device (the agent
  shell's `$TTY`, passed as `--tty`). It never types into the agent: no keystrokes, no Ghostty
  `input text`. Ghostty's `bell-features = attention,title,border` (ghostty/config.ghostty) turns that
  bell into a dock bounce, a 🔔 in the tab title until you focus it, and a border flash. It enables
  no `system` or `audio` feature, so the spoken cue is the only sound.

  When the tab is the focused terminal of Ghostty's front window, read as at launch (`focused terminal
  of selected tab of front window`, through osascript), it rings the bell but says nothing: you are
  already looking at it. Cues from several tabs never overlap. Each speaker run holds one lock across
  processes, `tab-speech.lock` under the Orbit state folder (`$ORBIT_STATE_DIR`, else
  `~/.cache/orbit`); a lock whose holder died is taken over.

  The merged watch applies to a tab that is not a mint tab, on a branch with an upstream (only a pushed
  branch can have a pull request, so no other tab asks `gh`). Once its agent is idle or has exited and
  the branch's pull request is open, the watcher asks `gh pr list --head <branch>` at most every
  `OPS_TAB_LANDING_MS` (30 seconds by default), the interval the mint-landing watch uses. When it turns
  MERGED it says merged once; after the exit it then stops. It also stops, saying nothing, when the
  pull request closes unmerged, the tab's shell exits, or another agent starts in the tab. Mint tabs
  keep their not-landed behaviour. Each such tab costs at most one GitHub API call per interval, from
  the one pool every session on the account shares.

  Settings:
  - `OPS_TAB_SPEAK=off` silences the speech and keeps the bell.
  - `OPS_TAB_VOICE=<voice>` passes `-v <voice>` to the speaker.
  - `OPS_TAB_SPEAKER` names the speaker program (default `say`). Without one (Linux, or no `say`)
    there is the bell only, with no error in the tab. The tests point it at a fake that logs its argv
    and its start and end times, so no test makes a sound.

  For a better macOS voice, install it under System Settings › Accessibility › Spoken Content ›
  Manage Voices, then check it with `say -v '?'`. Do the check: `say` falls back silently to the
  default voice when the named one is missing.

  The Codex rollout is the one the codex process holds open (`lsof`, re-read every 15 seconds),
  falling back to the newest rollout with this worktree as its `cwd`, written since launch under
  `~/.codex/sessions/YYYY/MM/DD/` or held open by the Codex app-server daemon. A plain interactive
  `codex` runs on that daemon since Codex 0.157, so its process holds no rollout and the fallback
  is the normal path; the daemon's open rollouts also find a resumed session's older file. A launch
  with `-c`, `--enable`, `--disable` or `--profile` (the BRAINSTORM tab) runs without the daemon
  and holds its own rollout, as before. Quitting Codex with "Run in background" leaves the task
  running on the daemon, but the tab reads exited: watch such a task in `codex agents`. Rollouts of the session's sub-agents (same `cwd`,
  `source: subagent`) never count: they finish their own turns while the main one is still
  working. A fresh session waiting for its first prompt shows no state. When the agent exits,
  `_agent_launch` writes its exit code to a file the watcher reads (in an `always` block, so a
  Ctrl-C during startup counts too), so the final title distinguishes exited, interrupted and failed, and the watcher
  exits with the agent. Limits: a Codex approval prompt is not in its rollout, so Codex shows
  working while it waits for one; the ⌘2 Claude tab runs `claude agents`, a list rather than one
  session, so its title does not change. The test drives the watcher against fake session records,
  including a finishing sub-agent, and a fake `osascript`.

### Persistent role tab glyphs

Persistent role titles use suffix glyphs: `🟠 Claude 🔴 ✋` / `🟣 Codex 🔴 ✋` while waiting,
`🟠 Claude ⏳` / `🟣 Codex ⏳` while working, and `🟠 Claude ↩` / `🟣 Codex ↩` when a
view exits normally. Idle (including before the first turn) has no state glyph.
`🟢 Ops` stays fixed in every state. A failed exit shows `✗`, and interruption shows
`⏸ interrupted`; neither is presented as an ordinary view exit. A view returning does
not mean its task is complete.

This is an explicit, optional context. `titleFor({ role: 'codex', state: 'exited' })`
and `node ops/tab_status.mjs title --role codex --state exited` produce `🟣 Codex ↩`.
The formatter and `watch` accept `role: 'claude' | 'codex' | 'ops'`; the watch CLI
accepts `--role` with the same values. Without it, task titles keep
`<badge> <state> [note] <task label>`, including failed, interrupted, idle, exited,
verified mint done and `📤 not landed · PR #N`. Existing task speech and bell cues
are unchanged. Role views do not run task landing or PR watches for their directory.

The shell integration is `_agent_retitle [tool] [tab-role] [state]` and
`_tab_watch <tool> <target-dir> <exit-file> [tab-role]`. For example, after capturing
the launch terminal with `_agent_term`, `_agent_retitle codex codex idle` clears a
role's suffix, and `_agent_retitle codex codex exited` shows its returned-view arrow.
For an agent session within that role, pass `codex` as the watcher's fourth argument
and write the process exit code to its exit file as usual. Pass `failed` or
`interrupted` to the retitle helper when the view exits with an error or interrupt.
`AGENT_ROLE` alone does **not** opt in: dispatch and mint tabs already use it.
EN-MVOFH5ALM0M1 supplies this explicit context in its persistent-view return path;
this change adds no restart loop or background polling mechanism.

Role watchers require `--term` (or `term` in `watch`). Shell helpers capture the
launch terminal ID before asynchronous title actions, then use Ghostty's existing
`set_tab_title` action on that ID even after focus moves. An unavailable supplied
ID file disables title updates for that shell; an empty or stale ID never falls back
to the focused tab. A vanished agent without an exit record produces no guessed
exit state. Legacy direct task-watcher calls without `--term` still capture focus
once at startup. `window-new-tab-position = end` remains unchanged, so additional
agent tabs follow the three role tabs.

Capturing an ordinary tab's ID for titles does not mark it as an Orbit-created
task tab: only the existing launch handoff populates the cleanup ownership map.
This keeps manually opened and persistent role tabs out of task-tab cleanup.

`tests/agent-tab-glyphs.test.mjs` covers the public formatter, title CLI, fake-session
watchers, terminal identity failures and Ghostty's tab placement setting.
`tests/ops-ui.test.mjs` exercises the real zsh helpers, focus changes and mint
not-landed behavior; `tests/tab-speech.test.mjs` retains the spoken/bell cue contract.

CI's Ubuntu shards and pull request pre-screen install zsh. Keep source-level checks beside the real zsh
tests: the pre-screen may not run that test file, and some machines have no zsh.
The same file also runs the real zsh functions against a throwaway fixture repo (fake `claude` and
`fzf` on `PATH`) wherever zsh is installed, which includes a local `node --test` run.
`tests/ops-ui.test.mjs` works the same way; its REFRESH picker (bash), watcher (node),
`ops_view.sh` and `progress.sh` tests run in CI too, and its toast and stray-input tests drive zsh on
a pseudo-terminal (python3's `pty`) to type keys and time the countdown.

## What lives where

| File | What it does |
|---|---|
| `ops/agents.zsh` | Everything interactive: `wt`, `task`, `wt clean`, `wt mint`, `wt map` (the WORKTREES view), `wt chain`, the one-agent-per-worktree guard on `claude` / `codex`, Ghostty tab titles and tints. It sources the files below. |
| `ops/backlog.zsh` | The BACKLOG view (`_task_select`, which `task`, the `wt` picker and the Ops BACKLOG row open), its live gather (`_backlog_live`), the double-dispatch guard (`_backlog_guard`) and the menu pane (`_backlog_pane`). |
| `ops/open_file.mjs` | Validates file and resolved-target containment, chooses the system viewer or `ORBIT_OPENER`, and opens one literal file argument. Its pure plan executes nothing. |
| `ops/backlog_view.mjs` | What BACKLOG shows: the six lenses as pure functions over `the backlog CLI list --json` rows, the in-flight tags, the guard, the counts and the rows. Read-only; it writes only to the cache folder it is given, outside the repo. |
| `ops/durable_plan_view.mjs` | The PLAN view (`orbit plan view`, `wt plan`): pure compact and full frames over the shared plan projection (`lib/durable-plan-observations.mjs`), the Claude status line's segment and the companion tab. Read-only. |
| `ops/markdown_view.mjs` | Low-fi Markdown for every Ops text view ("Markdown in the views"), and the text layout the views share (`textCols`, `cut`, `wrap`). Read-only. |
| `ops/chain_watch.mjs` | Chain runs: a run's `log.jsonl` as one line per event (`wt chain`), and the live tiles of the PROGRAMS pane (`--tiles`): each run's state, units done of planned, current unit and PR, lock badge and last event's age, plus the counts the PROGRAMS row flags. Read-only. |
| `ops/ops_menu.zsh` | The `ops` menu: its rows, the preview cache and the background build that fills it, the PULL action, the completion toast, the activity log, the TERMINAL row, the MERGE QUEUE row's pane, watch and full-screen view (from the project's mergeStatus command, the merge coordinator's status module) the MEMORY row's pane and its consolidate, review and swap actions (the swap is `orbit memory swap`), the TOKENS row's pane, watch and full-screen view (from `ops/tokens.mjs`), UNBLOCK's ranked queue and dry run (from `ops/unblock_view.mjs`), and LOAD's independent machine view (from `ops/load.mjs`). |
| `ops/ops_view.sh` | Plain sh action labels, fitted grouped rows, cached panes and loaders, flashing/reload tick, section pick/activation helpers, toast/result lines, activity and BACKLOG regeneration. It never runs git, gh or lsof. |
| `ops/diagrams.mjs` | `orbit diagrams`: lists, checks, renders and opens a project's diagrams through its configured command, writes `<state>/diagrams/` (status, the DIAGRAMS row and preview, the check log) and installs the scheduled check. Runs no model. |
| `ops/menu_sections.mjs` | Pure section membership, divider/cell fitting and snapshot navigation; read-only CLI over the menu cache. |
| `ops/progress.sh` | The phase progress helper PULL, CLEAN UP (the WORKTREES view's `c` key) and REFRESH share (`ops_phase`, `ops_count`, `ops_spin`) and `ops_result`, the result the toast names. Sourced by `agents.zsh` (zsh) and the project's refresh command (bash), like `fzf_style.sh`. |
| `ops/fzf_style.sh` | The shared fzf style: `ops_fzf`, which every Ops picker calls instead of `fzf`. Sourced by `agents.zsh` (zsh) and the project's refresh command (bash). |
| `ops/tab_status.mjs` | The live tab status watcher `claude` and `codex` start in Ghostty: polls the agent's session and keeps its state in the tab title, including not landed for a mint tab whose task never reached `origin/<base>`, and speaks each change as a cue (needs your input, finished, failed, merged) with a bell on that tab. |
| `ops/unblock_view.mjs` | The pure UNBLOCK row, queue pane and dry-run protocol, with read-only local worktree planning shared with `ops/unblock.mjs`. |
| `ops/bugbash_view.mjs`, `ops/bugbash.zsh` | The BUGBASH projection (`runs.jsonl`, waiting plans including `resume pending mint`, review TUI rows/detail/scratch edits, active bash rungs/attempts/budgets) and Ops Enter picker for hunt, `ops_fzf` review/approve, and drain. Writes only `$TMPDIR` scratch edits on `review-edit`. |
| `ops/load.mjs` | The LOAD machine pane and row, history polling, `orbit load check` and `orbit load forecast`. Uses only local readers. |
| `ops/load_forecast.mjs`, `ops/load_state.mjs` | Local history, process-tree attribution, per-kind medians and slot forecasts; read-only program/run projection. |
| `ops/tokens.mjs` | The TOKENS pane and row: Claude Code's and Codex's account plan limits (or their newer status-line/rollout readings), and Claude transcript token use, Antigravity's subscription quota (`agy -p /usage`, read by `ops/plan-limits.mjs`), the Router paid budget, GitHub's API pools through a one-a-minute `gh` cache and Actions spend through a 15-minute billing cache, and the machine file's command providers. Read-only but for its own cache under `~/.cache/orbit/`. |
| `ops/stranded_tasks.mjs` | Stranded tasks: every task Markdown file in the configured backlog directory, live or archived, on a local branch, in a worktree or on an origin branch but not on `origin/<base>`, with its status, branch, pushed or not and open PR. Read-only. Feeds the NOT LANDED row, `wt stranded` and the mint tab's not-landed check. |
| `ops/backlog_cli.mjs`, `ops/backlog_mint.mjs`, `ops/backlog_mint_brief.mjs`, `ops/backlog_refresh.mjs` | Orbit's built-in backlog (docs/CONFIG.md, "The built-in backlog"): a backlog CLI over one Markdown file per task, and the mint, mintBrief and refresh commands for it. Orbit's own config uses them; a project with no backlog system can too. |
| `ops/unblock_queue.mjs`, `ops/unblock.mjs` | `/unblock`: the ranked queue of what holds the backlog back (blocked rows, operator decisions and their prerequisites, clustered and ranked by the rows each answer frees), and the day's `chore/refresh-unblock-<date>` worktree BACKLOG's ctrl-u cuts for it. |
| `ops/mirror_progress.mjs` | The live activity a Beam (Mirror) tab shows during its unattended turn ("Beam (Mirror) dispatch"): follows the conversation through the adapter's activity reader and writes one printable line per step, a waiting line and a closing summary. |
| `ops/mirror_dispatch.mjs` | Beam (Mirror) dispatch's consumer of `lib/mirror-adapter.mjs` ("Beam (Mirror) dispatch"): the setup check, the launch record under `<state>/mirror/`, directory trust for a task worktree, the tab's run (one unattended `exec` turn, then the conversation interactively, or a resume of the recorded one), status with pid probing, and the readers resume and closure use. |
| `ops/router_dispatch_choice.mjs` | The agent chooser’s bounded, unpaid routing recommendation; no plan, assignment or worker starts until selection reaches headless dispatch. |
| `ops/dispatch_headless.mjs` | Headless dispatch's launch and status (`orbit dispatch`): starts `claude -p` or `codex exec` detached under a monitor that logs the run to `<state>/dispatch/<run>/`, and reads the runs back as running, silent, exited, crashed or unknown. |
| `ops/dispatch_tab.mjs` | An interactive dispatch's durable exit record: `record` writes `<state>/dispatch-tab/<launch id>.json` atomically, run by `_agent_launch` first in its exit path. |
| `lib/lane-outcomes.mjs` | The lane verdicts: each task's newest run across headless runs, drain attempts and interactive exits, classified on read as running, crashed, failed, unlanded, ended or unknown ([DRAIN.md](DRAIN.md#lane-outcomes)). Reads the state folder only; writes nothing. |
| `ops/drain.mjs` | The drain loop (`orbit drain`, [DRAIN.md](DRAIN.md)): reads the backlog fresh each tick, takes an initiative's delivery-map members plus the tasks its own agents minted, and starts `orbit dispatch --headless` for the free ones under the project's drain grant; its state, attempts and report are under `<state>/drain/<drain-id>/`. It makes no model call. |
| `ops/task_brief.mjs` | The starting brief for a dispatched task (Claude or Codex; its headless form for `orbit dispatch --headless`) and the branch name (`--branch`, through `the project's taskBrief command`). `wt mint` runs the project's `commands.mint` and opens Claude on the output of `commands.mintBrief`; both keys are under `commands` in `.orbit/config.json`. |
| `ops/agent_holds.mjs` | Which live agent holds which worktree: its own folder, or one it works in by path (a Codex orchestrator's sub-agents, a Claude session's `cd` / writing or unrecognized `git -C` / edits and sub-agents, a chain supervisor's unit agents). `wt clean` keeps those; the WORKTREES view groups by them. |
| `ops/clean_view.mjs` | Renders the WORKTREES view (`wt map`, `wt clean --preview`): the trunk band, then the grouped clean-up tree, from the records `_wt_clean --preview` prints and the plain facts `_wt_facts` adds. It lays out; `_wt_clean` alone decides what goes. |
| `ops/seedling.mjs` | Recent idea-note rows, exact conversation lookup through the worktree resume chooser, and session metadata that preserves saved work. |
| `ops/brainstorm.mjs` | The SEEDLING (brainstorm) launch: the sandboxed command line for Claude or Codex, a read-only Supabase MCP server on a configured environment (`supabase-mcp`) and the hook that refuses a worktree subagent (`agent-guard`). |
| `ops/brainstorm_brief.mjs` | The grounding brief a brainstorm session starts on, and the path of its idea note. |
| `ops/socrates.mjs` | One critique turn on Markdown in the ideas folder or main checkout; output beside the idea or in `.orbit/reviews/`. |
| `ops/socrates_mcp.mjs` | The seedling's authenticated review: an MCP server, started host-side by the seedling's agent, whose one tool runs a `socrates.mjs` turn on the session's own note with the other provider's login. |
| `ops/agent-deck.applescript` | Source of `~/Applications/Agent Deck.app`: one Ghostty window with ⌘1 Ops, ⌘2 Claude (`claude agents`), ⌘3 WORKTREES (`wt map`). |
| `tests/ops-tooling.test.mjs`, `tests/ops-ui.test.mjs`, `tests/ops-tokens.test.mjs`, `tests/ops-worktrees.test.mjs`, `tests/ops-backlog.test.mjs`, `tests/ops-chain-watch.test.mjs`, `tests/ops-codex.test.mjs`, `tests/ops-brainstorm.test.mjs`, `tests/brainstorm-brief.test.mjs` | Pin the behaviour below. Auto-discovered by the CI `docs` job. |

`agents.zsh` finds the other files through `OPS_DIR`, the folder it was sourced from, so nothing in
`ops/` names a path under `~/.config`. The pickers need fzf 0.73 or later (`ops_fzf` says so
when an older fzf rejects an option); the tab status needs `node` on `PATH`.

## Self-test

Run it whenever dispatch or clean-up looks wrong. From a project's main checkout (`<base>` is its base branch):

```zsh
git worktree add .claude/worktrees/chore-ops-selftest -b chore/ops-selftest origin/<base>
(cd .claude/worktrees/chore-ops-selftest &&
  command claude --bg -n ops-selftest 'Reply with the single word ok. Do not edit files or run tools.')
claude agents     # ops-selftest runs with no permission prompt and ends done
# an interactive session too: a new Ghostty tab in the worktree, then claude there; ask it to reply ok
wt clean -n       # chore/ops-selftest: · keep: no merged PR, so its finished session stays: ... (both sessions)
claude stop <id>  # then /exit the interactive claude in its tab
wt clean          # no agent left: removes the worktree and its branch
```

A pass: the session never waits on an approval, reaches done, and the dry run keeps the worktree with the
merged-PR guard's reason for both the background and the interactive session, because the branch has no merged
PR. If the session waits on a prompt, the dispatch is not starting inside `.claude/worktrees/` (a path outside it
is a permission-root move that only bypassPermissions pre-approves). If the dry run keeps the worktree with "agent
running" for an idle session, `_wt_clean` no longer treats that finished state as finished; if it would remove the
worktree, the merged-PR guard is broken: stop and fix it before the next CLEAN UP.

The ending path needs a branch with a merged PR, so check it on real work: after a `wt mint` tab or a Codex
dispatch tab has landed its PR and is idle (mint shows ✅ done after verifying the landing), `wt clean -n` lists that worktree as
`✓ would remove (ends idle session claude <pid>)` (or `codex <pid>`), and `wt clean` ends the agent, closes its tab
and removes the worktree. Then reopen the conversation with `claude --resume` or `codex resume` to confirm it is
intact.

### Morse

WORK → MORSE is the project coordinator's row. It exists only in a project whose `.orbit/config.json` sets
`morse.enabled` (docs/CONFIG.md): without the key the row is unavailable, hidden until `u` shows it with
`unavailable: morse.enabled`, and it cannot execute. Its line is built by a pure function over Morse's journal
(`ops/morse_row.mjs`, `morseRow`), written to the cache as `morse.row` by the menu publisher beside the pane
(ops/menu_state.mjs `morse` and the local refresh), and drawn from that file by ops_view.sh, never computed as the
menu draws (design/handoffs/T-MWRO4WZKCKM5, artboards 1b and 1c):

- `MORSE · ● running · 1 transfer · 7 enrolled`: a running host, then the transfers it holds and the enrolled sessions
  (`no grant` when there is none).
- `MORSE · 2 need you · 1 only you · ● running`: questions for you lead, as DRAIN's do; `only you` counts those no
  grant can delegate (permissions, failures, the operator's own).
- `MORSE · ✗ grant expired 11-20 · answers nothing` (or `✗ grant revoked`): Morse decides nothing until the grant is
  renewed.
- `MORSE · ○ stopped · questions come to you`, `MORSE · ⚠ unresponsive` (the journal says running and the process is
  there, but its heartbeat is past lib/morse/host.mjs `hostLive`'s limit) and `MORSE · ✗ dead: the host went without
  stopping` (the process is gone). Every state has its glyph and word, so it reads under NO_COLOR.
- Colour: questions for you, an expired grant, an unresponsive or dead host in input red; a running host in the
  spinner colour; otherwise plain. Before the publisher has read the journal the row says `MORSE · reading the journal`.

The row's preview (`morsePreview` in ops/morse_home.mjs, drawn at the pane's width) shows the header with the
heartbeat's age, `grant r3 · 2 workers`, NOW's one row (`NOW … host seen 12s`), NEEDS YOU, IN HAND (the transfers Morse
holds, with the hour's turns and the day's spend on its heading, and `decisions read: … · never discussions`), SESSIONS,
RECENT and the row's keys. Stopped, it says WHILE STOPPED: every question goes to FOR YOU and talking to Morse still
works. An expired grant stands in NEEDS YOU as `✗ renew or replace the grant`; an unreadable journal says
`status unavailable: <why>`, never an empty NEEDS YOU.

**Enter** opens the Morse console (below), in every host state, from the main checkout: its split beside Ops when there
is one, else `orbit morse console` here, full height. A console that exits non-zero leaves its message on screen with `press
any key for the menu` until a key, and so does respond from a FOR YOU row (`_ops_morse_failed`); one that closes with 0
returns to the menu at once. **ctrl-s** starts the host in the background and **ctrl-x** stops
it (workers and the journal stay), each after a one-line `[y/N]` confirm once the menu has closed
(`_ops_morse_host`), then the menu opens again; on any other row they do nothing. `p` places `orbit morse status` at
the prompt ("p pretype", in Keys and glossary); `orbit morse grant project-lead`, `orbit morse run` and the panel
(`orbit morse`, or `,` in the console) stay the operator's to type. There is no picker of actions any more. See
[MORSE.md](MORSE.md) for process health, connection capabilities, guidance and advisory document reviews.

**The Morse console** (`orbit morse console`, `ops/morse_console.mjs`; design/handoffs/T-MWRO4WZKCKM5, artboard 2a)
draws `consoleFrame()` from the journal on the menu's 0.5-second tick, conversation first:

- **The header** `📨 MORSE · ● running · seen 12s ago`, with `grant r3` on the right (`· expired` in the fail colour).
  The heartbeat's age turns to the fail colour past `hostLive`'s limit, so a stale console never looks live.
- **NOW**, on a background band: what Morse is doing (a spinner and `busy · considering T-MW1Q` with the elapsed time
  while a reasoning turn runs, else `○ idle between ticks · next tick in 18s`), the hour's turns as a meter
  (`4/20`, warn from 16, and at the limit `new turns wait for the hour to roll; questions wait in FOR YOU`) and the
  day's spend; then `earlier` with the last two finished actions, and `w details`. It reads only the journal:
  `state.turns`, the host's heartbeat and the activity trail.
- **The view bar**: `console c · sessions s · messages v · activity a · grant p`, the selected one in brackets, and
  `? keys`.
- **The stream**: your messages right-aligned on a filled background with `you · 14:03`; Morse's replies boxed, headed
  `Morse · advice · 14:03`, with a last row saying what the turn read (`read grant r3 · 2 guidance notes · 14
  decisions · codex:5d12`, recorded by the turn as `configuration.reads`, never parsed from the reply) and
  `d draft guidance`; questions as bands (`✋ question · codex:5d12 · T-MW1Q · worker · unverified`, Morse's
  `↩ Morse · suggestion · yaml`, and `waiting for you` until it is answered); Morse's messages to sessions with their
  receipt; transfers; decisions with their receipt trail. It opens at the newest; scrolled up (`pgup`), new items move
  neither the view nor the selection and `↓ latest · n new · G` shows; `G` or sending goes back to the newest.
- **The rail** (100 columns and over; under, NEEDS YOU is one line above the stream): NEEDS YOU, the first selected,
  its heading and the asking session flashing in reverse video on the tick while a question waits; SESSIONS (glyph,
  id, task, state; `✋` asking you, `⇄` in a transfer, `●` live at last check); KEYS.
- **SINCE YOU WERE AWAY**, pinned above the stream when the console opens 30 minutes or more after it last closed
  (recorded in `morse-console-seen.<main>.json` beside the notification record, never in the journal): what Morse
  answered under the grant, notices sent and delivered, transfers finished, sessions, failures, turns and spend. The
  trail keeps the last 500 events; a gap older than that says where the record starts. `x` dismisses it.
- **Suggested questions**: up to three under the input (the waiting question, a session waiting on a transfer, what
  changed since), sent with `1`–`3`.
- **The split.** In the Agent Deck's Ops tab of a project with `morse.enabled`, in Ghostty, at 100 columns or more,
  Ops opens the console in a right split (`_ops_morse_split`): it finds its own terminal by its tty, splits it with
  Ghostty's `split … direction right`, moves the divider by a tenth of the window so the console takes about 40%, and
  keeps HOME focused. `m` in Ops focuses the console and `m` in the console focuses Ops; the unfocused split dims
  through `unfocused-split-opacity` (ghostty/config.ghostty). Without the key, outside Ghostty or the deck, or under
  100 columns there is no split, and the MORSE row's Enter (and `m`) opens the console full height.
  Ops gives both FOR YOU's respond and the full-height console a usable terminal (output post-processing on,
  newline conversion, canonical input and echo enabled), and restores it before returning or showing a failure
  prompt. Other operator settings are preserved; an already unusable terminal returns with those four flags repaired.
- **Three lanes, kept apart.** **Talk**: `t` starts typing, and nothing else does; while typing every key is text
  (s, a and v included), `enter` sends and `esc` stops. A message is advice only, captioned `advice only · records
  nothing`; it records the discussion and nothing else. `@claude:7c21` in it (or `t` on a session in SESSIONS)
  attaches that session: the turn is given the session's task, worktree and last exchanges, and its `read …` row says
  so. A message sent while Morse is mid-turn, or while a worker's question goes first, queues:
  `⏸ n queued · after the question turn · x cancel`. **Answer** (`enter` on a question): pick (↑↓, Morse's suggestion
  preselected and marked, or `type your own answer…`), then `REVIEW · this saves a decision` with
  `differs from Morse's suggestion (yaml)` where it does, then `enter` saves through ops/morse_panel.mjs `saveAnswer`,
  the same call FOR YOU and the panel make; an empty own answer says `Type your answer first.` and saves nothing, a
  question revised between review and save saves nothing and says so, and `esc` steps back one. A mint proposal, a
  question with several items or a multi-select one, and a correction open `respond()`'s own reviewed flow.
  **Guidance** (`g`): the note, then its conflict review, then `enter` saves it until withdrawn; where notes already
  apply, or for a task or an expiry, `ctrl-e` (and enter at that review) opens the full guidance flow. Only answer and
  guidance write a record, each after its review.
- **Who wrote it.** Every block of text carries its author: `you`, `Morse · advice` (a conversation reply),
  `Morse · suggestion` (a recommendation on a question), `worker · unverified` (a question a worker wrote).
- **Draft from this reply.** `d` drafts guidance from Morse's last reply (in the answer lane's pick, `d` uses it as your
  answer): the lane opens pre-filled, marked as drafted from the reply, and saves only through its review, recording
  `derived_from`.
- **Talk is not an answer.** A message that names a waiting question's task or id is followed in the stream by
  `⚠ T-MW1Q is still waiting: talk never answers a question`, and `enter` then answers that question; the message
  stays a message.
- **The answer picker** (FOR YOU, the panel and the console's full answer flow share it, `pick` in
  ops/morse_terminal.mjs): `↑↓ move · 1-9 pick · tab next · click selects · enter or double-click opens · esc back`.
  Number keys select the first nine options and Tab the next; a click selects an option and a double-click within
  500 ms opens it; a click on the title, a divider or the hint line does nothing. One key or click only selects,
  Morse's suggestion is never submitted by a click, and the answer is saved only on the review screen. Mouse reporting
  (SGR) is on only while the picker draws and is switched off on every way out. Spec: "number keys and clicks pick an
  option without saving it" in `tests/morse-operator.test.mjs`.
  A question, review or details opens as a reading view: ↑↓ scroll, Home/End reach the beginning/end, and Enter or
  Esc continue to the next step without answering, saving or closing the question. Text wraps to the display width
  and rewraps on resize. Reading views have no option numbers, selection marker, Tab or mouse actions.
- **Keys.** `t` talk, `enter` answer (or send, while typing), `g` guidance, `d` draft guidance, `c` `s` `v` `a` `p`
  the views (read only; in SESSIONS `t` asks about the selected session and `v` opens its messages; in MESSAGES `v`
  clears the filter and `y` copies), `?` every key, `w` WHAT MORSE IS DOING (the kind of work, what it reads, its
  bound, the budget and the heartbeat), `n` a new discussion (questions, transfers and decisions stay in the stream),
  `o` what the last reply read (an attached session's MESSAGES, else ACTIVITY), `1`–`3` a suggested question, `x`
  cancel the newest queued message (or dismiss SINCE YOU WERE AWAY), `,` the Morse panel, `m` focus the other split,
  `↑↓` choose a question, `pgup`/`pgdn` and `G` scroll, `esc` back (and, from the console, out). Opening and closing
  the console submits nothing and leaves the host as it was; while it is open and no host runs, it drains the
  conversation queue as the panel does.
- **GRANT** (`p`) is read only: its revision, objective, when and by whom it was saved, its expiry (`no expiry set`
  when none) and the stage; MAY DECIDE (✓ or ✗ per action class), ALWAYS YOURS, TASKS (excluded, only), LIMITS as
  meters, the revisions still on record, and CHANGE IT, the two terminal commands. Nothing in the console edits it.
- **Transfer waits notify.** A session waiting on a transfer for ten minutes (lib/morse/attention.mjs `transferWaits`)
  raises a desktop notification, `Morse · codex:a3f0 · BF-MWK1WN` / `Waiting on a transfer for 10 minutes.`, through
  the same collection and hourly limit as questions (ops/for_you.mjs `notifyPlan`), once per ticket and state, after
  the questions have had the hour.
- **Pull it down.** The quick terminal (ctrl+`, from any app) opens on the console, for the project of the focused
  Agent Deck window, else the last project an Ops tab opened in, where that project has `morse.enabled` (any other
  project keeps a plain shell), and every pull-down returns to that same console:
  Ghostty keeps the quick terminal between pull-downs. Where Morse is not set up it shows its not-started state
  (`MORSE · not started`, and talk says to start Morse first). Quitting it leaves a shell there; `orbit morse console`
  reopens it, and `ORBIT_QUICK_CONSOLE=off` keeps a plain shell (docs/MORSE.md, "Pull it down"). Spec: "the quick
  terminal opens the Morse console" and "the quick terminal finds its project and opens the console once (zsh)" in
  `tests/ops-ui.test.mjs`.

Behaviour the tests pin (`tests/ops-morse.test.mjs`, `tests/morse-console.test.mjs`, `tests/morse-home.test.mjs`,
`tests/morse-attention.test.mjs`, `tests/for-you.test.mjs`, `tests/ops-ui.test.mjs`, `tests/for-you-preview.test.mjs`):
"enter on the MORSE row opens the console from the main checkout" (the case arm and the subshell, and the real function
where zsh is installed); "the MORSE row and its preview in each host state" (running, needs you, unresponsive, an
expired grant, stopped and an unreadable journal, the ctrl-s and ctrl-x bindings, and no picker);
"the console key model: only t types, letters switch views" (the view bar, the views, GRANT, and an expired grant); "the NOW strip shows
the turn, the heartbeat and the budget" (busy, idle, overdue, 16 and 20 of 20); "the console stream: bubbles, bands,
receipts and scroll" (each item kind, `configuration.reads` from an attached session, the anchored scroll and `o`);
"the rail flashes a waiting question and the transfer wait notifies once" and "a session waiting on a transfer
notifies once per state, from what the hour leaves after questions"; "the console reviews every write and the overlays
write nothing" (examples 1–3 of the handoff's SPEC.md, a question revised before the save, SINCE YOU WERE AWAY and its
record outside the journal, and the refusal without a terminal); "the console writes only through a reviewed lane"
and "the console labels who wrote each text and never turns talk into an answer" (over a pseudo-terminal, with a
fixture journal and a fixture model); "Ops opens the Morse console in a right split beside HOME, and falls back to full
height" and "the split opens only where it can, and records the console for m"; "HOME lists a waiting Morse question
and shows the MORSE block"; "the MORSE row says what the host and grant are"; the row's hand-run commands; the row's
availability from `ORBIT_MORSE_ENABLED` (plugin/lib/config.mjs `shellEnv`, `_ops_capabilities`) and the view's row
from `morse.row`, hidden while unavailable; the publisher writing `morse.row` and the preview beside the pane while
reading the journal writes nothing to it; and, where zsh is installed, the real capability and `_ops_morse_host`,
which runs start or stop only after a `y`.
