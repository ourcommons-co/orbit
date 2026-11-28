# Ops latency: per-keystroke process starts and the delayed PULL and UPDATE rows

[Documentation index](../README.md)

Task `RS-MVPW6JO1HOOD`, measured 2026-10-27 on the dev machine (Apple silicon, idle; node 26, fzf 0.74.4, zsh 5.9)
against parent `9123d395`, the harness being `tests/ops-latency.test.mjs` and the probes below. Budgets are the
operator's decisions of 2026-10-27, wall-clock as the median of at least 20 runs: an Ops cursor move spawns no node
and its handler takes under 25 ms; a BACKLOG lens switch and a row preview under 60 ms; PULL and UPDATE lit within
the fetch's own time plus one second of opening Ops. Every number below is a median unless it says otherwise.

The two facts the whole note rests on: a node start is **64 ms** on this machine (`node -e 0`; the Ops modules add
their imports: `menu_sections.mjs` 70 ms, `for_you.mjs` 111 ms, `backlog_view.mjs` 114 ms), and an `sh -c` start is
**4.6 ms**. A third, found on the way: sourcing `ops/style.sh` costs about **20 ms** per `sh` start, since it builds
each escape sequence with a command substitution (`sh ops_view.sh rule` with nothing else to do: 24 ms).

## Ops cursor move

**Baseline.** `ops_menu.zsh:1039` (added by 743a0542, the grouped sections of 2026-10-26) bound
`focus:transform(sh ops_view.sh navigate <cache> focus {1} "$FZF_POS" {*f})`, and `ops_view.sh navigate`
(`ops_view.sh:251-253`) was `node menu_sections.mjs navigate`. fzf runs a `transform` synchronously and holds the
input until it returns (fzf's own manual says so under TRANSFORM IN THE BACKGROUND). Measured per cursor move over a
seven-row snapshot:

| Handler | Median |
|---|---|
| `sh ops_view.sh navigate … focus` (the focus binding) | 97 ms |
| of which `node menu_sections.mjs navigate` | 76 ms |
| of which `sh` sourcing `style.sh` | 24 ms |
| `sh ops_view.sh restore` (the `load` binding, after every reload) | 102 ms |
| `sh ops_view.sh tick` (`every(0.6)`, in the background) | 32 ms |

While PULL is behind, the tick reloads a frame every 0.6 s, so the `load` binding ran node and held the input for
about 100 ms six hundred milliseconds apart, and the tick's `prepare_reload` started another node per frame to look
for a row to restore. Hypothesis 1 of the mint is confirmed, with the reload path as its second half.

**Cause.** A node start per arrow key in the one binding fzf waits on (`ops/ops_menu.zsh:1039`,
`ops/ops_view.sh:251-253`, `ops/menu_sections.mjs:70`).

**Fix.** The focus binding is `ops_view.sh focus`: sh and awk over fzf's displayed snapshot (`{*f}`), with the same
rule `menu_sections.mjs navigation` keeps for enter and a reload that left a row to restore (off a divider or spacer
to the nearest action row the way the cursor moved, then the other way; nothing on an action row, so an unavailable
row stays inspectable). `restore` takes that path unless `menu.restore` names a row, `prepare_reload` compares the
snapshot's ids with the published rows before starting node, and `ops_view.sh` sources `style.sh` only for the
subcommands that draw with it. `tests/ops-menu-sections.test.mjs` checks the focus handler gives the node rule's
positions over the same snapshots; the PTY cases in `tests/ops-ui.test.mjs` drive the real fzf through the bindings.

| Path | Baseline | After |
|---|---|---|
| Cursor move onto a divider (the costly case) | 97 ms | 8–9 ms |
| Cursor move onto an action row | 97 ms | 6 ms |
| Reload with nothing to restore (`load`) | 102 ms | 6 ms |
| Tick (every 0.6 s, background) | 32 ms | 12–18 ms |

## Ops preview (FOR YOU, BACKLOG, WORKTREES, MEMORY, PROGRAMS rows)

**Baseline**, `sh ops_view.sh pane <cache> <key>` over a hand-made cache with the pane files present
(`ops/ops_view.sh:299-330`):

| Row | What runs | Median |
|---|---|---|
| a cached pane (PULL, MINT and the other built rows) | `cat pane.<key>` | 32 ms |
| a FOR YOU attention row | `node for_you.mjs pane` | 148 ms |
| BACKLOG, WORKTREES, MEMORY | `node for_you.mjs source-pane` (a freshness check, then `cat`) | 148 ms |
| PROGRAMS | `node preview_scroll.mjs render`: node, a zsh taking a flock, node again | 246 ms |

**Assessment.** fzf's preview runs asynchronously, so none of these holds the cursor: the measured keystroke cost is
the focus binding above. They do start a node (or three processes) per focus on those rows, which competes with the
builder and watchers (below). Measured and left as found work, `EN-MVPY9810IFI4`: publish those panes as files from
the builder as the other rows are, and give PROGRAMS's viewport a render without the second process.

## BACKLOG lens switch

**Baseline**, over a fixture backlog of 50 open and 500 archived tasks read through Orbit's own CLI
(`tests/helpers/latency-backlog-fixture.mjs`): `node backlog_view.mjs rows --lens next --actions` **134 ms** (168–179 ms when
the harness runs it beside other work); the first draw, which runs the four CLI queries, 870–1200 ms.

**Cause**, with the mint's hypothesis corrected: the ledger is *not* re-read per key. `ledgerFor`
(`ops/backlog_view.mjs:610-618`) keeps it as `<cache>/ledger.json`, so a lens key paid for a node start (64 ms), the
module's imports (about 50 ms more) and the adapter load, then a few milliseconds of drawing. Drawing all six lenses
in-process over the 50-row ledger takes **1.9 ms**. The binding was `tab:transform:node backlog_view.mjs rows --lens
next --actions` (`ops/backlog.zsh:74-75`).

**Fix.** Every draw (`draw`, `ops/backlog_view.mjs`) writes every lens's rows and header (`rows.<lens>`,
`header.<lens>`) beside the lens on screen, and tab and shift-tab are `ops_view.sh lens <cache> next|prev`: sh steps
`<cache>/lens` in `nextLens`'s order and prints the actions that show the drawn files, falling back to the node command
when a lens is not drawn (a cache from before this draw).

