# ops_menu.zsh: the Ops menu (⌘1), sourced by agents.zsh (docs/OPS-MENU.md)
#
#   ops    FOR YOU (optional cached attention), WORK, MAINTAIN and CONFIG.
#          Keys 1-4 move to sections; arrows skip dividers; Enter runs an action.
#          Hidden IDs remain stable across reloads. Esc returns to the terminal.
#          Unavailable project actions stay hidden until u toggles them into view.
#
# Every action runs through _ops_run: its output is also appended to the Ops activity log, and it ends
# in a completion toast that names the action, its result and elapsed time, then returns to the menu at
# once (a failure waits for a key), where the header repeats the result below the wordmark. Keys pressed
# meanwhile are drained before the menu reopens. Previews never compute anything: opening the menu starts _ops_cache_build in the
# background, which writes every row's pane into a cache folder, and the fzf preview (ops_view.sh pane)
# only reads it, showing a centred loader until the pane is built.
#
# The chain tiles: the PROGRAMS pane shows a tile per chain run (state, units done of planned, current unit
# and PR, lock badge, last event's age), rebuilt every _OPS_CHAIN_POLL seconds by _ops_chain_watch beside
# the builder, and the PROGRAMS row flags live runs and any that need you. The header starts with the wordmark
# centred when it fits, and under it the last action's result (ops_view.sh last)
# once this call of ops has run one; it is written once as the menu opens, and nothing redraws it.
#
# MERGE QUEUE is built the same way: _ops_mq_watch rebuilds its pane every _OPS_MQ_POLL seconds (the
# project's mergeStatus command with --pane: its advisory, a loader per waiting enqueue, the lock, the queue
# and the last log lines) and the row carries the advisory's level. The command's own caches should hold its
# GitHub reads to about one query a minute, and it runs only while the menu is open.
#
# TOKENS likewise: _ops_tokens_watch rebuilds its pane every _OPS_TOKENS_POLL seconds (ops/tokens.mjs --pane: every
# provider's windows from local files, gh through its one-a-minute cache) and the row carries the worst provider.

_OPS_RECHECK=60    # seconds between origin/$ORBIT_BASE re-checks while the menu is open (the tab badge's: 300)
_OPS_LOCAL_POLL=30 # seconds between local snapshots; the existing builder owns one collection at a time
_OPS_LOCAL_TIMEOUT=25 # leave time to publish unavailable before the 30-second freshness boundary
_OPS_TICK=1.5      # seconds between fzf ticks: PULL's flash, a reload after a re-check, a loader redraw
_OPS_CHAIN_POLL=5  # seconds between chain tile rebuilds while the menu is open
_OPS_MQ_POLL=5     # seconds between MERGE QUEUE pane rebuilds (and the full-screen view's redraws): its loaders turn
_OPS_TOKENS_POLL=30  # seconds between TOKENS/LOAD pane rebuilds (and their full-screen view redraws)

# Missing config keys, by semantic action key. Existing runs remain inspectable without chain config.
_ops_capabilities() {
  local -a missing runs programs
  missing=(); _orbit_has mint || missing+=(commands.mint)
  _orbit_has mint_brief || missing+=(commands.mintBrief)
  (( $#missing )) && print -r -- "__mint__"$'\t'"${(j:, :)missing}"
  [[ -n $ORBIT_BACKLOG_CLI ]] || print -r -- $'__backlog__\tbacklog'
  [[ -n $ORBIT_BACKLOG_CLI ]] || print -r -- $'__unblock__\tbacklog'
  [[ -n $ORBIT_BACKLOG_CLI ]] || print -r -- $'__drain__\tbacklog'
  [[ -n $ORBIT_MORSE_ENABLED ]] || print -r -- $'__morse__\tmorse.enabled'
  _orbit_has refresh || print -r -- $'__refresh__\tcommands.refresh'
  _orbit_has merge_status || print -r -- $'__mq__\tcommands.mergeStatus'
  [[ -n $ORBIT_DIAGRAMS ]] || print -r -- $'__diagrams__\tdiagrams'
  runs=( ${CHAIN_RUNS_DIR:-$ORBIT_MAIN/.orbit/chain}/*/run.json(N) )
  programs=( ${CHAIN_PROGRAMS_DIR:-$ORBIT_MAIN/.orbit/programs}/*/program.json(N) )
  if [[ -z $ORBIT_CHAIN_PLANS ]] && (( ! $#runs && ! $#programs )); then
    print -r -- $'__batch__\tchain.plans'
  fi
  return 0
}

_ops_toggle_unavailable() {
  if [[ -f $1/show-unavailable ]]; then rm -f "$1/show-unavailable"; else : > "$1/show-unavailable"; fi
  _ops_menu_state "$1" >/dev/null
  sh "$OPS_DIR/ops_view.sh" prepare_reload "$1" "${2:-}" "${4:-}"
  print -r -- "reload-sync(cat ${(q)1}/menu.on)"
}

# _ops_preview <key> [cache]: a row's pane, built in the background by _ops_cache_build, PROGRAMS's by
# _ops_chain_put, MERGE QUEUE's by _ops_mq_put and TOKENS's by _ops_tokens_put (never by fzf itself). Given the
# cache, NOT LANDED, PROGRAMS, MERGE QUEUE and TOKENS also write their counts, advisory or level there for the rows.
_ops_preview() {
  local main=$ORBIT_MAIN
  local missing=$(_ops_capabilities | awk -F '\t' -v k="$1" '$1 == k {print $2}')
  if [[ -n $missing ]]; then print -r -- "Unavailable: configure $missing (docs/CONFIG.md)."; return 0; fi
  case $1 in
    __update__)
      node "$OPS_DIR/../plugin/lib/installed.mjs" behind --cached --pane ;;
    __rollback__)
      print "Takes the installed Orbit back to the eligible version just before the one it runs: Enter"
      print "asks first, then runs orbit update --to that version (the usual pull, dependencies and"
      print "plugin refresh). The next UPDATE moves it forward again; revoke a bad version first"
      print "(orbit version revoke) to stay off it (docs/OPS-MENU.md, \"Rolling back\")." ;;
    __worktrees__)
      print "Map and clean up in one view: the trunk and every branch not in it, then every"
      print "worktree with what keeps it. Enter opens the view and removes nothing; in it, c"
      print "cleans up (a fresh fetch and judgement, then the view reloads) and n is the dry run.\n"
      _wt_facts --trunk | node "$OPS_DIR/clean_view.mjs" --band
      print
      if [[ -n $2 ]]; then node "$OPS_DIR/for_you.mjs" worktrees "$2"
      else _wt_clean --summary; fi ;;
    __pull__)
      print "Fast-forwards the main checkout to origin/$ORBIT_BASE. Background Claude"
      print "sessions start their worktrees from here and hooks load from here,"
      print "so a stale checkout means stale work.\n"
      git --no-optional-locks -C "$main" status -sb | head -1
      local outgoing incoming
      outgoing=$(git -C "$main" log -10 --oneline --color="$OPS_GIT_COLOR" origin/$ORBIT_BASE..HEAD)
      if [[ -n $outgoing ]]; then
        print "\n${OPS_BOLD_FAIL}Local commits not on origin/$ORBIT_BASE${OPS_RESET} (if $ORBIT_BASE is PR-only these can never be"
        print "pushed; move them to a branch, then reset $ORBIT_BASE to origin/$ORBIT_BASE)"
        print -r -- "$outgoing"
      fi
      print "\n${OPS_BOLD}Incoming${OPS_RESET}"
      incoming=$(git -C "$main" log -30 --oneline --color="$OPS_GIT_COLOR" HEAD..origin/$ORBIT_BASE)
      if [[ -n $incoming ]]; then print -r -- "$incoming"
      else print "  ${OPS_DIM}nothing, up to date${OPS_RESET}"; fi
      print "\n${OPS_DIM}re-checked every ${_OPS_RECHECK}s while the menu is open; last $(strftime %H:%M:%S $EPOCHSECONDS)${OPS_RESET}" ;;
    __einstein__)
      node "$OPS_DIR/einstein_view.mjs" preview --main "$main" --width "${FZF_PREVIEW_COLUMNS:-80}" ;;
    __morse__)
      node "$OPS_DIR/morse.mjs" overview ;;
    __aristotle__)
      node "$OPS_DIR/aristotle_view.mjs" preview --main "$main" --width "${FZF_PREVIEW_COLUMNS:-80}" ;;
    __brainstorm__)
      print "${OPS_BOLD}SEEDLING (brainstorm)${OPS_RESET}"
      print "Talk an idea through with Claude ($(_bs_model)) or Codex before it is a task."
      print "\nChoose a recent note to resume its conversation, or continue from the note"
      print "when its transcript is unavailable or you change models. New seedling asks"
      print "for a topic. Then pick the model. A new tab opens in the"
      print "brainstorm space, ${ORBIT_BRAINSTORM/#$HOME/~}: one permanent checkout with no"
      print "branch, reset to origin/$ORBIT_BASE on every open and shared by every brainstorm tab."
      print "\nThe session has the open web (search, fetch, shell), reads everything but credential"
      print "files (repo, backlog, memory, Ops files, the project's read-only MCP servers, context7)"
      print "and writes only Markdown: its idea note in ${ORBIT_IDEAS/#$HOME/~}/. Edits, commits, backlog"
      print "changes, memory writes, server writes and any non-.md file are refused by the"
      print "sandbox, not just the brief. Ask for Socrates to get one critique turn"
      print "from the other model; a ready idea ends as a draft task for MINT."
      local -a notes; notes=($ORBIT_IDEAS/*.md(N.om)); notes=(${notes:#*.socrates-*.md}); notes=(${notes:#*.second-opinion-*.md})
      if (( $#notes )); then
        print "\n${OPS_BOLD}Recent ideas${OPS_RESET}"
        node "$OPS_DIR/markdown_view.mjs" --excerpt Verdict --width 40 ${notes[1,6]}
      fi ;;
    __yolo__)
      local s
      if [[ -n $2 && -r $2/yolo.row ]]; then s=$(<"$2/yolo.row")
      else s=$(node "$ORBIT_HOME/lib/yolo.mjs" status "$main" 2>/dev/null); fi
      print "Yolo for this repository on this machine: ${OPS_BOLD}${s:-unknown}${OPS_RESET}"
      print "\nWhile it is on, agents Orbit starts here work without permission prompts or approval"
      print "questions, and may push, open pull requests and merge under the yolo rules (orbit yolo rules)."
      print "Hooks, git guards and the repository's rules still hold."
      case $s in
        on\ *) print "\nEnter switches it off." ;;
        off\ *) print "\nEnter switches it on, after a y to confirm." ;;
        *) print "\nThe repository must allow it first: add \"yolo\": { \"migrations\": \"none\" } (or additive,"
           print "destructive-staging) to .orbit/config.json through a pull request (docs/CONFIG.md)." ;;
      esac
      print "\nWhat yolo sessions did: orbit yolo report --since 1d" ;;
    __mint__)
      _orbit_has mint || { print "${OPS_WARN}This project's Orbit config names no mint command (docs/CONFIG.md).${OPS_RESET}"; return 0; }
      print "Mint a new backlog task: you type its name, then (optional) a description,"
      print "whole and any length, in \$VISUAL or \$EDITOR (else a multi-line prompt)."
      print "\nThe name sets the worktree and branch: the project's mint command mints the id"
      print "in a fresh worktree, then a Claude minting session opens in a new tab on the"
      print "project's mint brief (the one its own mint command and skills use). It"
      print "starts its interview from your description and asks only what it can't infer,"
      print "then writes the summary, criteria with check commands, sizing, placement and"
      print "dependencies (it searches the backlog and proposes them for you to confirm)."
      print "\nLanding: the last interview question asks you once whether to land the task."
      print "Yes, and it commits, pushes, opens the PR and enqueues it, asking nothing more;"
      print "no, and it stops at the commit. The task reaches BACKLOG's Ready to dispatch only"
      print "once it has landed; until then the tab reads 📤 not landed rather than ✅ done, and"
      print "it is listed under NOT LANDED (and tagged stranded in BACKLOG's All open)." ;;
    __batch__)
      if [[ -n $2 ]]; then
        [[ -r $2/batch.panel ]] || CHAIN_REPO_ROOT=$main node "$OPS_DIR/menu_programs.mjs" "$2" >/dev/null
        cat "$2/batch.panel"
      fi
      print "Programs are retired; existing records and batch runs remain inspectable."
      print "Use DRAIN (orbit drain) to run a set of tasks; the project needs its own drain.grant."
      print "\n  📊 Program status: decisions, budget, next wake and waiter health."
      print "  📊 Run history: member runs and older standalone runs, with live detail."
      print "     Ctrl-r refreshes either view." ;;
    __mq__)
      _orbit_has merge_status || { print "${OPS_WARN}This project's Orbit config names no mergeStatus command (docs/CONFIG.md).${OPS_RESET}"; return 0; }
      # given the cache (_ops_mq_put): the live status first, and the row's "<level> <short>" for _ops_menu_state
      if [[ -n $2 ]]; then
        _ops_mq_status --pane --width="${FZF_PREVIEW_COLUMNS:-80}" --row-file "$2/mq.row.new" || return 1
        print
      fi
      print "The merge queue at a glance: every running enqueue (a loader while it waits),"
      print "the lock, the $ORBIT_BASE merge queue and the last log lines, judged into one"
      print "advisory by the project's mergeStatus command. Enter opens it full screen, refreshing"
      print "itself until esc. Agents read the same advisory before they enqueue:"
      print "  $ORBIT_CMD_MERGE_STATUS" ;;
    __unblock__)
      node "$OPS_DIR/unblock_view.mjs" --repo "$main" ${2:+--row-file=$2/unblock.row} ;;
    __drain__)
      # the drains this checkout holds and the grant; given the cache, the row's "<level>\t<label>" (drain_view.mjs).
      # With no drain state folder there is nothing to read: the pane is static and no Node starts, which keeps
      # opening Ops inside its process budget (tests/ops-ui.test.mjs, "process starts").
      # DRAIN-TRIAL: with a drain folder present, that Node start is one over the budget of 25; fold the row into the
      # menu publisher (menu_state.mjs) or accept the cost, once a real drain has been watched from Ops.
      local -a drains=( ${ORBIT_STATE_DIR:-$main/.orbit}/drain/*/drain.json(N) )
      if (( $#drains )); then
        node "$OPS_DIR/drain_view.mjs" --repo "$main" pane ${2:+--row-file=$2/drain.row}
      else
        [[ -n $2 ]] && print -r -- $'idle\tDRAIN: an initiative, unattended' > "$2/drain.row"
        print "DRAIN: work through an initiative while you are away"
        print "Starts a headless agent on each of an initiative's tasks as it becomes free, up to the"
        print "grant's workers, and keeps going until nothing is left. The loop makes no model call."
        print "\nNo drains on this checkout yet. Enter, then New drain: it checks the grant first (docs/DRAIN.md)."
      fi ;;
    __load__)
      [[ -n $2 ]] && CHAIN_REPO_ROOT="$main" node "$OPS_DIR/load.mjs" --pane --width="${FZF_PREVIEW_COLUMNS:-80}" --row-file "$2/load.row.new" ;;
    __tokens__)
      # given the cache (_ops_tokens_put): the providers and the legend, and the row's "<level> <provider> <pct>" for
      # _ops_menu_state. The description is the full-screen view's (_ops_tokens_view), where there is room for it.
      [[ -n $2 ]] && node "$OPS_DIR/tokens.mjs" --pane --width="${FZF_PREVIEW_COLUMNS:-80}" --row-file "$2/tokens.row.new" ;;
    __memory__)
      # read only: the lint, the memory repo's log and the proposal summary; nothing is written to the memory folder
      local mem=$(_ops_memory_dir) count last lint
      # A waiting proposal comes first, with the key that lands it: the swap is the one step only the operator takes.
      if [[ -f $mem/MEMORY.proposed.md ]]; then
        print "${OPS_BOLD_SPINNER}A proposal is waiting for review:${OPS_RESET} Enter, then ctrl-s (or alt-s) swaps it in; ctrl-v (or alt-r) reads it.\n"
      fi
      print "Claude's cross-session memory: sessions queue lessons in MEMORY.inbox.md, and rows reach"
      print "the index only through a /memory-consolidate proposal that you swap in. Enter opens the topic"
      print "browser; its keys: ctrl-t (or alt-c) consolidate in a Claude tab, ctrl-v (or alt-r) review the"
      print "waiting proposal (read only), ctrl-s (or alt-s) swap it in on a typed confirmation.\n"
      lint=$(node "$ORBIT_HOME/plugin/scripts/memory-index-lint.mjs" --file "$mem/MEMORY.md" --one-line --with-counts 2>&1)
      count=${lint%%$'\n'*}
      print -r -- "${lint#*$'\n'}" | head -3
      [[ -n $2 && $count == <->' '<-> ]] && print -r -- "$count $([[ -f $mem/MEMORY.proposed.md ]] && print 1 || print 0)" > "$2/memory.count"
      last=$(git --no-optional-locks -C "$mem" log -1 --format=%cs --grep='^memory-consolidate: swap' 2>/dev/null)
      print "last swap: ${last:-none recorded in the memory repo}"
      if [[ -f $mem/MEMORY.proposed.md ]]; then
        print "\n${OPS_BOLD_SPINNER}The waiting proposal${OPS_RESET} (MEMORY.proposed.summary.md):"
        awk '/^#+ /{show = ($0 ~ /[Bb]aseline|[Bb]efore|[Aa]fter/)} show && NF' "$mem/MEMORY.proposed.summary.md" 2>/dev/null | head -14 | sed 's/^/  /'
      fi ;;
    __diagrams__)
      # read only: the status the last `orbit diagrams check` wrote (no Node start, no project command run)
      local dstate=${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}/diagrams
      if [[ -r $dstate/status.txt ]]; then cat "$dstate/status.txt"
      else
        print "Architecture diagrams, checked against the code by the project's own command (no model)."
        print "Not checked yet. Enter lists them; c checks every diagram now; Enter on one opens it in the browser."
        print "\nA daily check: orbit diagrams schedule daily (docs/DIAGRAMS.md)."
      fi
      [[ -r $dstate/schedule.json ]] && print "\nScheduled: $(sed -n 's/.*"cadence":"\([a-z]*\)".*/\1/p' "$dstate/schedule.json")" || print "\nNot scheduled: orbit diagrams schedule daily" ;;
    __stranded__)
      print "Task files that exist on a branch or in a worktree but not on origin/$ORBIT_BASE, so"
      print "nothing can dispatch them: a mint whose session never landed it, or a branch whose"
      print "PR never merged. Enter opens the same list; wt stranded prints it.\n"
      node "$OPS_DIR/stranded_tasks.mjs" --repo "$main" ${2:+--count-file=$2/stranded.count} ;;
    __refresh__)
      _orbit_has refresh || { print "${OPS_WARN}This project's Orbit config names no refresh command (docs/CONFIG.md).${OPS_RESET}"; return 0; }
      print "Close or unblock stale backlog rows (the project's refresh command)."
      print "\nA fresh query sorts open rows by plain rules: closable (IN_REVIEW, every AC done)"
      print "and unblockable (BLOCKED, every dependency DONE). Pick rows and confirm once: it"
      print "cuts chore/refresh-<date> from fresh origin/$ORBIT_BASE, re-scans there, re-runs each"
      print "closable row's checks, applies done or status TODO, commits the task files and, on"
      print "your yes, opens one backlog-only close-out PR and merges it once its checks pass."
      print "A second run the same day reuses that branch once it is clean and its commit has"
      print "landed, and brings it to fresh origin/$ORBIT_BASE first; otherwise it stops and says why."
      print "Rows it can't judge (no summary, an AC with no check, a dependency it can't find)"
      print "are listed by reason, never picked.\n"
      _orbit_has refresh_summary && _orbit_cmd refresh_summary ;;
    __backlog__)
      [[ -n $ORBIT_BACKLOG_CLI ]] || { print "${OPS_WARN}This project's Orbit config has no backlog (docs/CONFIG.md).${OPS_RESET}"; return 0; }
      print "The backlog in six lenses; enter opens it on Ready to dispatch (tab steps on):"
      print "  ready to dispatch · for me · in flight · blocked · blocker map · all open"
      print "Enter on a row opens the whole task; d there dispatches it: 🟠 Claude in the background"
      print "(⌘2), 🟣 Codex or 🪞 Beam (Mirror) in a new tab, continuing any worktree or branch that already carries it."
      print "A task a live agent holds is pointed at, never dispatched twice.\n"
      _backlog_pane "$2" ;;
    __terminal__) sh "$OPS_DIR/ops_view.sh" log "$(_ops_log_path)" ;;
  esac
}

# _ops_badge <behind>: badge this Ops pane by its captured terminal identity, never another project's title.
_ops_badge() {
  local title="🟢 Ops"; (( ${1:-0} > 0 )) && title="🟢 Ops ⬇ $1"
  _tab_title "$title"
}

# In the Ops pane, re-check the base branch every 5 minutes and badge the tab when it falls behind (the open
# menu re-checks every _OPS_RECHECK seconds as well). The loop exits with the shell that started it.
if [[ -o interactive && $_AGENT_RUN_CMD == ops ]] && _in_ghostty && [[ -z $_OPS_WATCH ]]; then
  typeset -g _OPS_WATCH=1
  ( while kill -0 $$ 2>/dev/null; do
      git -C "$ORBIT_MAIN" fetch -q origin "$ORBIT_BASE" 2>/dev/null &&
        _ops_badge "$(git -C "$ORBIT_MAIN" rev-list --count HEAD..origin/$ORBIT_BASE 2>/dev/null)"
      sleep 300
    done ) &!
fi

# _index_lock_ok <checkout>: 0 if git can take the checkout's index lock, 1 if not.
# A crashed or killed git (a session, an editor, a hook) leaves an index.lock behind and every
# later pull fails with "Unable to create ... index.lock: File exists". A lock counts as stale
# only when no process has it open and no git process is running in that checkout; then show
# its age and offer to remove it. A live lock is reported and left alone.
_index_lock_ok() {
  local dir=$1 lock pid cwd age holders=() utf8=C.UTF-8
  [[ $OSTYPE == darwin* ]] && utf8=en_US.UTF-8
  lock="$(git -C "$dir" rev-parse --absolute-git-dir 2>/dev/null)/index.lock"
  [[ -e $lock ]] || return 0
  for pid in $(pgrep -x git); do
    # Match real path bytes, and never call a lock stale when the git's folder could not be inspected.
    cwd=$(LC_ALL=$utf8 lsof -a -p "$pid" -d cwd -Fn 2>/dev/null) || cwd=''
    cwd=$(print -r -- "$cwd" | sed -n 's/^n//p')
    if [[ -z $cwd ]]; then
      print -P "${OPS_WARN}cannot inspect git $pid folder; keeping $lock${OPS_RESET}"
      return 1
    fi
    [[ $cwd == "$dir" ]] && holders+=("$pid")
  done
  holders+=($(lsof -t "$lock" 2>/dev/null))
  if (( $#holders )); then
    print -P "${OPS_WARN}$lock is held by a running git (pid ${(j:, :)${(u)holders}}); wait for it to finish${OPS_RESET}"
    ps -o pid=,etime=,command= -p "${(j:,:)${(u)holders}}" 2>/dev/null
    return 1
  fi
  age=$(( $(date +%s) - $(stat -f %m "$lock") ))
  if (( age >= 86400 )); then age="$(( age / 86400 ))d"
  elif (( age >= 3600 )); then age="$(( age / 3600 ))h"
  else age="$(( age / 60 ))m"; fi
  print -P "${OPS_WARN}stale git lock: $lock (${age} old, no git process running in $dir)${OPS_RESET}"
  print -P "${OPS_MUTED}a git command there crashed or was killed and never cleaned up${OPS_RESET}"
  print -n "Remove it? [y/N] "
  read -q || { print; return 1; }
  print
  rm -f "$lock" && print -P "${OPS_ACCENT}removed the stale lock${OPS_RESET}"
}

# ── The preview cache ──
# A single Node publisher serves all jobs through inherited pipes. The menu lock below
# serializes requests and replies; standalone helper calls use the same implementation once.
_ops_state_request() {
  local c=$1 reply token="$RANDOM$RANDOM"; shift
  if [[ $c == $_OPS_CACHE && -n $_OPS_STATER ]] && kill -0 $_OPS_STATER 2>/dev/null; then
    print -r -- "$token"$'\t'"${(pj:\t:)@}" >&$_OPS_STATE_IN
    while read -r -t 10 -u $_OPS_STATE_OUT reply; do
      [[ $reply == "$token "* ]] || continue
      [[ $reply == "$token ok" ]]; return $?
    done
    return 1
  else node "$OPS_DIR/menu_state.mjs" "$c" "$@"; fi
}

# _ops_menu_state <cache>: the menu rows from the local refs (menu.on / menu.off: PULL lit and unlit,
# menu.flash while it flashes), a new rows generation for the tick to reload; prints the behind count.
_ops_menu_state() {
  local c=$1 main=$ORBIT_MAIN behind ahead gen stranded=0 backlog='' batch='' mq='' memory='' tokens='' v=$OPS_DIR/ops_view.sh t w=$(_ops_list_width)
  # Every watch and the startup builder can publish rows. Lock BEFORE reading
  # their inputs: a delayed older snapshot must never overwrite a newer menu.
  local menu_lock
  zmodload zsh/system || return 1
  : >> "$c/.menu.lock" || return 1
  zsystem flock -f menu_lock "$c/.menu.lock" || return 1
  {
  # Publish the refs, attention details and availability before the menu rows/generation.
  _ops_state_request "$c" attention "$(_ops_now)" "$w" || return 1
  IFS=$'\t' read -r behind ahead < "$c/main.state"
  [[ -r $c/stranded.count ]] && stranded=$(<"$c/stranded.count")   # NOT LANDED's scan, once it has run
  [[ -r $c/backlog.count ]] && backlog=$(<"$c/backlog.count")      # BACKLOG's lens counts, likewise
  [[ -r $c/batch.count ]] && batch=$(<"$c/batch.count")            # live and needs-you chain runs (_ops_chain_put)
  [[ -r $c/mq.row ]] && mq=$(<"$c/mq.row")                         # MERGE QUEUE's advisory (_ops_mq_put)
  [[ -r $c/memory.count ]] && memory=$(<"$c/memory.count")         # MEMORY's inbox count, once its pane is built
  [[ -r $c/tokens.row ]] && tokens=$(<"$c/tokens.row")             # TOKENS's worst provider (_ops_tokens_put)
  # The view consumes for_you.rows without collecting or interpreting attention data.
  local -x OPS_LIST_LINES=$(_ops_list_height) ORBIT_MAIN=$main
  local _OPS_LIST_HEIGHT=$OPS_LIST_LINES f
  # A renewed source timestamp is not a changed row. Keep its attention snapshot
  # fresh above, but rebuild frames only when their actual inputs differ.
  {
    print -r -- "$w $OPS_LIST_LINES $behind $ahead $stranded"
    print -rl -- "$backlog" "$batch" "$mq" "$memory" "$tokens"
    for f in for_you.rows pane.size load.row keep-awake.row unblock.row drain.row einstein.row morse.row yolo.row update.row unavailable; do
      print -r -- "$f"; [[ -r $c/$f ]] && print -r -- "$(<"$c/$f")"
    done
    [[ -e $c/show-unavailable ]] && print show-unavailable
    :
  } > "$c/.menu.inputs"
  if [[ -r $c/menu.on && -r $c/menu.off ]] && cmp -s "$c/.menu.inputs" "$c/menu.inputs"; then
    print -r -- "${behind:-0}"; return 0
  fi
  # temp names of its own: the builder and the chain watch can both redraw the rows
  t=$(mktemp "$c/.menu.XXXXXX") || return 1
  OPS_LIST_COLUMNS=$w ORBIT_BASE=$ORBIT_BASE sh "$v" raw_rows "${behind:-0}" "${ahead:-0}" off "${stranded:-0}" "$backlog" "$batch" "$mq" "$memory" "$tokens" "$c" > "$t.off" && mv -f "$t.off" "$c/raw.off"
  OPS_LIST_COLUMNS=$w ORBIT_BASE=$ORBIT_BASE sh "$v" raw_rows "${behind:-0}" "${ahead:-0}" on "${stranded:-0}" "$backlog" "$batch" "$mq" "$memory" "$tokens" "$c" > "$t.on" && mv -f "$t.on" "$c/raw.on"
  _ops_state_request "$c" group "$w" "$_OPS_LIST_HEIGHT" || return 1
  mv -f "$c/.menu.inputs" "$c/menu.inputs"
  rm -f "$t"
  # flash while PULL is only behind, or while the memory inbox has reached the /memory-consolidate trigger
  local -a m=(${=memory})
  if (( ${behind:-0} > 0 && ${ahead:-0} == 0 )) || { [[ $memory == <->' '<->' '[01] ]] && (( m[2] > 0 && m[1] >= m[2] )); }; then : > "$c/menu.flash"; else rm -f "$c/menu.flash"; fi
  [[ -r $c/menu.gen ]] && gen=$(<"$c/menu.gen")
  print -r -- $(( ${gen:-0} + 1 )) > "$t.gen" && mv -f "$t.gen" "$c/menu.gen"
  print -r -- "${behind:-0}"
  } always { zsystem flock -u "$menu_lock"; }
}

# _ops_chain_put <cache>: the PROGRAMS pane, its chain tiles above the row's text, published whole with a new pane
# generation for the tick only when it changed (an idle run redraws once a minute, as its age moves on); and
# when run counts or waiting program counts/reasons change, the menu rows again. Never the main menu header.
_ops_chain_put() {
  local c=$1 gen was='0 0' width height
  local -x FZF_PREVIEW_COLUMNS=${FZF_PREVIEW_COLUMNS:-80}
  if [[ -r $c/pane.size ]]; then
    read -r width height < "$c/pane.size"
    [[ $width == <-> ]] && (( width > 0 )) && FZF_PREVIEW_COLUMNS=$width
  fi
  # The stream has already read both views. Direct refreshes still take a fresh snapshot.
  [[ $2 == ready ]] || CHAIN_REPO_ROOT=$ORBIT_MAIN node "$OPS_DIR/menu_programs.mjs" "$c" >/dev/null
  _ops_preview __batch__ "$c" > "$c/.batch.tmp" 2>&1
  # Wrap once per builder draw, including the static help, so cached scrolling counts visible lines.
  # The publisher's FIFO is shared with menu updates, so serialize the wrapping request too.
  local wrap_lock
  zmodload zsh/system || return 1
  : >> "$c/.menu.lock" || return 1
  zsystem flock -f wrap_lock "$c/.menu.lock" || return 1
  { _ops_state_request "$c" wrap "$FZF_PREVIEW_COLUMNS" || return 1
  } always { zsystem flock -u "$wrap_lock"; }
  mv -f "$c/.batch.wrapped" "$c/.batch.tmp"
  if cmp -s "$c/.batch.tmp" "$c/pane.__batch__"; then rm -f "$c/.batch.tmp"
  else
    mv -f "$c/.batch.tmp" "$c/pane.__batch__"
    zsh -f "$OPS_DIR/program_viewport.zsh" clamp "$c" || return 1
    [[ -r $c/gen.__batch__ ]] && gen=$(<"$c/gen.__batch__")
    print -r -- $(( ${gen:-0} + 1 )) > "$c/.batch.gen.tmp" && mv -f "$c/.batch.gen.tmp" "$c/gen.__batch__"
  fi
  [[ -r $c/batch.count.new ]] || return 0
  # A first count of "0 0" leaves the rows as they read, but HOME needs the file to know the count is known.
  [[ -r $c/batch.count || $(<"$c/batch.count.new") != "$was" ]] || { mv -f "$c/batch.count.new" "$c/batch.count"; return 0; }
  [[ -r $c/batch.count ]] && was=$(<"$c/batch.count")
  if [[ $(<"$c/batch.count.new") == "$was" ]]; then rm -f "$c/batch.count.new"
  else mv -f "$c/batch.count.new" "$c/batch.count"; _ops_menu_state "$c" >/dev/null; fi
}

# _ops_chain_watch <cache>: keep the PROGRAMS pane and row current every _OPS_CHAIN_POLL seconds until the menu
# closes. Its own job, beside _ops_cache_build: the builder's wait for its panes must neither hold it back nor
# wait on it. The pane is as wide as fzf will draw it.
_ops_chain_watch() {
  local c=$1
  if grep -q '^__batch__' "$c/unavailable" 2>/dev/null; then _ops_cache_put "$c" __batch__; return; fi
  sleep 0.1   # stagger first reads; rows are already visible
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  CHAIN_REPO_ROOT=$ORBIT_MAIN node "$OPS_DIR/menu_programs.mjs" "$c" "$_OPS_CHAIN_POLL" |
    while read -r; do [[ -d $c ]] || break; _ops_chain_put "$c" ready; : > "$c/batch.ready"; done
}

# _ops_mq_status <flags...>: the merge queue's status (the project's mergeStatus command) in the main checkout,
# reading the main checkout's .orbit whatever the shell's cwd (ORBIT_MAIN is not exported).
_ops_mq_status() { ORBIT_STATE_DIR=${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit} _orbit_cmd merge_status "$@"; }

_ops_queue_source() {
  print -r -- "$(_ops_now) $2" > "$1/queue.state.new"
  mv -f "$1/queue.state.new" "$1/queue.state"
}

# _ops_mq_put <cache>: MERGE QUEUE's pane, as _ops_chain_put publishes PROGRAMS's: whole, with a new pane generation
# only when it changed (a waiting prepare's loader turns, so while one waits that is every rebuild); and when
# the advisory changes, the menu rows again, so the row follows. Never the header.
_ops_mq_put() {
  local c=$1 gen rc=0
  rm -f "$c/mq.row.new"
  _ops_preview __mq__ "$c" > "$c/.mq.tmp" 2>&1 || rc=$?
  if cmp -s "$c/.mq.tmp" "$c/pane.__mq__"; then rm -f "$c/.mq.tmp"
  else
    mv -f "$c/.mq.tmp" "$c/pane.__mq__"
    [[ -r $c/gen.__mq__ ]] && gen=$(<"$c/gen.__mq__")
    print -r -- $(( ${gen:-0} + 1 )) > "$c/.mq.gen.tmp" && mv -f "$c/.mq.gen.tmp" "$c/gen.__mq__"
  fi
  if (( rc == 0 )) && [[ -r $c/mq.row.new ]]; then
    mv -f "$c/mq.row.new" "$c/mq.row"
    _ops_queue_source "$c" ok
  else
    rm -f "$c/mq.row.new"
    print 'unknown status unavailable' > "$c/mq.row"
    _ops_queue_source "$c" failed
  fi
  _ops_menu_state "$c" >/dev/null
}

# _ops_mq_watch <cache>: keep MERGE QUEUE's pane and row current every _OPS_MQ_POLL seconds until the menu closes,
# a job of its own like _ops_chain_watch. GitHub is read only when a status cache has expired.
_ops_mq_watch() {
  local c=$1
  if ! _orbit_has merge_status; then _ops_cache_put "$c" __mq__; return; fi
  sleep 0.2   # stagger first reads; rows are already visible
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  _ops_mq_put "$c"
  while sleep $_OPS_MQ_POLL && [[ -d $c ]] && kill -0 $$ 2>/dev/null; do _ops_mq_put "$c"; done
}

# _ops_tokens_put <cache>: TOKENS's pane, published as _ops_mq_put publishes MERGE QUEUE's: whole, with a new pane
# generation only when it changed; and when the worst provider or its level changes, the menu rows again.
_ops_tokens_put() {
  local c=$1 gen
  _ops_preview __tokens__ "$c" > "$c/.tokens.tmp" 2>&1
  if cmp -s "$c/.tokens.tmp" "$c/pane.__tokens__"; then rm -f "$c/.tokens.tmp"
  else
    mv -f "$c/.tokens.tmp" "$c/pane.__tokens__"
    [[ -r $c/gen.__tokens__ ]] && gen=$(<"$c/gen.__tokens__")
    print -r -- $(( ${gen:-0} + 1 )) > "$c/.tokens.gen.tmp" && mv -f "$c/.tokens.gen.tmp" "$c/gen.__tokens__"
  fi
  [[ -r $c/tokens.row.new ]] || return 0
  if [[ -r $c/tokens.row && $(<"$c/tokens.row.new") == $(<"$c/tokens.row") ]]; then rm -f "$c/tokens.row.new"
  else mv -f "$c/tokens.row.new" "$c/tokens.row"; _ops_menu_state "$c" >/dev/null; fi
}

# _ops_tokens_watch <cache>: keep TOKENS's pane and row current every _OPS_TOKENS_POLL seconds until the menu
# closes, a job of its own like _ops_mq_watch. It reads local files; gh only when its cache is a minute old.
_ops_tokens_watch() {
  local c=$1
  sleep 0.3   # stagger first reads; rows are already visible
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  _ops_tokens_put "$c"
  while sleep $_OPS_TOKENS_POLL && [[ -d $c ]] && kill -0 $$ 2>/dev/null; do _ops_tokens_put "$c"; done
}

# _ops_einstein_put <cache>: the EINSTEIN pane and row from one einstein_view.mjs call. While a run is live the
# pane carries {{spin}} and {{elapsed}} and anim.__einstein__ holds its start epoch, which ops_view.sh pane and tick
# use to animate it between rebuilds. The start file goes in before such a pane and out after the last one.
_ops_einstein_put() {
  local c=$1 gen start
  [[ -d $c ]] || return 0   # the menu closed: its cache is gone
  node "$OPS_DIR/einstein_view.mjs" pane --main "$ORBIT_MAIN" --width "${FZF_PREVIEW_COLUMNS:-80}" --row "$c/einstein.row.new" > "$c/.einstein.tmp" 2>&1
  start=$(cut -f3 "$c/einstein.row.new" 2>/dev/null)
  [[ -n $start ]] && print -r -- "$start" > "$c/anim.__einstein__"
  if cmp -s "$c/.einstein.tmp" "$c/pane.__einstein__"; then rm -f "$c/.einstein.tmp"
  else
    mv -f "$c/.einstein.tmp" "$c/pane.__einstein__"
    [[ -r $c/gen.__einstein__ ]] && gen=$(<"$c/gen.__einstein__")
    print -r -- $(( ${gen:-0} + 1 )) > "$c/.einstein.gen.tmp" && mv -f "$c/.einstein.gen.tmp" "$c/gen.__einstein__"
  fi
  [[ -n $start ]] || rm -f "$c/anim.__einstein__"
  [[ -r $c/einstein.row.new ]] || return 0
  if [[ -r $c/einstein.row && $(cut -f1,2 "$c/einstein.row.new") == $(cut -f1,2 "$c/einstein.row") ]]; then rm -f "$c/einstein.row.new"
  else mv -f "$c/einstein.row.new" "$c/einstein.row"; _ops_menu_state "$c" >/dev/null; fi
}

# _ops_einstein_watch <cache>: the EINSTEIN pane and row while the menu is open. Idle, it only tests for the runner's
# live.json once a second (no process); while a run is live it rebuilds every five seconds, and once more when the
# run ends. A run started anywhere (Run now's tab, the schedule, a terminal) shows the same way.
_ops_einstein_watch() {
  local c=$1 live="${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}/einstein/live.json" was=1
  local -i n=0
  sleep 0.5   # stagger first reads; rows are already visible
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  while [[ -d $c ]] && kill -0 $$ 2>/dev/null; do
    if [[ -e $live ]]; then
      (( was == 0 || n % 5 == 0 )) && _ops_einstein_put "$c"
      was=1
    elif (( was )); then _ops_einstein_put "$c"; was=0
    fi
    n+=1; sleep 1
  done
}

# LOAD has its own watch at TOKENS's interval, so an account fetch cannot delay machine readings.
_ops_load_put() {
  local c=$1 gen
  _ops_preview __load__ "$c" > "$c/.load.tmp" 2>&1
  if cmp -s "$c/.load.tmp" "$c/pane.__load__"; then rm -f "$c/.load.tmp"
  else
    mv -f "$c/.load.tmp" "$c/pane.__load__"
    [[ -r $c/gen.__load__ ]] && gen=$(<"$c/gen.__load__")
    print -r -- $(( ${gen:-0} + 1 )) > "$c/.load.gen.tmp" && mv -f "$c/.load.gen.tmp" "$c/gen.__load__"
  fi
  [[ -r $c/load.row.new ]] || return 0
  if [[ -r $c/load.row && $(<"$c/load.row.new") == $(<"$c/load.row") ]]; then rm -f "$c/load.row.new"
  else mv -f "$c/load.row.new" "$c/load.row"; _ops_menu_state "$c" >/dev/null; fi
}

# _ops_load_watch <cache>: keep LOAD's pane and row current every _OPS_TOKENS_POLL seconds until the menu
# closes, a job of its own like _ops_mq_watch. It uses only machine readers, independently of account requests.
_ops_backlog_watch() {
  [[ ${ORBIT_BACKLOG_BUILTIN-1} == 1 ]] || return 0
  local c=$1 sub gen=''
  while [[ -d $c && ! -L $c/backlog ]]; do sleep 0.2; done
  [[ -d $c/backlog ]] || return 0
  node "$OPS_DIR/backlog_view.mjs" subscribe --repo "$ORBIT_MAIN" --cache "$c/backlog" \
    --count-file "$c/backlog.count" --pane-file "$c/pane.__backlog__" >/dev/null 2>&1 </dev/null &
  sub=$!
  while sleep 1 && [[ -d $c ]] && kill -0 $sub 2>/dev/null; do
    if [[ -r $c/backlog/gen && $(<"$c/backlog/gen") != "$gen" ]]; then
      gen=$(<"$c/backlog/gen"); _ops_menu_state "$c" >/dev/null
    fi
  done
  kill $sub 2>/dev/null; wait $sub 2>/dev/null
}

_ops_load_watch() {
  local c=$1
  sleep 0.4   # stagger first reads; rows are already visible
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  _ops_load_put "$c"
  while sleep $_OPS_TOKENS_POLL && [[ -d $c ]] && kill -0 $$ 2>/dev/null; do _ops_load_put "$c"; done
}

# _ops_cache_put <cache> <key>: build one row's pane and publish it whole (fzf never reads half a pane).
_ops_cache_put() { _ops_preview "$2" "$1" > "$1/.$2.tmp" 2>&1; mv -f "$1/.$2.tmp" "$1/pane.$2" 2>/dev/null; }

# Reuse the menu publisher for Aristotle, keeping startup inside the existing process budget.
# Its FIFO is shared with menu updates, so hold the same request lock as those callers.
_ops_aristotle_put() {
  local c=$1 pane_lock
  zmodload zsh/system || return 1
  : >> "$c/.menu.lock" || return 1
  zsystem flock -f pane_lock "$c/.menu.lock" || return 1
  { _ops_state_request "$c" aristotle "${FZF_PREVIEW_COLUMNS:-80}" || return 1
  } always { zsystem flock -u "$pane_lock"; }
}

# MORSE's pane through the same menu publisher as ARISTOTLE's: no Node startup of its own as the menu opens. The
# publisher writes the row too (<cache>/morse.row, ops/morse_row.mjs), so the rows are drawn again once it is there.
_ops_morse_put() {
  local c=$1 pane_lock
  zmodload zsh/system || return 1
  : >> "$c/.menu.lock" || return 1
  zsystem flock -f pane_lock "$c/.menu.lock" || return 1
  { _ops_state_request "$c" morse || return 1
  } always { zsystem flock -u "$pane_lock"; }
  [[ -r $c/morse.row ]] && _ops_menu_state "$c" >/dev/null
  return 0
}

# The Morse console in a right split beside Ops (docs/OPS-MENU.md, "Morse"; design/handoffs/EN-MWLHOZK9WX26). Only in
# an Agent Deck Ops tab (_AGENT_DECK_ROLE=ops, which ops/agents.zsh keeps from the launcher) of a project with
# morse.enabled, in Ghostty, at 100 columns or more: Ops finds its own terminal by its tty, splits it to the right with
# `orbit morse console` (told Ops's tty, so its m comes back here), moves the divider so the console takes about 40%,
# keeps HOME focused and records the console's terminal id, so m and the MORSE row focus it. The unfocused split dims
# through ghostty/config.ghostty's unfocused-split-opacity. Anything missing means no split, and the MORSE row opens
# the console full height instead.
# _OPS_TTY and OPS_MORSE_CELL_WIDTH stand in for the terminal's tty and cell width where there is no terminal (tests).
_ops_morse_split_file() {
  local tty=${_OPS_TTY:-$TTY}
  print -r -- "${OPS_MORSE_SPLIT_DIR:-$HOME/Library/Caches/orbit/decks}/morse-split.${${tty//\//_}#_}"
}
# An AppleScript string literal: backslashes and double quotes escaped.
_ops_as_string() { local s=${1//\\/\\\\}; print -r -- "\"${s//\"/\\\"}\""; }
_ops_morse_split() {
  local tty=${_OPS_TTY:-$TTY} file id cw=${OPS_MORSE_CELL_WIDTH:-} reply amount=0 cmd node_bin
  [[ $_AGENT_DECK_ROLE == ops && -n $ORBIT_MORSE_ENABLED && ${TERM_PROGRAM:l} == ghostty && -n $tty ]] || return 1
  (( ${COLUMNS:-0} >= 100 )) || return 1
  command -v osascript >/dev/null || return 1
  node_bin=$(command -v node) || return 1
  file=$(_ops_morse_split_file)
  # A split this tab already has stays: m focuses it.
  if [[ -r $file ]] && id=$(<$file) && [[ -n $id ]]; then
    [[ $(osascript -e "tell application \"Ghostty\" to return (count of (terminals whose id is $(_ops_as_string "$id")))" 2>/dev/null) == <1-> ]] && return 0
  fi
  # The cell width in pixels (OPS_QUERY_CELL_SIZE in style.sh), so the divider moves by about a tenth of the window.
  if [[ -z $cw && -n $OPS_QUERY_CELL_SIZE && -t 0 && -t 1 ]]; then
    print -rn -- "$OPS_QUERY_CELL_SIZE" > "$tty"
    read -rs -t 0.3 -d t reply < "$tty" && cw=${reply##*;}
  fi
  [[ $cw == <1-> ]] && amount=$(( COLUMNS * cw / 10 ))
  cmd="${(q)node_bin} ${(q)OPS_DIR}/morse.mjs console"
  id=$(osascript -e "tell application \"Ghostty\"
  set opsTerminal to first terminal whose tty is $(_ops_as_string "$tty")
  set consoleTerminal to split opsTerminal direction right with configuration {initial working directory:$(_ops_as_string "${ORBIT_MAIN:-$PWD}"), command:$(_ops_as_string "$cmd"), environment variables:{$(_ops_as_string "ORBIT_MORSE_PEER_TTY=$tty")}}
  if $amount > 0 then perform action $(_ops_as_string "resize_split:right,$amount") on consoleTerminal
  focus opsTerminal
  return id of consoleTerminal
end tell" 2>/dev/null) || return 1
  [[ -n $id ]] || return 1
  mkdir -p -- "${file:h}" && print -r -- "$id" > "$file"
}

# _ops_morse_focus: focus the console's split (m in Ops, and the MORSE row's open); status 1 when there is none, and
# a record of one that has closed is dropped.
_ops_morse_focus() {
  local file id
  file=$(_ops_morse_split_file)
  [[ -r $file ]] && id=$(<$file) && [[ -n $id ]] || return 1
  command -v osascript >/dev/null || return 1
  osascript -e "tell application \"Ghostty\" to focus (first terminal whose id is $(_ops_as_string "$id"))" >/dev/null 2>&1 && return 0
  rm -f -- "$file"
  return 1
}

# Direct interactive Morse calls bypass _ops_run's output pipe. Keep operator settings,
# repairing only the four flags needed by the command and the menu on its return.
_ops_morse_terminal() {
  local morse_tty='' morse_rc=0
  if [[ -t 0 && -t 1 ]]; then
    stty opost onlcr icanon echo 2>/dev/null </dev/tty
    morse_tty=$(stty -g 2>/dev/null </dev/tty)
  fi
  {
    (cd "$ORBIT_MAIN" && "$@")
    morse_rc=$?
  } always {
    [[ -n $morse_tty ]] && stty "$morse_tty" 2>/dev/null </dev/tty
  }
  return $morse_rc
}

# _ops_morse_open [discovery-file]: the console beside Ops when it is there, else here, full height, from the main checkout (as respond is).
_ops_morse_open() {
  local discovery=''
  [[ -n $1 && -f $1 && -r $1 ]] && discovery=$1
  _ops_morse_focus || ORBIT_MORSE_DISCOVERY="$discovery" _ops_morse_terminal node "$OPS_DIR/morse.mjs" console || _ops_morse_failed
}

# _ops_morse_failed: keep a refusal or a transfer status visible before the menu paints over it.
# Wait for a key, as a failed action's toast does. A key already waiting is not the answer.
_ops_morse_failed() {
  local k
  _ops_drain
  print -n -- "  ${OPS_DIM}press any key for the menu${OPS_RESET}"
  read -s -k 1 k
  print
  _ops_drain
}

# _ops_morse_host start|stop: the MORSE row's ctrl-s and ctrl-x (docs/OPS-MENU.md, "Morse"; T-MWRO4WZKCKM5). After a
# one-line confirm in the operator's own terminal, start the host in the background or stop it (workers and the
# journal stay), from the main checkout, as the console and respond run. No answer, or any key but y, does nothing.
_ops_morse_host() {
  local ask
  case $1 in
    start) ask='Start Morse in the background? [y/N] ' ;;
    stop) ask='Stop the Morse host? Workers and the journal stay. [y/N] ' ;;
    *) return 1 ;;
  esac
  if ! read -q -u 0 "?$ask"; then print; return 0; fi
  print
  (cd "$ORBIT_MAIN" && node "$OPS_DIR/morse.mjs" "$1")
}

# _ops_pane_width: the preview's width in columns, FZF_PREVIEW_COLUMNS as fzf gives it in the shared style's
# wide layout: 62% of the width inside the frame, less the pane's left border and gap (measured with fzf
# 0.74.4 through ops_fzf --size wide). With no terminal, zsh's COLUMNS is 0: then a 120-column one.
_ops_pane_width() {
  local cols=${COLUMNS:-0} side
  (( cols > 0 )) || cols=120
  side=$(( (cols - 4) * 62 / 100 ))
  if (( side < 40 )); then print -r -- $(( cols - 4 ))   # the style drops a narrow side pane under the list
  else print -r -- $(( side - 3 )); fi
}

# _ops_list_width: the columns a menu row's text gets, in the same wide layout: the inside of the frame less the
# preview's 62% and the pointer and marker columns, or the whole inside less those two once the preview drops under
# the list (measured with fzf 0.74.4 through ops_fzf --mode menu --size wide). The rows and the footer's key help are
# built to fit it (ops_view.sh rows and keys), so fzf never cuts them with "··". With no terminal: 120 columns.
_ops_list_width() {
  local cols=${COLUMNS:-0} side
  (( cols > 0 )) || cols=120
  side=$(( (cols - 4) * 62 / 100 ))
  if (( side < 40 )); then print -r -- $(( cols - 6 ))
  else print -r -- $(( cols - 4 - side - 2 )); fi
}

# Whole row budget, including optional wordmark/result lines and the shared frame/footer.
_ops_list_height() {
  local lines=${LINES:-0} cols=${COLUMNS:-120} side header=0
  (( lines > 0 )) || { print 0; return; }
  side=$(( (cols - 4) * 62 / 100 ))
  header=$(OPS_LIST_COLUMNS=$(_ops_list_width) sh "$OPS_DIR/ops_view.sh" header | wc -l)
  (( $#_OPS_LAST )) && (( header++ ))
  (( side < 40 )) && lines=$(( (lines - 4) / 2 ))
  print -r -- $(( lines - header - 5 ))
}

# Injected in fixture tests; all source ages use this same millisecond clock.
_ops_now() { local -i now_ms=$(( EPOCHREALTIME * 1000 )); print -r -- "$now_ms"; }

# The local transaction retains BACKLOG's ledger/live/criterion semantics and shares
# them with FOR YOU and the WORKTREES pane. No network work belongs here.
_ops_local_collect() {
  local c=$1 captured=$2
  _backlog_pane "$c" > "$c/pane.__backlog__" 2>&1
  _ops_preview __memory__ "$c" > "$c/pane.__memory__" 2>&1
  _ghostty_tabs --identities > "$c/tabs" 2>/dev/null || rm -f "$c/tabs"
  # Morse's notifications go to this pane's own terminal, so a click lands on Ops; the record of what was sent outlives
  # the cache, so a restart repeats none (ops/for_you.mjs notifyMorse). Only where Morse is on, and only on a terminal.
  local notify_tty='' notify_file=''
  if [[ -n $ORBIT_MORSE_ENABLED && -n $TTY && -w $TTY ]]; then
    notify_tty=$TTY
    notify_file="$HOME/Library/Caches/orbit/morse-notified.${${ORBIT_MAIN//\//_}#_}.json"
    mkdir -p -- "${notify_file:h}"
  fi
  OPS_MORSE_NOTIFY_TTY=$notify_tty OPS_MORSE_NOTIFY_FILE=$notify_file node "$OPS_DIR/for_you.mjs" local "$c" "$captured" "$_OPS_TABS" "$ORBIT_MAIN" || return 1
  _ops_preview __worktrees__ "$c" > "$c/pane.__worktrees__" 2>&1
}

_ops_local_publish() {
  local c=$1 stage=$2 f old=''
  [[ -d $c && -f $stage/sources.json ]] || return 1
  [[ -L $c/local ]] && old=$(readlink "$c/local")
  local publication_lock
  zmodload zsh/system || return 1
  : >> "$c/.menu.lock" || return 1
  zsystem flock -f publication_lock "$c/.menu.lock" || return 1
  { _ops_state_request "$c" local "$stage" || return 1
  } always { zsystem flock -u "$publication_lock"; }
  for f in backlog backlog.count memory.count pane.__backlog__ pane.__memory__ pane.__worktrees__; do
    [[ -L $c/$f ]] || { rm -f "$c/$f"; ln -s "local/$f" "$c/$f"; }
  done
  _ops_menu_state "$c" >/dev/null
  [[ $old == .local-* ]] && rm -rf "$c/$old"
  return 0
}

# The installed-copy refresh (its own fetch: up to two 5 s timeouts, installed-behind.mjs) and the project fetch run
# side by side, and each publishes the rows as it lands: in series, PULL waited for UPDATE's fetch, and both lit
# together 10–20 s after the menu opened (docs/research/ops-latency.md, PULL and UPDATE).
_ops_remote_collect() {
  local c=$1 behind update_pid
  _ops_update_put "$c" & update_pid=$!
  git -C "$ORBIT_MAIN" fetch -q origin "$ORBIT_BASE" 2>/dev/null || { wait $update_pid 2>/dev/null; return 1; }
  behind=$(_ops_menu_state "$c"); _ops_badge "$behind"
  _ops_cache_put "$c" __pull__
  _ops_cache_put "$c" __stranded__
  _ops_menu_state "$c" >/dev/null
  wait $update_pid 2>/dev/null
  return 0
}

# The existing worker owns both schedules. A hung remote request cannot prevent a
# local attempt. A slow local attempt times out; no replacement overlaps it.
_ops_cache_build() {
  local c=$1 k local_pid='' remote_pid='' stage='' now local_at=0 remote_at=0 expired=0 pane_size=''
  export FZF_PREVIEW_COLUMNS=$(_ops_pane_width)
  mkdir -p "$c/tmp" && export TMPDIR=$c/tmp   # temp files go with the cache when the menu stops this job
  { for k in __brainstorm__ __mint__ __terminal__ __refresh__ __yolo__ __diagrams__; do _ops_cache_put "$c" $k; done; _ops_aristotle_put "$c"; _ops_morse_put "$c"; } &   # EINSTEIN: _ops_einstein_watch
  # DRAIN-TRIAL: DRAIN's row and pane are built once as the menu opens, as UNBLOCK's are. PROGRAMS polls its pane every
  # _OPS_CHAIN_POLL seconds; decide after the first real drain whether DRAIN needs a poll too, and at what interval.
  for k in __unblock__ __drain__; do { _ops_cache_put "$c" $k; _ops_menu_state "$c" >/dev/null; } & done   # the rows get their counts
  while [[ -d $c ]] && kill -0 $$ 2>/dev/null; do
    now=$(_ops_now)
    if [[ -n $local_pid ]]; then
      if [[ -f $stage/complete ]] || ! kill -0 "$local_pid" 2>/dev/null || (( now - local_at >= _OPS_LOCAL_TIMEOUT * 1000 )); then
        if [[ ! -f $stage/complete ]]; then
          kill -KILL $(_ops_tree "$local_pid") 2>/dev/null
          node "$OPS_DIR/for_you.mjs" unavailable "$stage" "$now"
          print 'Backlog snapshot unavailable; local collection failed or timed out.' > "$stage/pane.__backlog__"
          print 'Memory snapshot unavailable; local collection failed or timed out.' > "$stage/pane.__memory__"
          print 'Worktree snapshot unavailable; local collection failed or timed out.' > "$stage/pane.__worktrees__"
          rm -f "$stage/memory.count" "$stage/backlog.count" "$stage/backlog/live.json"
        fi
        wait "$local_pid" 2>/dev/null
        _ops_local_publish "$c" "$stage"
        local_pid=''
      fi
    fi
    # Expire even when a collector or a queue watcher cannot finish.
    if (( now - expired >= 1000 )); then
      if [[ -r $c/pane.size && $(<"$c/pane.size") != "$pane_size" ]]; then
        pane_size=$(<"$c/pane.size")
        _ops_menu_state "$c" >/dev/null
      elif [[ -r $c/attention.expires ]] && (( $(<"$c/attention.expires") > 0 && now >= $(<"$c/attention.expires") )); then
        _ops_menu_state "$c" >/dev/null
      fi
      expired=$now
    fi
    if [[ -z $local_pid ]] && (( local_at == 0 || now - local_at >= _OPS_LOCAL_POLL * 1000 )); then
      stage=$(mktemp -d "$c/.local-XXXXXX") || return 1
      local_at=$now
      { _ops_local_collect "$stage" "$local_at" && : > "$stage/complete"; } & local_pid=$!
    fi
    [[ -n $remote_pid ]] && ! kill -0 "$remote_pid" 2>/dev/null && { wait "$remote_pid" 2>/dev/null; remote_pid=''; }
    if [[ -z $remote_pid ]] && (( remote_at == 0 || now - remote_at >= _OPS_RECHECK * 1000 )); then
      remote_at=$now
      _ops_remote_collect "$c" & remote_pid=$!
    fi
    sleep 1 || break
  done
  [[ -n $local_pid ]] && kill -KILL $(_ops_tree "$local_pid") 2>/dev/null
  [[ -n $remote_pid ]] && kill -KILL $(_ops_tree "$remote_pid") 2>/dev/null
  return 0
}

# _ops_update_cached <cache>: the UPDATE row from the installed-copy check's 15-minute cache (installed-behind.mjs,
# cachedOnly: the filesystem alone, no git and no network), so the menu opens with the row the last check found;
# the builder's _ops_update_put refreshes it afterwards. A cold cache reads unknown, which hides the row.
_ops_update_cached() {
  node "$OPS_DIR/../plugin/lib/installed.mjs" behind --cached > "$1/.update.tmp" 2>/dev/null && mv -f "$1/.update.tmp" "$1/update.row"
  return 0
}

# Only the background builder calls the shared refresher; menu rendering reads this local row file.
_ops_update_put() {
  local c=$1
  node "$OPS_DIR/../plugin/lib/installed.mjs" behind > "$c/.update.tmp"
  mv -f "$c/.update.tmp" "$c/update.row"
  _ops_cache_put "$c" __update__
  _ops_cache_put "$c" __rollback__
  _ops_menu_state "$c" >/dev/null
}

# _ops_rollback: ROLL BACK Orbit. The version is the cached check's (installed.mjs behind --cached, its fourth
# field); only a typed y runs orbit update --to it.
_ops_rollback() {
  local behind blocked checked previous
  read -r behind blocked checked previous <<< "$(node "$OPS_DIR/../plugin/lib/installed.mjs" behind --cached)"
  if [[ $previous != <->.<->.<->-<-> ]]; then
    print "No earlier eligible version is known yet: open Ops again once the update check has run."
    ops_result 'no version'; return 1
  fi
  print "Roll the installed Orbit back to version $previous, the eligible version before the one it runs."
  print "This runs orbit update --to $previous; the next UPDATE moves it forward again.\n"
  print -n "Roll back to $previous? [y/N] "
  read -q || { print; ops_result cancelled; return 0; }
  print
  "$ORBIT_HOME/bin/orbit" update --to "$previous"
}

# _yolo_badge [cache]: " · 🔥 YOLO · <ceiling>" while yolo is on for this repository (orbit yolo status, or the
# cache's yolo.row), else nothing.
_yolo_badge() {
  local s
  if [[ -n $1 && -r $1/yolo.row ]]; then s=$(<"$1/yolo.row")
  else s=$(node "$ORBIT_HOME/lib/yolo.mjs" status "$ORBIT_MAIN" 2>/dev/null) || return 0; fi
  [[ $s == on\ * ]] && print -rn -- " · 🔥 YOLO · ${${s##*up to }%)}"
  return 0
}

# _ops_yolo_put <cache>: YOLO's row state (orbit yolo status, one line). The row always shows, "not allowed here"
# where the repository does not allow yolo.
_ops_yolo_put() {
  node "$ORBIT_HOME/lib/yolo.mjs" status "$ORBIT_MAIN" > "$1/yolo.row" 2>/dev/null || print off > "$1/yolo.row"
  return 0
}

# _ops_yolo: YOLO. Switch yolo off at once; switch it on only on a typed y, after its rules are shown.
_ops_yolo() {
  local s; s=$(node "$ORBIT_HOME/lib/yolo.mjs" status "$ORBIT_MAIN") || return 1
  case $s in
    on\ *) "$ORBIT_HOME/bin/orbit" yolo off "$ORBIT_MAIN" && ops_result 'yolo off' ;;
    off\ *)
      print "Yolo for ${ORBIT_MAIN/#$HOME/~}: $s."
      print "Agents Orbit starts here then work without permission prompts or approval questions, and may"
      print "push, open pull requests and merge under the yolo rules. Hooks, git guards and the repository's"
      print "rules still hold. YOLO again switches it off.\n"
      print -n "Switch yolo on? [y/N] "
      read -q || { print; ops_result cancelled; return 0; }
      print
      "$ORBIT_HOME/bin/orbit" yolo on "$ORBIT_MAIN" && ops_result 'yolo on' ;;
    *) print -r -- "yolo: $s"
       print "The repository must allow it first: add \"yolo\": { \"migrations\": \"none\" } (or additive,"
       print "destructive-staging) to .orbit/config.json through a pull request (docs/CONFIG.md)."
       ops_result 'not allowed'; return 1 ;;
  esac
}

# _ops_cache_start: a fresh cache folder, the rows from the local refs (so the menu opens at once), and
# the builder in the background. _ops_cache_stop ends the builder and its children and removes the folder.
_ops_cache_start() {
  _ops_cache_stop
  local -x CHAIN_REPO_ROOT=$ORBIT_MAIN CHAIN_PROGRAMS_DIR=${CHAIN_PROGRAMS_DIR:-$ORBIT_MAIN/.orbit/programs} OPS_MENU_PARENT=$$
  typeset -g _OPS_CACHE; _OPS_CACHE=$(mktemp -d "${TMPDIR:-/tmp}/ops-cache.XXXXXX") || return 1
  _ops_capabilities > "$_OPS_CACHE/unavailable"
  _ops_yolo_put "$_OPS_CACHE"
  _ops_update_cached "$_OPS_CACHE"   # the UPDATE row from the cache, before any fetch
  print -r -- $EPOCHSECONDS > "$_OPS_CACHE/started"
  print -r -- "$ORBIT_BASE" > "$_OPS_CACHE/base"
  print -r -- "${ORBIT_PROJECT:-${ORBIT_MAIN:t}}" > "$_OPS_CACHE/project"
  {
    OPS_LIST_COLUMNS=$(_ops_list_width) sh "$OPS_DIR/ops_view.sh" header
    if (( $#_OPS_LAST )); then sh "$OPS_DIR/ops_view.sh" last "${_OPS_LAST[@]}"; fi
  } > "$_OPS_CACHE/header"
  mkfifo "$_OPS_CACHE/state.in" "$_OPS_CACHE/state.out" || return 1
  typeset -g _OPS_STATE_IN _OPS_STATE_OUT
  exec {_OPS_STATE_IN}<>"$_OPS_CACHE/state.in"
  exec {_OPS_STATE_OUT}<>"$_OPS_CACHE/state.out"
  node "$OPS_DIR/menu_state.mjs" "$_OPS_CACHE" --serve <&$_OPS_STATE_IN >&$_OPS_STATE_OUT 2>/dev/null &!
  typeset -g _OPS_STATER=$!
  _ops_badge "$(_ops_menu_state "$_OPS_CACHE")"
  cp "$_OPS_CACHE/menu.gen" "$_OPS_CACHE/menu.seen"
  _ops_cache_build "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_BUILDER=$!
  _ops_chain_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_CHAINER=$!
  _ops_mq_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_MQER=$!
  _ops_tokens_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_TOKENER=$!
  _ops_load_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_LOADER=$!
  _ops_einstein_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_EINSTEINER=$!
  _ops_backlog_watch "$_OPS_CACHE" >/dev/null 2>&1 </dev/null &!
  typeset -g _OPS_BACKLOGGER=$!
}

_ops_tree() { local p; print -r -- "$1"; for p in $(pgrep -P "$1" 2>/dev/null); do _ops_tree "$p"; done; }

# _ops_stop_tree <pid>: end a background job and every process under it. The tree is listed with pgrep, one call per
# process, and a child forked after its parent was listed would survive a kill of the list: the builder forks one every
# second and its collectors fork one per step, so on a slow runner a survivor kept writing the folder being removed
# (RS-MVPW6JO1HOOD's CI, tests/ops-ui.test.mjs "closing the menu stops the re-checks"). So the tree is frozen first
# (SIGSTOP: a stopped process forks nothing), listed again until no new member appears, then ended with the same
# SIGTERM as before, delivered as each member continues. Nothing here is a job of the calling shell (&!), so no
# notification is printed.
_ops_stop_tree() {
  local -a pids seen new
  local -i i
  pids=( ${=$(_ops_tree "$1")} )
  kill -STOP $pids 2>/dev/null
  for i in {1..5}; do
    seen=( ${=$(_ops_tree "$1")} )
    new=( ${seen:|pids} )
    (( $#new )) || break
    kill -STOP $new 2>/dev/null
    pids+=( $new )
  done
  kill -TERM $pids 2>/dev/null
  kill -CONT $pids 2>/dev/null
  return 0
}

_ops_cache_stop() {
  local job
  for job in $_OPS_BUILDER $_OPS_CHAINER $_OPS_MQER $_OPS_TOKENER $_OPS_LOADER $_OPS_EINSTEINER $_OPS_BACKLOGGER $_OPS_STATER; do _ops_stop_tree "$job"; done
  # kill only signals: a watch's last write can land while rm walks the folder ("Directory not empty"), so retry
  local -i i
  if [[ -n $_OPS_CACHE && -d $_OPS_CACHE ]]; then
    for i in {1..10}; do rm -rf "$_OPS_CACHE" 2>/dev/null && [[ ! -d $_OPS_CACHE ]] && break; sleep 0.05; done
  fi
  [[ -n $_OPS_STATE_IN ]] && exec {_OPS_STATE_IN}>&-
  [[ -n $_OPS_STATE_OUT ]] && exec {_OPS_STATE_OUT}>&-
  typeset -g _OPS_STATER='' _OPS_STATE_IN='' _OPS_STATE_OUT=''
  typeset -g _OPS_BUILDER='' _OPS_CHAINER='' _OPS_MQER='' _OPS_TOKENER='' _OPS_LOADER='' _OPS_EINSTEINER='' _OPS_BACKLOGGER='' _OPS_CACHE=''
  return 0
}

# ── Running an action: the activity log, the completion toast ──
_ops_log_path() { print -r -- "${OPS_ACTIVITY_LOG:-$HOME/.cache/ops/activity.log}"; }

# _ops_run <label> <command...>: run one menu action with its output (stdout and stderr) also appended
# to the activity log with project/action identities (activity.mjs groups the records), then the completion toast. Pickers inside the action still work: fzf draws on
# /dev/tty, and prompts read the terminal. The result comes from ops_result (progress.sh). The seconds
# are measured once, on the real clock and cut down to whole seconds: two whole EPOCHSECONDS readings
# made a near-instant action that crossed a second boundary read 1s. The terminal's settings are saved
# before the action and put back after it: a child that leaves output post-processing off (claude --bg's
# raw mode) made every later line start where the last one ended. No terminal (CI): nothing to save.
# On a terminal the action's output opens with a dim rule naming it and the time (ops_view.sh rule), and
# activity.mjs record shows each line behind a per-second timestamp gutter, plain child output dim and lines
# that style themselves as they are; the log keeps the raw lines. Piped (tests, CI), the output is unchanged.
# The toast's arguments and the time it finished stay in _OPS_LAST for the header's result line.
_ops_run() {
  local label=$1 t0=$EPOCHREALTIME log res rc result outcome='' action project main tty; shift
  local -i secs
  local -a results
  log=$(_ops_log_path); mkdir -p "${log:h}" || return 1
  res=$(mktemp "${TMPDIR:-/tmp}/ops-result.XXXXXX") || return 1
  action="${res:t}.$$"
  project=${ORBIT_PROJECT//$'\t'/ }; main=${ORBIT_MAIN//$'\t'/ }
  print -r -- "▶"$'\t'"$(strftime '%Y-%m-%d %H:%M:%S' ${t0%.*})"$'\t'"$label"$'\t'"$action"$'\t'"$project"$'\t'"$main" | node "$OPS_DIR/activity.mjs" append "$log" || { rm -f "$res"; return 1; }
  tty=$({ stty -g </dev/tty } 2>/dev/null) || tty=''
  [[ -t 1 ]] && sh "$OPS_DIR/ops_view.sh" rule "$label" "$(strftime '%H:%M:%S' ${t0%.*})" "${COLUMNS:-80}"
  { export OPS_RESULT_FILE=$res; "$@" } 2>&1 | node "$OPS_DIR/activity.mjs" record "$log" "$action"
  results=("${pipestatus[@]}"); rc=${results[1]}
  [[ -n $tty ]] && { stty "$tty" </dev/tty } 2>/dev/null
  (( rc == 0 && results[2] != 0 )) && rc=${results[2]}
  secs=$(( EPOCHREALTIME - t0 ))   # an integer: the fraction is cut, never rounded up
  result=$(<"$res"); rm -f "$res"
  if [[ $result == *$'\t'* ]]; then outcome=${result%%$'\t'*}; result=${result#*$'\t'}; fi
  print -r -- "■"$'\t'"$(strftime '%Y-%m-%d %H:%M:%S' $EPOCHSECONDS)"$'\t'"$label"$'\t'"$rc"$'\t'"$secs"$'\t'"$result"$'\t'"$outcome"$'\t'"$action"$'\t'"$project"$'\t'"$main" | node "$OPS_DIR/activity.mjs" append "$log" rotate || rc=1
  if [[ $result != viewed || $rc != 0 ]]; then
    typeset -ga _OPS_LAST; _OPS_LAST=("$label" "$rc" "$secs" "$result" "$outcome" "$(strftime '%H:%M' $EPOCHSECONDS)")
    _ops_toast "$label" "$rc" "$secs" "$result" "$outcome"
  fi
  return "$rc"
}

# _ops_toast <label> <rc> <seconds> [result] [outcome]: the completion toast. Success, a cancelled pick and
# not-performed return at once: the menu's header repeats the line. A failure shows FAILED with the exit
# code and waits for a key, so its output stays readable.
_ops_toast() {
  local k
  ORBIT_BASE=$ORBIT_BASE sh "$OPS_DIR/ops_view.sh" toast "$@"
  if (( $2 != 0 )) || [[ $5 == failed ]]; then
    print -n -- "  ${OPS_DIM}press any key for the menu${OPS_RESET}"
    read -s -k 1 k
    print
  fi
  _ops_drain
}

# _ops_drain: discard every key still waiting on the terminal. read -k1 takes one byte, and an arrow
# key is three (ESC [ D): without this the rest reached the menu as stray input.
_ops_drain() { local k; while read -s -t 0 -k 1 k 2>/dev/null; do :; done; return 0; }

# _ops_terminal: the TERMINAL row (and esc): leave the menu for this pane's shell. Nothing is cleared,
# so the scrollback keeps every action's output; the activity log keeps it too.
_ops_terminal() {
  ops_prompt "%F{8}Ops menu closed: this is the Ops pane's shell, its scrollback intact.%f"
  ops_prompt "%F{8}Type %F{green}ops%F{8} to come back, %F{green}a%F{8} in the menu for every action's output.%f"
}

# _ops_pretype <cache>: after the menu's fzf, the row p picked (<cache>/pretype.pick, written by ops/pretype.mjs pick):
# its command goes on the next prompt with print -z, to read, edit and submit. Nothing runs and nothing reaches the
# shell history. Returns 1 when p picked nothing, or the row has no command now.
_ops_pretype() {
  local pick=$1/pretype.pick cmd
  [[ -s $pick ]] || return 1
  cmd=$(node "$OPS_DIR/pretype.mjs" row "$1" "$(<"$pick")") || { rm -f "$pick"; return 1; }
  rm -f "$pick"
  print -z -- "$cmd"
}

_ops_activity() {
  local draw="node ${(q)OPS_DIR}/activity.mjs" log=$(_ops_log_path)
  local rows="$draw rows ${(q)log}"
  if [[ ! -t 1 && $OPS_ASSUME_TTY != 1 ]] || ! command -v fzf >/dev/null; then
    eval "$rows ${(q)ORBIT_MAIN}" | cut -f2-; return
  fi
  # Detach the streaming producer from terminal modes; keep its diagnostics visible.
  { eval "$rows ${(q)ORBIT_MAIN}" </dev/null 2> >(cat >&2) | ops_fzf --title 'activity · current project (a: all, p: project)' --size wide \
    --keys='a all projects,p this project,ctrl-r all refresh,esc q enter back' --mode view \
    --preview="$draw detail ${(q)log} {1}" -- --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 \
    --bind="a:reload-sync($rows),p:reload-sync($rows ${(q)ORBIT_MAIN}),ctrl-r:reload-sync($rows)" \
    --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# ── The actions ──
_ops_pull_checkout() {
  local main=$1 state branch
  branch=$(git -C "$main" symbolic-ref --quiet --short HEAD) || { print -u2 "pull refused: detached HEAD"; ops_result "not pulled: not on $ORBIT_BASE"; return 1; }
  [[ $branch == "$ORBIT_BASE" ]] || { print -u2 "pull refused: checkout is not on $ORBIT_BASE"; ops_result "not pulled: not on $ORBIT_BASE"; return 1; }
  state=$(git -C "$main" status --porcelain) || return 1
  if [[ -n $state ]]; then
    print -P "${OPS_FAIL}main checkout has local changes; not pulling${OPS_RESET}"; git -C "$main" status -sb
    ops_result 'not pulled: local changes'; return 1
  fi
  return 0
}

# _ops_pull: PULL <base>. Fast-forward only, and only a clean checkout with no local commits.
_ops_pull() {
  local main=$ORBIT_MAIN frozen
  local freeze_mode=press
  [[ ${1:-} == --automatic ]] && freeze_mode=automatic
  # The first line names the block (or the unreadable state), so the result says why, not only that.
  frozen=$(node "$ORBIT_HOME/ops/freeze.mjs" check --scope pull --project "$main" --mode "$freeze_mode" 2>&1) ||
    { print -u2 -r -- "$frozen"; ops_result "not pulled: ${frozen%%$'\n'*}"; return 1; }
  [[ -n $frozen ]] && print -u2 -r -- "$frozen"
  ops_phase 1 3 'checking the main checkout'
  _ops_pull_checkout "$main" || return 1
  _index_lock_ok "$main" || { ops_result 'not pulled: the git index is locked'; return 1; }
  print "  clean, no git lock"
  ops_phase 2 3 "fetching origin/$ORBIT_BASE"
  ops_spin "git fetch origin $ORBIT_BASE" git -C "$main" fetch -q origin "$ORBIT_BASE" || { ops_result 'fetch failed'; return 1; }
  # Fetch only moves tracking refs. Serialize the checkout checks and merge with dispatch and BATCH.
  ops_phase 3 3 'waiting to fast-forward the main checkout'
  ops_result 'not pulled: launch lock or checkout check failed'
  node "$ORBIT_HOME/plugin/lib/launch-lock.mjs" "${CHAIN_RUNS_DIR:-$main/.orbit/chain}" -- \
    zsh -f -c 'source "$1/agents.zsh"; ORBIT_MAIN=$2 ORBIT_BASE=$3 _ops_pull_locked' \
    ops-pull "$OPS_DIR" "$main" "$ORBIT_BASE" || return 1
  _ops_badge 0
}

# Only called under launch.lock: the checkout may have changed while PULL waited for another launcher.
_ops_pull_locked() {
  local main=$ORBIT_MAIN behind ahead
  _ops_pull_checkout "$main" || return 1
  _index_lock_ok "$main" || { ops_result 'not pulled: the git index is locked'; return 1; }
  behind=$(git -C "$main" rev-list --count HEAD..origin/$ORBIT_BASE) || return 1
  ahead=$(git -C "$main" rev-list --count origin/$ORBIT_BASE..HEAD) || return 1
  if (( ahead > 0 )); then
    print -P "${OPS_FAIL}$ORBIT_BASE has $ahead local commit(s) not on origin/$ORBIT_BASE: it cannot fast-forward.${OPS_RESET}"
    print "Move them to a branch (a PR-only $ORBIT_BASE never takes a direct push), then reset $ORBIT_BASE to origin/$ORBIT_BASE."
    ops_result "not pulled: $ahead local commit(s)"; return 1
  fi
  if (( behind == 0 )); then print "  already up to date"; ops_result 'already up to date'; return 0; fi
  ops_spin "git merge --ff-only origin/$ORBIT_BASE" git -C "$main" merge --ff-only origin/$ORBIT_BASE || { ops_result 'fast-forward failed'; return 1; }
  ops_result "pulled $behind commit(s)"
}

# _ops_refresh: REFRESH. The picker and apply are the project's refresh command; this row only calls it.
_ops_refresh() {
  local freeze_mode=press
  [[ ${1:-} == --automatic ]] && freeze_mode=automatic
  node "$ORBIT_HOME/ops/freeze.mjs" check --scope refresh --project "$ORBIT_MAIN" --mode "$freeze_mode" || return 1
  _orbit_has refresh || { print -P "${OPS_WARN}the project's Orbit config names no refresh command${OPS_RESET}"; ops_result 'no refresh command'; return 1; }
  _orbit_cmd refresh
}

# _ops_mq_view [--plain]: MERGE QUEUE's enter: the status full screen at the terminal's width, redrawn every
# _OPS_MQ_POLL seconds by fzf's every() until esc. A viewer like WORKTREES: it reads only, and returns straight
# to the menu. With no terminal or no fzf (or --plain) it prints the status once.
_ops_mq_view() {
  _orbit_has merge_status || { print -u2 "the project's Orbit config names no mergeStatus command"; return 1; }
  if [[ $1 == --plain || ! -t 1 ]] || ! command -v fzf >/dev/null; then _ops_mq_status; return; fi
  # _ops_mq_status spelled out, so fzf's redraw runs the command alone and never sources agents.zsh
  local draw="cd ${(q)ORBIT_MAIN} && ORBIT_STATE_DIR=${(q)${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}} $ORBIT_CMD_MERGE_STATUS --pane --width=$(( ${COLUMNS:-120} - 6 ))"
  # Detach the streaming producer from terminal modes; keep its diagnostics visible.
  # reload-sync publishes only at EOF; another tick would cancel a slow producer.
  # Arm the timer after each load, and suspend it until the next load completes.
  { eval "$draw" </dev/null 2> >(cat >&2) |   # braced like _wt_view's: esc must not end ops
    ops_fzf --title 'merge queue' --mode view --keys='esc q enter or ← back' -- \
        --no-sort --bind="start:unbind(every($_OPS_MQ_POLL))" --bind="load:rebind(every($_OPS_MQ_POLL))" \
        --bind="every($_OPS_MQ_POLL):unbind(every($_OPS_MQ_POLL))+reload-sync($draw)" \
        --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# ARISTOTLE uses the seedling's tab opener; the command owns qualification, voice and the restricted host.
_ops_aristotle() {
  local agent cmd title='🧠 Aristotle'
  agent=$(printf '%s\t%s\n' claude 'Open teaching session with Claude' codex 'Open teaching session with Codex' |
    ops_fzf --title Aristotle --prompt agent --header='Open a teaching session in a new tab' --keys='enter open,esc cancel' -- \
      --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
  [[ $agent == (claude|codex) ]] || { ops_result cancelled; return 0; }
  cmd="${(q)ORBIT_HOME}/bin/orbit aristotle"
  [[ $agent == codex ]] && cmd+=' --codex'
  _agent_tab "$agent" "$ORBIT_MAIN" "$title" "$cmd" || return 1
  ops_result "Aristotle opened with $agent in a new tab"
}

# _ops_tokens_view [--plain]: TOKENS's enter: the pane full screen at the terminal's width with its description
# (--about), redrawn every _OPS_TOKENS_POLL seconds until esc. A viewer like MERGE QUEUE's: it reads only, and returns
# straight to the menu. With no terminal or no fzf (or --plain) it prints the pane once.
_ops_tokens_view() {
  local draw="node ${(q)OPS_DIR}/tokens.mjs --pane --about --width=$(( ${COLUMNS:-120} - 6 ))"
  if [[ $1 == --plain || ! -t 1 ]] || ! command -v fzf >/dev/null; then eval "$draw"; return; fi
  # Detach the streaming producer from terminal modes; keep its diagnostics visible.
  # As in MERGE QUEUE, only a completed load may rearm the refresh timer.
  { eval "$draw" </dev/null 2> >(cat >&2) |   # braced like _wt_view's: esc must not end ops
    ops_fzf --title 'tokens' --mode view --keys='esc q enter or ← back' -- \
        --no-sort --bind="start:unbind(every($_OPS_TOKENS_POLL))" --bind="load:rebind(every($_OPS_TOKENS_POLL))" \
        --bind="every($_OPS_TOKENS_POLL):unbind(every($_OPS_TOKENS_POLL))+reload-sync($draw)" \
        --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# LOAD Enter opens the same readings full screen. s salvages CPU: load.mjs salvage --ask lists the processes burning
# CPU in deleted folders (or says there are none, naming the busiest live ones) and ends them only on a typed yes.
_ops_load_view() {
  local draw="CHAIN_REPO_ROOT=${(q)ORBIT_MAIN} node ${(q)OPS_DIR}/load.mjs --pane --view --width=$(( ${COLUMNS:-0} > 6 ? COLUMNS - 6 : 114 ))"
  local salvage="node ${(q)OPS_DIR}/load.mjs salvage --ask"
  if [[ $1 == --plain || ! -t 1 ]] || ! command -v fzf >/dev/null; then eval "$draw"; return; fi
  # Detach the streaming producer from terminal modes; keep its diagnostics visible.
  # Serialize salvage too: a previous load completing during execute could rearm
  # the timer underneath its post-salvage reload. Escape stays available while loading.
  { eval "$draw" </dev/null 2> >(cat >&2) |   # braced like _wt_view's: esc must not end ops
    ops_fzf --title 'load' --mode view --keys='s salvage CPU after refresh · esc q enter or ← back' -- \
        --no-sort --bind="start:unbind(every($_OPS_TOKENS_POLL))+unbind(s)" --bind="load:rebind(every($_OPS_TOKENS_POLL))+rebind(s)" \
        --bind="every($_OPS_TOKENS_POLL):unbind(every($_OPS_TOKENS_POLL))+unbind(s)+reload-sync($draw)" \
        --bind="s:unbind(every($_OPS_TOKENS_POLL))+unbind(s)+execute($salvage)+reload-sync($draw)" \
        --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# Explicit choices: focus/preview and Back never change host power state.
_ops_keep_awake() {
  local choice draw="node ${(q)OPS_DIR}/keep_awake_view.mjs"
  if [[ $1 == on || $1 == off ]]; then
    node "$OPS_DIR/keep_awake.mjs" "$1" --text
    return $?
  fi
  if [[ ! -t 1 ]] || ! command -v fzf >/dev/null; then eval "$draw"; return; fi
  choice=$(print -rl -- $'back\tBack to Ops' $'on\tOn — prevent idle system sleep' $'off\tOff — release Orbit assertion' |
    ops_fzf --title 'keep awake' --mode menu --preview="$draw" --keys='enter apply choice,esc back' -- \
      --delimiter=$'\t' --with-nth=2.. --no-sort) || return 0
  choice=${choice%%$'\t'*}
  case $choice in on|off) _ops_run 'KEEP AWAKE' node "$OPS_DIR/keep_awake.mjs" "$choice" --text ;; esac
}

# UNBLOCK: Enter reads the ranked queue; only u cuts a worktree and opens a session.
_ops_unblock_view() {
  [[ -n $ORBIT_BACKLOG_CLI ]] || { print -u2 "unavailable: configure backlog (docs/CONFIG.md)"; return 1; }
  local draw="node ${(q)OPS_DIR}/unblock_view.mjs --repo ${(q)ORBIT_MAIN}"
  local dry="$draw --root ${(q)ORBIT_WT} --dry-run" src="source ${(q)OPS_DIR}/agents.zsh"
  if [[ $1 == --plain || ( ! -t 1 && $OPS_ASSUME_TTY != 1 ) ]] || ! command -v fzf >/dev/null; then eval "$draw"; return; fi
  # Detach the streaming producer from terminal modes; keep its diagnostics visible.
  { eval "$draw" </dev/null 2> >(cat >&2) | ops_fzf --title 'unblock' --mode view --keys='u start /unblock,n dry run,ctrl-r queue refresh,esc back' -- \
      --no-sort --bind="u:execute($src; _backlog_unblock)" \
      --bind="n:reload-sync($dry)" --bind="ctrl-r:reload-sync($draw)" \
      --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# ── DRAIN: an initiative, unattended (docs/OPS-MENU.md; docs/DRAIN.md; ops/drain_view.mjs) ──
# The drain list, each drain's detail beside it. Enter on a stalled drain resumes it, on an ended one opens its
# report; on a running one the detail is the view. n starts a new drain, s writes STOP, c runs the check, R opens the
# report, o the state folder. Starting, resuming and STOP each ask first; nothing else here writes.
_ops_drain_cmd() { print -r -- "node ${(q)OPS_DIR}/drain_view.mjs --repo ${(q)ORBIT_MAIN}"; }
_ops_drain_dir() { print -r -- "${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}/drain/${1:l}"; }

# DIAGRAMS (docs/DIAGRAMS.md): the project's diagrams with their last check. Enter renders one with the project's
# command and opens it in the browser; c checks every diagram now (model-free). Both run `orbit diagrams`.
_ops_diagrams_view() {
  [[ -n $ORBIT_DIAGRAMS ]] || { print -u2 "unavailable: configure diagrams (docs/CONFIG.md)"; return 1; }
  local cmd="node ${(q)OPS_DIR}/diagrams.mjs" out key id
  if [[ $1 == --plain || ( ! -t 1 && $OPS_ASSUME_TTY != 1 ) ]] || ! command -v fzf >/dev/null; then eval "$cmd list"; return; fi
  while true; do
    out=$(eval "$cmd rows" </dev/null 2> >(cat >&2) | ops_fzf --title 'diagrams: architecture, checked against the code' --mode view \
      --keys='enter open in browser,c check now,esc back' \
      --preview="cat ${(q)${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}/diagrams/status.txt} 2>/dev/null || print 'Not checked yet: c checks now.'" -- \
      --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 --expect=c \
      --bind='q:abort,left:abort') || return 0
    key=${out%%$'\n'*} id=''
    [[ $out == *$'\n'* ]] && id=${${out#*$'\n'}%%$'\t'*}
    if [[ $key == c ]]; then eval "$cmd check"; print "\n(press enter)"; read -r _; continue; fi
    [[ -n $id ]] || return 0
    eval "$cmd open ${(q)id}" || { print "\n(press enter)"; read -r _; }
  done
}

_ops_drain_view() {
  [[ -n $ORBIT_BACKLOG_CLI ]] || { print -u2 "unavailable: configure backlog (docs/CONFIG.md)"; return 1; }
  local view=$(_ops_drain_cmd) out key id state
  if [[ $1 == --plain || ( ! -t 1 && $OPS_ASSUME_TTY != 1 ) ]] || ! command -v fzf >/dev/null; then eval "$view rows"; return; fi
  while true; do
    out=$(eval "$view rows" </dev/null 2> >(cat >&2) | ops_fzf --title 'drain: an initiative, unattended' --mode view --size wide \
      --keys='enter open,n new drain,s STOP,c check,R report,o state folder,esc back' \
      --preview="$view detail {1}" -- \
      --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 --expect=n,s,c,R,o \
      --bind='every(5):refresh-preview' --bind='q:abort,left:abort') || return 0
    key=${out%%$'\n'*} id=''
    [[ $out == *$'\n'* ]] && id=${${out#*$'\n'}%%$'\t'*}
    if [[ $key == n || $id == __new__ ]]; then _ops_drain_new; continue; fi
    [[ -n $id ]] || return 0
    case $key in
      s) _ops_drain_stop "$id" ;;
      c) _ops_drain_check "$id" ;;
      R) _ops_drain_report "$id" ;;
      o) ${=ORBIT_OPENER:-open} "$(_ops_drain_dir "$id")" ;;
      *) state=$(eval "$view state ${(q)id}" 2>/dev/null)
         case $state in
           stalled) _ops_drain_resume "$id" ;;
           complete|'needs you') _ops_drain_report "$id" ;;
         esac ;;
    esac
  done
}

# New drain: pick an initiative (its preview is `orbit drain <id> --check`, which launches nothing), set the limits,
# confirm, start. The grant's worker ceiling is the default and the most the prompt accepts.
_ops_drain_new() {
  local view=$(_ops_drain_cmd) id ceiling workers provider=claude budget='' hours='' hard='' answer
  local check="cd ${(q)ORBIT_MAIN} && ${(q)ORBIT_HOME}/bin/orbit drain {1} --check"
  ceiling=$(eval "$view grant" 2>/dev/null) || {
    print -P "${OPS_WARN}No drain grant:${OPS_RESET} the project's Orbit config names none (drain.grant, docs/DRAIN.md). A drain needs your recorded grant."
    ops_result 'not started: no grant'; return 0; }
  id=$(eval "$view initiatives" </dev/null | ops_fzf --title 'drain: new · pick an initiative' --prompt initiative --size wide \
    --keys='enter choose,esc back' --preview="$view initiative {1}; $check" -- \
    --delimiter=$'\t' --with-nth=2.. --no-sort | cut -f1) || return 0
  [[ -n $id ]] || return 0
  workers=$ceiling
  _ops_vared "workers, at most $ceiling [$ceiling]: " && [[ $REPLY == <1-> ]] && (( REPLY <= ceiling )) && workers=$REPLY
  _ops_vared "provider, claude codex or mirror [claude]: " && [[ $REPLY == (claude|codex|mirror) ]] && provider=$REPLY
  _ops_vared "budget in USD, warns when reached [none]: " && [[ $REPLY == <->(|.<->) ]] && budget=$REPLY
  _ops_vared "wall-clock hours, warns when reached [none]: " && [[ $REPLY == <->(|.<->) ]] && hours=$REPLY
  if [[ -n $budget$hours ]]; then
    read -q "answer?hard: a limit stops launches, as STOP does? y/n [n] " && hard=--hard; print
  fi
  print -P "\n${OPS_BOLD}start drain $id${OPS_RESET} · $workers worker(s) · $provider · budget ${budget:-none} · hours ${hours:-none}${hard:+ · hard}"
  print "It runs until nothing in scope is left; s in DRAIN stops it."
  read -q "answer?start? › y start · n back " || { print; ops_result cancelled; return 0; }
  print
  _ops_drain_launch "$id" --workers "$workers" --provider "$provider" ${budget:+--budget-usd} $budget ${hours:+--wall-clock-hours} $hours $hard
}

# A stalled drain's loop is gone with no end written: the same command picks up its state folder (docs/DRAIN.md).
_ops_drain_resume() {
  local id=$1 meta args answer
  meta=$(_ops_drain_dir "$id")/drain.json
  # Its recorded limits, so a resume runs on the terms it started with.
  args=$(node -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).limits??{};
    const a=["--workers",l.workers??2,"--provider",l.provider??"claude"];
    if(l.budget_usd!=null)a.push("--budget-usd",l.budget_usd); if(l.wall_clock_hours!=null)a.push("--wall-clock-hours",l.wall_clock_hours);
    if(l.hard)a.push("--hard"); console.log(a.join(" "))' "$meta" 2>/dev/null) || args=''
  print -P "${OPS_BOLD}resume drain ${id:l}${OPS_RESET}: its loop is gone and it never ended. ${args:+(${args})}"
  read -q "answer?resume? › y resume · n back " || { print; ops_result cancelled; return 0; }
  print
  _ops_drain_launch "$id" ${=args}
}

# DRAIN-TRIAL: where the loop lives. It runs in its own Ghostty tab, so its progress lines are there to read and
# closing the tab ends the loop (the drain then reads stalled, and enter resumes it). A detached process would
# outlive the tab and the Ops session; decide after the first real drain which the operator wants.
_ops_drain_launch() {
  local id=${1:u}; shift
  local cmd="cd ${(q)ORBIT_MAIN} && ${(q)ORBIT_HOME}/bin/orbit drain ${(q)id} ${(j: :)${(q)@}}"
  _agent_tab ops "$ORBIT_MAIN" "🌪️ drain ${id:l}" "$cmd" &&
    print -P "${OPS_WARN}🌪️ drain ${id:l} started in a new tab${OPS_RESET}: DRAIN in Ops shows it" &&
    ops_result "drain ${id:l} started"
}

_ops_drain_stop() {
  local id=$1 answer
  print -P "${OPS_BOLD}STOP drain ${id:l}${OPS_RESET}: no new launches. Live runs finish on their own; the loop then writes its report."
  print "Resume later by starting the same drain again: its state folder is kept."
  read -q "answer?stop drain ${id:l}? › y stop · n keep running " || { print; ops_result cancelled; return 0; }
  print
  _ops_run "STOP drain ${id:l}" node "$OPS_DIR/drain_view.mjs" --repo "$ORBIT_MAIN" stop "$id"
}

_ops_drain_check() {
  (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" drain "${1:u}" --check) 2>&1 | ${=PAGER:-less -R}
}

_ops_drain_report() {
  local report=$(_ops_drain_dir "$1")/REPORT.md
  [[ -r $report ]] || { print "drain ${1:l} has no report yet: the loop writes it when it ends."; return 0; }
  ${=PAGER:-less -R} "$report"
}

# ── MEMORY: the memory loop (docs/MEMORY.md; the plugin's /memory-consolidate command) ──
# _ops_memory_dir: the memory folder (claude-paths.mjs memory-dir); OPS_MEMORY_DIR points it elsewhere (the tests).
_ops_memory_dir() { print -r -- "${OPS_MEMORY_DIR:-$(node "$ORBIT_HOME/plugin/lib/claude-paths.mjs" memory-dir "$ORBIT_MAIN")}"; }

# _ops_memory: MEMORY's enter, the topic browser. Consolidate opens Claude on /memory-consolidate in a new tab; review
# is read only; swap is the plugin's memory-swap.mjs, which asks you for a typed confirmation on this terminal. Nothing
# here writes the memory folder itself: the index and the inbox change only through that swap
# (memory-workflow-contract.test.mjs). The browser filters on typed text, so each action is a chord, never a bare
# letter (BF-MV8PYLJ9WKRV): a ctrl chord, which every terminal delivers, and an alt chord, which needs Option sent as
# alt (Ghostty's `macos-option-as-alt = left` makes only the left Option key alt; the right one typed ç into the
# filter, BF-MV8ZQSFVSX1Y). Each ctrl chord triggers its alt binding (fzf's trigger, 0.65), so an action has one definition.
_ops_memory() {
  local c mem=$(_ops_memory_dir) src="source ${(q)OPS_DIR}/agents.zsh" view="sh ${(q)OPS_DIR}/ops_view.sh"
  c=$(mktemp -d "${TMPDIR:-/tmp}/ops-memory.XXXXXX") || return 1
  node "$OPS_DIR/memory_view.mjs" snapshot --dir "$mem" --repo "$ORBIT_MAIN" > "$c/snapshot.json" || { rm -rf "$c"; return 1; }
  print loaded > "$c/lens"
  _ops_memory_rows "$c" >/dev/null
  if command -v fzf >/dev/null; then
    { cat "$c/rows" | ops_fzf --title memory --prompt memory --header="$(<"$c/header")" --size wide \
        --keys='enter read topic,ctrl-t alt-c consolidate,ctrl-v alt-r review,ctrl-s alt-s swap,tab next lens,shift-tab previous lens,ctrl-r rescan,esc back' \
        --preview="$view task ${(q)c} {1} \$FZF_PREVIEW_COLUMNS || node ${(q)OPS_DIR}/memory_view.mjs preview --snapshot ${(q)c}/snapshot.json --id {1} --width \$FZF_PREVIEW_COLUMNS" -- \
        --delimiter=$'\t' --with-nth=3.. --nth=2 --no-sort \
        --bind="enter:execute($src; _ops_memory_open ${(q)c} {1})" \
        --bind="tab:transform:$view lens ${(q)c} next || { $src; _ops_memory_rows ${(q)c} next; }" \
        --bind="shift-tab:transform:$view lens ${(q)c} prev || { $src; _ops_memory_rows ${(q)c} prev; }" \
        --bind="resize:transform:$src; _ops_memory_rows ${(q)c}" \
        --bind="ctrl-r:transform:$src; _ops_memory_rows ${(q)c} refresh" \
        --bind="alt-c:execute($src; _ops_memory_consolidate)+transform($src; _ops_memory_rows ${(q)c} refresh)" \
        --bind="ctrl-t:trigger(alt-c)" \
        --bind="alt-r:execute($src; _ops_memory_review)" \
        --bind="ctrl-v:trigger(alt-r)" \
        --bind="alt-s:execute($src; _ops_memory_swap ${(q)c})+transform($src; _ops_memory_rows ${(q)c} refresh)" \
        --bind="ctrl-s:trigger(alt-s)"; } >/dev/null
  else
    cat "$c/header" "$c/rows"
    local what
    _ops_vared "${OPS_BOLD}consolidate, review or swap:${OPS_RESET} " || { rm -rf "$c"; ops_result cancelled; return 0; }
    what=$REPLY
    case $what in
      consolidate) _ops_memory_consolidate ;;
      review) _ops_memory_review ;;
      swap) _ops_memory_swap ;;
    esac
  fi
  rm -rf "$c"
  return 0
}

# _ops_memory_rows <cache> [next|prev|refresh]: a draw (memory_view.mjs draw) into the view's temporary cache, the
# only thing written: every lens (rows.<lens>, header.<lens>, their order in lenses) and every row's preview at the
# pane's width (preview.<id>, pwidth) beside the lens on screen (lens, rows, header), then the actions that show it.
# tab, shift-tab and the preview serve those files with sh (ops_view.sh lens and task; the budgets in docs/OPS-MENU.md,
# tests/ops-memory-view.test.mjs) and run this only as their fallback, for a file the draw did not leave; the first
# draw, a resize, ctrl-r (refresh: a new snapshot first) and the actions' redraws run it. A swap can remove the
# Proposal lens: the draw normalises it back to Loaded.
_ops_memory_rows() {
  local c=$1 step=$2 lens mem=$(_ops_memory_dir) width=${FZF_COLUMNS:-${COLUMNS:-80}}
  local -a how=()
  if [[ $step == refresh ]]; then
    node "$OPS_DIR/memory_view.mjs" snapshot --dir "$mem" --repo "$ORBIT_MAIN" > "$c/snapshot.next" || return 1
    mv "$c/snapshot.next" "$c/snapshot.json"
  elif [[ $step == next || $step == prev ]]; then how=(--step "$step")
  fi
  [[ -r $c/lens ]] && lens=$(<"$c/lens")
  node "$OPS_DIR/memory_view.mjs" draw --snapshot "$c/snapshot.json" --cache "$c" --lens "${lens:-loaded}" --cols "$width" "${how[@]}" >/dev/null || return 1
  print -r -- "transform-header(cat ${(q)c}/header)+reload-sync(cat ${(q)c}/rows)+refresh-preview"
}

# Enter opens the complete cached topic in a read-only viewer, back to the same lens on esc.
_ops_memory_open() {
  local c=$1 id=$2 width=${FZF_COLUMNS:-${COLUMNS:-80}}
  (( width > 0 )) || width=80
  width=$(( width > 16 ? width - 6 : 10 ))
  # Node must not save terminal modes before fzf goes raw; errors still reach the terminal.
  { node "$OPS_DIR/memory_view.mjs" full --snapshot "$c/snapshot.json" --id "$id" --width "$width" </dev/null 2> >(cat >&2) |
      ops_fzf --title 'memory topic' --mode view --keys='esc q enter or ← back' -- \
        --no-sort --bind='enter:abort,q:abort,left:abort'; } >/dev/null
  return 0
}

# _ops_memory_consolidate: a Claude session on /memory-consolidate, unchanged, in a new tab in the main checkout.
# While a proposal already waits it starts no second run: one line names the swap and review keys, then it waits for
# a key so the line outlives fzf's redraw after execute (BF-MV8ZQSFVSX1Y: it re-printed the whole review here, which
# the browser drew over at once, so the key looked dead). Without a terminal (the tests) it does not wait.
_ops_memory_consolidate() {
  local mem=$(_ops_memory_dir) k
  if [[ -f $mem/MEMORY.proposed.md ]]; then
    print -P "${OPS_WARN}A proposal is already waiting: swap it in (ctrl-s or alt-s) or review it (ctrl-v or alt-r) before consolidating again.${OPS_RESET}"
    if [[ -t 0 ]]; then print -n -- "  ${OPS_DIM}press any key for the browser${OPS_RESET}"; read -s -k 1 k; print; _ops_drain; fi
    ops_result 'proposal waiting: swap or review it'; return 0
  fi
  _agent_tab claude "$ORBIT_MAIN" "🧠 memory-consolidate" "claude /memory-consolidate" || { ops_result 'no tab opened'; return 1; }
  print "a /memory-consolidate session opened in a new tab; it writes only the three proposal files"
  ops_result 'consolidation started'
}

# _ops_memory_review [--plain]: the waiting proposal, read only: its summary, then the diff of the proposed index
# against MEMORY.md. In a terminal with fzf it opens as a viewer. The summary is Markdown, drawn by markdown_view.mjs
# at the viewer's width.
_ops_memory_review() {
  local mem=$(_ops_memory_dir)
  if [[ ! -f $mem/MEMORY.proposed.md ]]; then
    print "No proposal is waiting in ${mem/#$HOME/~}: run consolidate first."
    ops_result 'no proposal waiting'; return 0
  fi
  _ops_memory_proposal() {
    print -P "${OPS_BOLD}MEMORY.proposed.summary.md${OPS_UNDIM}"
    node "$OPS_DIR/markdown_view.mjs" "$mem/MEMORY.proposed.summary.md" --width $(( COLUMNS > 24 ? COLUMNS - 4 : 80 )) 2>/dev/null
    print -P "\n${OPS_BOLD}diff MEMORY.md MEMORY.proposed.md${OPS_UNDIM}"; diff -u "$mem/MEMORY.md" "$mem/MEMORY.proposed.md"
    return 0
  }
  if [[ $1 == --plain || ! -t 1 ]] || ! command -v fzf >/dev/null; then _ops_memory_proposal
  else
    local -x FORCE_COLOR=${FORCE_COLOR-1}   # the summary reaches the viewer through a pipe
    # Detach the producer from the terminal: markdown_view.mjs restores its stdin's modes on exit, under the live view
    # otherwise (BF-MVRMUA1PVTPB, as T-MVKEMZVU3KWT did for ACTIVITY). Its stderr is already /dev/null.
    { _ops_memory_proposal </dev/null | ops_fzf --title 'memory proposal' --mode view --keys='o open file,esc q enter or ← back' -- \
        --no-sort --bind='enter:abort,q:abort,left:abort' \
        --bind="o:transform-header:node ${(q)OPS_DIR}/open_file.mjs --bar --memory-root ${(q)mem} ${(q)mem}/MEMORY.proposed.summary.md"; } >/dev/null   # braced like _wt_view's: esc must not end ops
  fi
  ops_result 'reviewed the proposal'
}

# _ops_memory_swap: the plugin's memory-swap.mjs on this terminal. It checks the inbox snapshot, the strict lint and
# the archive targets, then reads your typed confirmation from the terminal (never stdin), so an agent cannot run it.
_ops_memory_swap() {
  setopt localoptions pipefail
  local c=$1 refusal rc=0 message
  refusal=$(mktemp "${TMPDIR:-/tmp}/ops-memory-swap.XXXXXX") || return 1
  node "$ORBIT_HOME/plugin/scripts/memory-swap.mjs" --dir "$(_ops_memory_dir)" 2>&1 | tee "$refusal" || rc=$?
  # Keep the refusal after fzf redraws, while tee shows live work before the terminal prompt.
  local lines=$(awk '/^memory-swap:/ && !/^memory-swap: preflight ok/' "$refusal")
  print -r -- "$lines" > "$refusal"
  message=$(head -n 1 "$refusal")
  if [[ -n $c ]]; then
    if (( rc )); then cp "$refusal" "$c/swap-refusal"; else rm -f "$c/swap-refusal"; fi
  fi
  rm -f "$refusal"
  if (( rc )); then ops_result "${message:-not swapped}"; return 1; fi
  ops_result 'swapped the proposal in'
}

# _ops_backlog: BACKLOG. The view on Ready to dispatch (backlog.zsh), then Claude in the background or Codex in
# a new tab, exactly as the task command does.
_ops_backlog() {
  [[ -n $ORBIT_BACKLOG_CLI ]] || { print -P "${OPS_WARN}the project's Orbit config has no backlog${OPS_RESET}"; ops_result 'no backlog'; return 1; }
  (cd "$ORBIT_MAIN" && _task_pick)
}

# fzf 0.73 snapshots contain the actual displayed rows, including hidden IDs. Using
# {*f} avoids a race with background publication of menu.on before fzf reloads it.
# The focus binding is the cursor path: fzf holds the input while a transform runs, so it is ops_view.sh focus, sh
# and awk alone, never node (the interaction budget in docs/OPS-MENU.md; tests/ops-latency.test.mjs). The load
# binding takes the same path unless a reload left a row to restore.
_ops_menu_bindings() {
  local c=$1 n binds='' view="sh ${(q)OPS_DIR}/ops_view.sh"
  for n in {1..4}; do binds+="${binds:+,}${n}:transform($view pick ${(q)c} $n {*f})"; done
  binds+=",focus:transform($view focus ${(q)c} {1} \"\$FZF_POS\" {*f})"
  binds+=",load:transform($view restore ${(q)c} {1} \"\$FZF_POS\" {*f})"
  binds+=",enter,double-click:transform($view navigate ${(q)c} accept {1} \"\$FZF_POS\" {*f})"
  binds+=",home:first,end:last"
  print -r -- "$binds"
}

ops() {
  local -x PATH="$PATH"
  if [[ -d $HOME/.config/orbit/cli-bin && ${path[1]} != $HOME/.config/orbit/cli-bin ]]; then
    path=("$HOME/.config/orbit/cli-bin" "${path[@]}")
  fi
  local -x FORCE_COLOR=${FORCE_COLOR-1}   # cache builders and fzf children render for this terminal
  local sel binds='' missing help=0 attention_target='' morse_id morse_host morse_discovery=''
  local -a morse_binds
  typeset -ga _OPS_LAST; _OPS_LAST=()   # a fresh ops starts with no result line; the loop keeps it
  _ops_morse_split   # the Morse console beside Ops, where it can open (_ops_morse_split says when)
  while true; do
    source "$OPS_DIR/agents.zsh" --defer-project-load   # pick up edits without restarting the shell (never needs exec zsh)
    _orbit_here || return 1
    _ops_cache_start || return 1
    binds=$(_ops_menu_bindings "$_OPS_CACHE")
    # m focuses the Morse console (its split, else here full height); only where Morse is on.
    [[ -n $ORBIT_MORSE_ENABLED ]] && binds+=",m:execute(source ${(q)OPS_DIR}/agents.zsh; _ops_morse_open ${(q)_OPS_CACHE}/backlog/live.json)"
    # ctrl-s and ctrl-x on the MORSE row start and stop the host, each after a confirm once the menu has closed
    # (_ops_morse_host below); on any other row they do nothing. Only where Morse is on.
    rm -f "$_OPS_CACHE/morse.host"
    morse_binds=()
    [[ -n $ORBIT_MORSE_ENABLED ]] && morse_binds=(
      --bind="ctrl-s:transform:[ {1} = __morse__ ] && echo start >| ${(q)_OPS_CACHE}/morse.host && echo accept"
      --bind="ctrl-x:transform:[ {1} = __morse__ ] && echo stop >| ${(q)_OPS_CACHE}/morse.host && echo accept")
    help=0; (( $+functions[_ops_help] )) && help=1
    # p pretypes a row's hand-run command (ops/pretype.mjs): the rows that have one, for the footer's p hint
    rm -f "$_OPS_CACHE/pretype.pick"
    node "$OPS_DIR/pretype.mjs" table "$_OPS_CACHE" >| "$_OPS_CACHE/pretype.tsv" 2>/dev/null
    _ops_drain   # nothing typed before the menu reopens reaches it
    sel=$(ops_fzf --title Ops --prompt ops --mode menu --size wide \
          --header="$(<"$_OPS_CACHE/header")" \
          --keys="$(sh ${(q)OPS_DIR}/ops_view.sh keys $(_ops_list_width) $help)" \
          --preview="sh ${(q)OPS_DIR}/ops_view.sh pane ${(q)_OPS_CACHE} {1}" -- \
          --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$binds" \
          --bind="$(_wt_preview_scroll_bindings "$_OPS_CACHE/scroll.programs" __batch__)" \
          --bind="every($_OPS_TICK):bg-transform:sh ${(q)OPS_DIR}/ops_view.sh tick ${(q)_OPS_CACHE} {1} {*f}" \
          --bind="u:transform:source ${(q)OPS_DIR}/agents.zsh; _ops_toggle_unavailable ${(q)_OPS_CACHE} {1} \"\$FZF_POS\" {*f}" \
          --bind="a:execute(source ${(q)OPS_DIR}/agents.zsh; _ops_activity)" \
          --bind="y:transform:node ${(q)OPS_DIR}/copy.mjs --fzf for-you ${(q)_OPS_CACHE} {1}" \
          --bind="p:transform:node ${(q)OPS_DIR}/pretype.mjs pick ${(q)_OPS_CACHE} {1}" \
          --bind="focus:transform-footer:awk -F '\t' -v k={1} -v h=\"\$OPS_FZF_HINTS\" '\$1 == k { f = 1 } END { print f ? h \" · p pretype\" : h }' ${(q)_OPS_CACHE}/pretype.tsv" \
          --bind="?:execute(source ${(q)OPS_DIR}/agents.zsh; _ops_help {1})" \
          "${morse_binds[@]}" \
          < "$_OPS_CACHE/menu.on")
    # p: the row's command goes on the next prompt to read, edit and submit; nothing runs, and the menu is left
    if _ops_pretype "$_OPS_CACHE"; then _ops_cache_stop; _ops_terminal; return 0; fi
    # ctrl-s or ctrl-x on MORSE: start or stop the host after its confirm, then the menu opens again
    if [[ -r $_OPS_CACHE/morse.host ]]; then
      morse_host=$(<"$_OPS_CACHE/morse.host"); rm -f "$_OPS_CACHE/morse.host"
      _ops_cache_stop; _ops_morse_host "$morse_host"; continue
    fi
    missing=$(awk -F '\t' -v k="${sel%%$'\t'*}" '$1 == k {print $2}' "$_OPS_CACHE/unavailable")
    attention_target=''
    [[ $sel == __for_you_agent_* ]] && attention_target=$(node "$OPS_DIR/for_you.mjs" target "$_OPS_CACHE" "${sel%%$'\t'*}")
    # The row outlives this cache; keep only its discovery file, with its age intact for the panel's stale warning.
    morse_discovery=''
    if [[ ${sel%%$'\t'*} == __morse__ && -z $missing && -f $_OPS_CACHE/backlog/live.json && -r $_OPS_CACHE/backlog/live.json ]]; then
      morse_discovery=$(mktemp "${TMPDIR:-/tmp}/ops-morse-discovery.XXXXXX")
      if [[ -n $morse_discovery ]] && ! cp -p "$_OPS_CACHE/backlog/live.json" "$morse_discovery"; then
        rm -f -- "$morse_discovery"; morse_discovery=''
      fi
    fi
    _ops_cache_stop   # the actions change what the panes show: the next open builds them again
    if [[ -n $missing ]]; then print -r -- "Unavailable: configure $missing (docs/CONFIG.md)."; continue; fi
    case ${sel%%$'\t'*} in
      __home__) continue ;;   # HOME stays in Ops even if a future binding accepts it
      __sep_*|__spacer_*) continue ;;   # final guard, including future mouse/reload bindings
      __for_you_agent_*__)
        if [[ -n $attention_target ]]; then _wt_agent_go '' "$attention_target"
        else print 'Attention snapshot unavailable; refresh and use its existing terminal.'; fi ;;
      __for_you_mq__) _ops_mq_view ;;
      __for_you_memory__) _ops_run MEMORY _ops_memory ;;
      __for_you_morse_attention__) _ops_run MORSE node "$OPS_DIR/morse.mjs" status ;;
      __for_you_morse_*__)   # a Morse question or transfer: its id is the row's (ops/for_you.mjs morseItemId)
        morse_id=${${sel%%$'\t'*}#__for_you_morse_}
        # respond is the panel's picker: it runs on the terminal as open does, never through the logging pipe, from the
        # main checkout, so it reads the journal the row came from (ops/for_you.mjs morseSource reads $ORBIT_MAIN's)
        # A transfer prints status instead of opening the picker: keep it readable even on success.
        if ! _ops_morse_terminal node "$OPS_DIR/morse.mjs" respond "${morse_id%__}" || [[ $morse_id == tr-* ]]; then
          _ops_morse_failed
        fi ;;
      __pull__) _ops_run "PULL $ORBIT_BASE" _ops_pull ;;
      __update__) _ops_run "UPDATE Orbit" "$ORBIT_HOME/bin/orbit" update ;;
      __rollback__) _ops_run "ROLL BACK Orbit" _ops_rollback ;;
      __worktrees__) _wt_view ;;   # a viewer: opening it removes nothing; its c key runs CLEAN UP
      __einstein__) _ops_einstein ;;
      __aristotle__) _ops_aristotle ;;
      __morse__)   # enter: the console (its split, else here full height), from the main checkout, in every host state
        { _ops_morse_open "$morse_discovery"
        } always { [[ -n $morse_discovery ]] && rm -f -- "$morse_discovery"; } ;;
      __brainstorm__) _ops_run 'SEEDLING (brainstorm)' _wt_brainstorm ;;
      __mint__) _ops_run MINT _wt_mint ;;
      __backlog__) _ops_run BACKLOG _ops_backlog ;;
      __refresh__) _ops_run REFRESH _ops_refresh ;;
      __batch__) _wt_batch ;;
      __mq__) _ops_mq_view ;;   # a viewer too: it refreshes itself until esc
      __memory__) _ops_run MEMORY _ops_memory ;;
      __diagrams__) _ops_diagrams_view ;;   # a viewer: c runs the check, Enter renders and opens one
      __unblock__) _ops_unblock_view ;;
      __drain__|__for_you_drain__) _ops_drain_view ;;   # a viewer: starting a drain asks first, and STOP asks too
      __load__) _ops_load_view ;;
      __keep_awake__) _ops_keep_awake ;;
      __tokens__) _ops_tokens_view ;;   # a viewer too: it refreshes itself until esc
      __stranded__) _wt_stranded ;;   # a viewer too
      __yolo__) _ops_run YOLO _ops_yolo ;;
      *) _ops_terminal; return 0 ;;   # TERMINAL, esc
    esac
  done
}