| Path | Baseline | After |
|---|---|---|
| tab | 134 ms | 9 ms |
| shift-tab | 134 ms | 9 ms |

## BACKLOG row preview

**Baseline**, same fixture: `node backlog_view.mjs preview <id> --width 118` **132 ms**; on the map lens (the map
with the row marked) **207 ms**. The binding was `--preview="node backlog_view.mjs preview {1} … --width
$FZF_PREVIEW_COLUMNS"` (`ops/backlog.zsh:71`). In-process, `previewText` for all 50 rows takes **4.9 ms** and
`mapPreviewText` for the 10 blockers **7.3 ms**.

**Cause.** A node start per row, for a few milliseconds of drawing.

**Fix.** Each draw writes every row's preview at the pane's width (`preview.<id>`, and `map.<id>` for the blocker
map's rows) and that width (`pwidth`), and the preview command is `ops_view.sh task <cache> {1} $FZF_PREVIEW_COLUMNS ||
node backlog_view.mjs preview …`: `cat` of the drawn file when the width matches, the node command otherwise (a
resize before the next draw, a row with no summary or criteria, whose preview is the backlog CLI's `show`). The width
rule (`paneWidth`) is `_ops_pane_width`'s, checked against fzf's `FZF_PREVIEW_COLUMNS` in a pseudo-terminal at 200, 120,
100, 60 and 44 columns (118, 68, 56, 56, 40: all equal). The live scan redraws the previews with the in-flight marks it
found. Drawing them all adds about 50 ms to a draw (the writes dominate: `writeAtomic` makes a temp folder per file).

| Path | Baseline | After |
|---|---|---|
| row preview | 132 ms | 15–20 ms |
| map-lens preview | 207 ms | 15–20 ms |
| first draw (four CLI queries, then every lens and preview) | 870 ms | 1100–1340 ms |

## PULL and UPDATE freshness

**Baseline.** `_ops_remote_collect` (`ops/ops_menu.zsh:552-560`) ran `_ops_update_put` (`installed.mjs behind`: its
own `ls-remote` and `fetch` of the installed copy, each with a 5 s timeout, `plugin/lib/installed-behind.mjs:11-12`),
and only then `git fetch origin <base>`, then `_ops_menu_state`. The UPDATE row was never read from the 15-minute cache
at open. Against the harness's fixture remote, whose `git fetch` is held for 3 s, with a cold installed-copy cache:

| Ordering | PULL lit after open | UPDATE lit after open |
|---|---|---|
| parent (UPDATE's fetch, then the project's, then publish) | **7.18 s** (3.43 s after its own fetch began, which began 0.52 s after UPDATE's ended) | about 3.2 s |
| this change (side by side, each publishing as it lands) | **3.43 s** (0.37 s after its fetch ended) | 3.21 s (0.03 s after its fetch ended) |

With a warm cache (a session started within 15 minutes, the usual case) the UPDATE row is on the menu at open, before
any fetch (`3 0 <stamp>` from `installed.mjs behind --cached`), and PULL lights 0.37 s after its fetch ends. The 0.37 s
is `_ops_menu_state`: `for_you.mjs publish` (node) and the two `ops_view.sh rows` draws.

**The builder's own contention**, measured as the mint asked: against a fixture main checkout with no live agents and
a stub backlog, with `node` and `git` wrapped to log each start, opening Ops started **77 node and 99 git processes
in the first ten seconds**, peaking at 15 node and 38 git starts in one second (`_ops_cache_build`'s five
`_ops_cache_put` and the unblock pane at once, `_ops_local_collect`, the chain, merge-queue, tokens, load and einstein
watchers' polls, `for_you.mjs expired` every second). A node start that takes 64 ms alone takes far longer with a
dozen beside it, and the remote collection's fetches compete with them. Left as found work, `EN-MVPY984P6XUS`.

**Cause.** Two serial network fetches before PULL could be redrawn, and no read of the cache the UPDATE row already
had (`ops/ops_menu.zsh:552-560`, `:607-612`).

**Fix.** `_ops_cache_start` publishes the UPDATE row from the cache (`_ops_update_cached`: `installed.mjs behind
--cached`, the filesystem alone) before the first rows are drawn; `_ops_remote_collect` runs `_ops_update_put` in the
background beside the project fetch and publishes after each. No timeout changed. The test shows the parent ordering
exceeding the budget on the same fixture (7.18 s against 3 s + 1 s) and this one within it, in cold and warm cache
cases.

## Found work

- `EN-MVPY97X8S26W` MEMORY view: tab and shift-tab are `transform:source agents.zsh; _ops_memory_rows …` (a zsh
  sourcing the shell layer, then node, per key, `ops/ops_menu.zsh:913-914`) and the preview is `node memory_view.mjs
  preview` per row: the same shape BACKLOG had.
- `EN-MVPY9810IFI4` Ops panes for FOR YOU, BACKLOG, WORKTREES, MEMORY and PROGRAMS start node on every focus
  (148, 148, 148, 148 and 246 ms; asynchronous), and PROGRAMS's scroll keys start node per key.
- `EN-MVPY984P6XUS` opening Ops starts 77 node and 99 git processes in ten seconds.

Not minted: `style.sh`'s 20 ms of command substitutions per `sh` start, since `ops_view.sh` now sources it only for
the subcommands that draw; precomputing the escapes would also help `progress.sh` and the panes, and belongs with
`EN-MVPY9810IFI4` if that work finds it matters.

## A race the change surfaced: closing the menu

The first two CI runs of this change failed Ubuntu shard 2 on `tests/ops-ui.test.mjs` "pull row flashes … a re-check
while open finds new commits", at its last assertion: 0.3 s after `_ops_cache_stop` the builder was dead but the cache
folder was still there. The test passed on macOS and in eight local runs. `_ops_cache_stop` listed each background
job's process tree once (`_ops_tree`: one `pgrep -P` per process) and then killed the list, so a child forked after its
parent was listed was never signalled, was reparented to init when its parent died, and went on writing panes and rows
into the folder `rm -rf` was walking (and `writeAtomic` recreates the folder). The builder forks a child every second
and each collector forks one per step; this change runs the installed-copy refresh beside the project fetch, so two
collector chains fork at once at the moment the test closes the menu, and on a slow runner the listing (a hundred
milliseconds or more) overlaps a fork every time. Fixed in `_ops_stop_tree`: the tree is frozen first (SIGSTOP, so
nothing in it can fork), listed again until no new member appears, then ended with the same SIGTERM, delivered as each
member continues. A regression case in `tests/ops-ui.test.mjs` forks a child every 50 ms under a `pgrep` slowed to
20 ms and shows the parent's one-shot kill leaving survivors and `_ops_stop_tree` none. The stop costs one more listing
of each job's tree than before (a few `pgrep` calls, tens of milliseconds) when the menu closes.

## How to re-measure

```sh
node --test tests/ops-latency.test.mjs                         # every budget, baselines printed beside the results
node --test --test-name-pattern='PULL|UPDATE' tests/ops-latency.test.mjs
```

The synchronous timings are medians of 25 fresh-process runs. The budgets are for an idle machine. Ops panes,
focus and BACKLOG/MEMORY lenses and previews use independent `node -e 0` controls bracketing each shell sample;
the faster adjacent control divided by 100 ms, rounded up (minimum 1), supplies that sample's scale. The test checks
both the raw median against the idle budget times the median scale and the median of individually normalized
samples against that same idle budget (25 ms for focus, 60 ms for panes/lenses/previews). It reports raw
min/median/max, local controls and the normalized median; missing, invalid or failed controls fail the test.
Neither the legacy renderer's cost nor `CI` / `OPS_LATENCY_SCALE` changes calibration.

PULL/UPDATE freshness keeps its one-second allowance after each row's own fetch completes. Independent no-op
Node starts run asynchronously throughout collection, with a completed control before collection starts and a
final control completing after observation ends. Each segment between control completions uses the faster
neighbour's scale, and only the portion inside that row's fetch-end-to-publication interval contributes to its
normalized delay. Gaps between probes count at the idle rate. Missing interval coverage or a failed control is
an error; probes never block the polling loop. The cold/warm cache, fetch overlap and legacy ordering assertions
remain alongside the raw delay observations.

T-MVTBNKUGSER5 and BF-MVTFBPFS5XYS replaced startup-only calibration: earlier host contention could hide a later
idle regression, or an idle startup could reject a later loaded measurement. Controlled samples reproduce both
directions without relying on CI load. These controls estimate host contention, not exact renderer CPU cost;
a slow sample bracketed by idle controls still counts against the unchanged idle budget.
