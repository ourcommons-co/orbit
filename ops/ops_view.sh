#!/bin/sh
# ops_view.sh: what the Ops menu draws (docs/OPS-MENU.md). Plain sh, run as
# `sh ops_view.sh ...`: fzf starts it on every row change and twice a second, so it never sources
# agents.zsh and never runs git, gh or lsof; it only reads the preview cache the menu fills in the
# background (ops_menu.zsh, _ops_cache_build). CI has no zsh, so these views are what it tests directly.
#
#   rows ...                          grouped hidden-ID rows; optional cache/for_you.rows is opaque
#   keys [columns] [help 0|1]         width-bounded footer hints
#   pick <cache> <1-4> [snapshot]     move to the section's first available action; never execute
#   focus <cache> <id> <pos> [snapshot]  the cursor path: off a divider or spacer to the nearest action row, in sh
#                                      and awk alone (no node: the interaction budget in docs/OPS-MENU.md)
#   navigate <cache> <mode> <id> <pos> [snapshot]  activation guard (enter) and the reload's restore
#   pane <cache> <key>                 a row's preview: its cached pane, or a centred loader until it is built
#   tick <cache> [key]                 fzf's every() hook: the fzf actions to run now, if any (flash the PULL
#                                      row, reload after a re-check, refresh a loader pane, and refresh the
#                                      focused row's pane once per new generation of it: PROGRAMS's live tiles)
#   toast <label> <rc> <seconds> [result]   the completion toast's first lines
#   rule <label> <HH:MM:SS> [width]   the dim rule that opens an action's output in the pane, "── 12:04:01 ·
#                                      PULL main ───", padded with ─ to the width (default 80)
#   last <label> <rc> <seconds> <result> <outcome> <HH:MM>
#                                      the menu header's result line: the last action's mark, result and
#                                      seconds as the toast prints them, the time it finished, and the a hint
#   log <file> [entries]               the TERMINAL pane: the latest Ops activity log entries
#   regen <cache>                      the BACKLOG view's every() hook: once per new <cache>/gen (its live
#                                      scan landed), reload its rows and header from that cache
#   lens <cache> <next|prev|<lens>>    BACKLOG's and MEMORY's tab and shift-tab: step the lens (or go to one by name)
#                                      and show the rows and header the view drew for it with the last draw
#                                      (rows.<lens>, header.<lens>; MEMORY's order in <cache>/lenses)
#   lens-at <cache> <line> <word>      a click on BACKLOG's lens bar (click-header): the clicked lens, as lens shows it
#   task <cache> <id> <width>          BACKLOG's and MEMORY's preview from that draw (preview.<id>, or map.<id> on the
#                                      map lens), when it was drawn for this pane width (<cache>/pwidth); else exit 1
#
# The cache folder: pane.<key> (a built pane), menu.on and menu.off (the rows, PULL lit and unlit),
# menu.flash (present while PULL flashes), menu.gen / menu.seen (rows generation written / shown),
# stranded.count (how many tasks the NOT LANDED scan found, once it has run), yolo.row (orbit yolo status), mq.row (MERGE QUEUE's
# "<level> <short>" advisory, from its live pane's builder), memory.count (MEMORY's "<pending> <trigger> <proposal>"),
# unblock.row (UNBLOCK's pure hold/free label, built alongside its pane),
# tokens.row (TOKENS's "<level> <provider> <pct>", "warn codex on credits", or "none", from its watch),
# loading (the focused pane is a loader), frame (the loader's spinner frame), started (epoch seconds),
# header (the menu header: the centred wordmark, then the last action's result line once one ran), gen.<key> / seen.<key> (a pane
# rebuilt while the menu is open: its generation written / shown; PROGRAMS's chain tiles, MERGE QUEUE's
# status and TOKENS's providers), batch.count ("<live> <needs you> [waiting program summary]", for the PROGRAMS row) and base (the project's base
# branch, for the PULL row's name; ORBIT_BASE in the environment wins).

# The palette (style.sh) is sourced by the dispatch at the end, only for the subcommands that draw with it: its
# command substitutions cost about 20 ms per sh start, and the cursor path (focus, restore, tick) runs several
# times a second (docs/research/ops-latency.md).

# base_name [cache]: the project's base branch, for the PULL row.
base_name() {
  if [ -n "${ORBIT_BASE:-}" ]; then echo "$ORBIT_BASE"
  elif [ -n "${1:-}" ] && [ -r "$1/base" ]; then cat "$1/base"
  else echo base; fi
}

frame() { ops_frame "$1"; }

# header: identity above the menu rows, only when it fits the same list width as the counts.
header() {
  header_wordmark=$(ops_wordmark "${OPS_LIST_COLUMNS:-}") || return 1
  if [ -n "$header_wordmark" ]; then
    header_cells=$(printf '%s\n' "$header_wordmark" | sed "s/$(printf '\033')\[[0-9;]*m//g" | LC_ALL=C tr -d '\200-\277' | awk 'length > w {w=length} END {print w}')
    header_pad=$(spaces $(( (${OPS_LIST_COLUMNS:-$header_cells} - header_cells) / 2 )))
    printf '%s\n' "$header_wordmark" | while IFS= read -r line; do printf '%s%s\n' "$header_pad" "$line"; done
  fi
  return 0
}

# fit_parts <columns> <part>...: the parts joined by " · " while they fit, dropped from the right a part at a time.
# Each part is ASCII (digits and words), so ${#part} is its width in any locale; the separator is three columns.
fit_parts() {
  fp_room=$1 fp_out='' fp_used=0
  shift
  for fp_part in "$@"; do
    fp_add=${#fp_part}
    [ -z "$fp_out" ] || fp_add=$(( fp_add + 3 ))
    [ $(( fp_used + fp_add )) -le "$fp_room" ] || break
    fp_out="${fp_out:+$fp_out · }$fp_part" fp_used=$(( fp_used + fp_add ))
  done
  printf '%s' "$fp_out"
}

# backlog_counts <columns> <counts>: BACKLOG's lens counts in the columns its row leaves them: as backlog_view.mjs
# wrote them ("12 ready · 99 for you · 25 in flight, 3 waiting on you · 21 blocked") where they fit, else shortened
# ("· 3 waiting ·"), then dropped from the right a part at a time. A line it cannot read is left as it is.
backlog_counts() {
  bc_room=$1 bc_counts=$2
  set -f; set -- $bc_counts; set +f
  case "$2 $3 $5 $6 $9" in 'ready · for you in') ;; *) printf '%s' "$bc_counts"; return 0 ;; esac
  if [ "${10}" = 'flight,' ] && [ "$#" -eq 17 ]; then bc_wait=${11} bc_blocked=${16}
  elif [ "${10}" = flight ] && [ "$#" -eq 13 ]; then bc_wait='' bc_blocked=${12}
  else printf '%s' "$bc_counts"; return 0; fi
  case "$1$4$8$bc_wait$bc_blocked" in *[!0-9]*) printf '%s' "$bc_counts"; return 0 ;; esac
  bc_flight="$8 in flight"
  [ -z "$bc_wait" ] || bc_flight="$bc_flight, $bc_wait waiting on you"
  bc_full=$(fit_parts "$bc_room" "$1 ready" "$4 for you" "$bc_flight" "$bc_blocked blocked")
  case "$bc_full" in *' blocked') printf '%s' "$bc_full"; return 0 ;; esac
  if [ -n "$bc_wait" ]; then fit_parts "$bc_room" "$1 ready" "$4 for you" "$8 in flight" "$bc_wait waiting" "$bc_blocked blocked"
  else fit_parts "$bc_room" "$1 ready" "$4 for you" "$8 in flight" "$bc_blocked blocked"; fi
}

raw_rows() {
  behind=${1:-0} ahead=${2:-0} lit=$3 stranded=${4:-0} backlog=${5:-} batch=${6:-} mq=${7:-} memory=${8:-} tokens=${9:-} base=$(base_name)
  checkout=${ORBIT_MAIN:-}
  # shellcheck disable=SC2088 # A literal tilde is the home-relative display, not a shell path.
  case "$checkout" in "$HOME") checkout='~' ;; "$HOME"/*) checkout='~/'${checkout#"$HOME"/} ;; esac
  pulltext="PULL $base · $behind behind origin/$base"
  [ "$ahead" -eq 0 ] || pulltext="PULL $base · $ahead local commit(s): cannot fast-forward · $behind behind origin/$base"
  [ "$behind" -ne 0 ] || [ "$ahead" -ne 0 ] || pulltext="PULL $base · up to date with origin/$base"
  [ -z "$checkout" ] || pulltext="$pulltext · $checkout"
  if [ "$ahead" -gt 0 ]; then pull="${OPS_BOLD_FAIL}⬇   $pulltext${OPS_RESET}"
  elif [ "$behind" -gt 0 ]; then
    if [ "$lit" = on ]; then pull="${OPS_REVERSE_ACCENT}⬇   $pulltext${OPS_RESET}"
    else pull="${OPS_BOLD_ACCENT}⬇   $pulltext${OPS_RESET}"; fi
  else pull="${OPS_DIM}⬇   $pulltext${OPS_RESET}"; fi
  # PROGRAMS: live/needs-you run counts, followed by the pure program summary when some await a start.
  live=0 needs=0 batchrow='' waiting='' batchtext=''
  case "$batch" in [0-9]*' '[0-9]*) live=${batch%% *} rest=${batch#* } needs=${rest%% *}
    case "$rest" in *' '*) waiting=${rest#* } ;; esac ;;
  esac
  case "$live$needs" in *[!0-9]*) live=0 needs=0 ;; esac
  [ "$live" -gt 0 ] || needs=0
  [ "$live" -eq 0 ] || batchtext=" · $live live runs"
  [ "$needs" -eq 0 ] || batchtext="$batchtext · $needs needs you"
  [ -z "$waiting" ] || batchtext="$batchtext · $waiting"
  if [ "$needs" -gt 0 ]; then batchrow="${OPS_BOLD_INPUT}🧭  PROGRAMS$batchtext ${OPS_RESET}"
  elif [ -n "$batchtext" ]; then batchrow="${OPS_BRIGHT_SPINNER}🧭  PROGRAMS$batchtext${OPS_RESET}"; fi
  # MERGE QUEUE: the advisory's level, then its short text; reverse amber while PR flow is stopped, plain before
  # the first status build
  mqrow='' mqshort=''
  case "$mq" in *' '*) mqshort=" · ${mq#* }" ;; esac
  case "${mq%% *}" in
    stop) mqrow="${OPS_REVERSE_FAIL}🚦  MERGE QUEUE · stop$mqshort ${OPS_RESET}" ;;
    fix|stale) mqrow="${OPS_BOLD_WARN}🚦  MERGE QUEUE · ${mq%% *}$mqshort${OPS_RESET}" ;;
    wait) mqrow="${OPS_WARN}🚦  MERGE QUEUE · wait$mqshort${OPS_RESET}" ;;
    busy) mqrow="${OPS_ACCENT}🚦  MERGE QUEUE · busy$mqshort${OPS_RESET}" ;;
    ready) mqrow="${OPS_OK}🚦  MERGE QUEUE · ready$mqshort${OPS_RESET}" ;;
    unknown) mqrow="${OPS_SPINNER_COLOR}🚦  MERGE QUEUE · unknown$mqshort${OPS_RESET}" ;;
  esac
  # MEMORY: inbox rows pending against the /memory-consolidate trigger; flashes like PULL once it is reached,
  # and says so while a proposal waits for review
  memrow='' pending='' trigger='' waiting=''
  case "$memory" in [0-9]*' '[0-9]*' '[01]) pending=${memory%% *} waiting=${memory##* } trigger=${memory#* } trigger=${trigger%% *} ;; esac
  if [ -n "$pending" ]; then
    note=''; [ "$waiting" = 1 ] && note=' · proposal waiting'
    if [ "$pending" -ge "$trigger" ] && [ "$lit" = on ]; then memrow="${OPS_REVERSE_SPINNER}🧠  MEMORY · $pending/$trigger · consolidate$note ${OPS_RESET}"
    elif [ "$pending" -ge "$trigger" ]; then memrow="${OPS_BOLD_SPINNER}🧠  MEMORY · $pending/$trigger · consolidate$note ${OPS_RESET}"
    else memrow="${OPS_SPINNER_COLOR}🧠  MEMORY · $pending/$trigger$note${OPS_RESET}"; fi
  fi
  # TOKENS: the provider nearest its limit and how near; yellow from the warn threshold, amber from stop. It never
  # flashes, and reads as plain before the first build or while no provider has a percentage ("none").
  tokrow="${OPS_BRIGHT_ACCENT}📊  TOKENS: model and GitHub budgets${OPS_RESET}" tp=${tokens#* }
  case "$tokens" in
    'warn codex on credits') ;;
    *) tp="$tp%" ;;
  esac
  case "${tokens%% *}" in
    ok) tokrow="${OPS_BRIGHT_ACCENT}📊  TOKENS · $tp${OPS_RESET}" ;;
    warn) tokrow="${OPS_BOLD_WARN}📊  TOKENS · $tp${OPS_RESET}" ;;
    stop) tokrow="${OPS_BOLD_FAIL}📊  TOKENS · $tp${OPS_RESET}" ;;
  esac
  # DIAGRAMS: from <state>/diagrams/row ("<level><TAB><label>"), written by `orbit diagrams check` (ops/diagrams.mjs),
  # read here with no Node start. Stale bold yellow, a diagram that could not be checked reverse amber, fresh plain green.
  diagramsrow=''
  diagramsfile="${ORBIT_STATE_DIR:-${ORBIT_MAIN:-.}/.orbit}/diagrams/row"
  if [ -r "$diagramsfile" ]; then
    IFS='	' read -r diagramslevel diagramstext < "$diagramsfile" || :
    case "$diagramslevel" in
      needs) diagramsrow="${OPS_REVERSE_FAIL}🗺   $diagramstext ${OPS_RESET}" ;;
      stale) diagramsrow="${OPS_BOLD_WARN}🗺   $diagramstext${OPS_RESET}" ;;
      fresh) diagramsrow="${OPS_OK}🗺   $diagramstext${OPS_RESET}" ;;
      *) diagramsrow="${OPS_INFO}🗺   $diagramstext${OPS_RESET}" ;;
    esac
  fi
  cache=${10:-}
  # the list's width in columns (OPS_LIST_COLUMNS, the menu's _ops_list_width): rows that would run past it shorten
  width=${OPS_LIST_COLUMNS:-}
  case "$width" in *[!0-9]*) width='' ;; esac
  while IFS='	' read -r key label; do
    unavailable=''
    if [ -n "$cache" ] && [ -f "$cache/unavailable" ]; then
      while IFS='	' read -r unavailable_key unavailable_value; do
        [ "$unavailable_key" != "$key" ] || { unavailable=$unavailable_value; break; }
      done < "$cache/unavailable"
      [ -z "$unavailable" ] || [ -f "$cache/show-unavailable" ] || continue
    fi
    [ "$key" = __pull__ ] && label=$pull
    if [ "$key" = __backlog__ ] && [ -n "$backlog" ]; then
      # the row before the counts is "  📋  BACKLOG  ": 15 columns
      counts=$backlog
      [ -z "$width" ] || counts=$(backlog_counts $(( width - 15 )) "$backlog")
      if [ -n "$counts" ]; then label="${OPS_WARN}📋  BACKLOG  ${OPS_RESET}${OPS_DIM}$counts${OPS_RESET}"; else label="${OPS_WARN}📋  BACKLOG${OPS_RESET}"; fi
    fi
    [ "$key" = __batch__ ] && [ -n "$batchrow" ] && label=$batchrow
    [ "$key" = __mq__ ] && [ -n "$mqrow" ] && label=$mqrow
    [ "$key" = __memory__ ] && [ -n "$memrow" ] && label=$memrow
    [ "$key" = __diagrams__ ] && [ -n "$diagramsrow" ] && label=$diagramsrow
    [ -z "$unavailable" ] || label="$label · unavailable: $unavailable"
    printf '%s\t  %s\n' "$key" "$label"
  done <<ROWS
__home__	${OPS_INFO}⌂   HOME: project overview${OPS_RESET}
__pull__	PULL
__worktrees__	${OPS_BOLD_WARN}🧹  WORKTREES: map and clean up${OPS_RESET}
__brainstorm__	${OPS_BRIGHT_WARN}💡  SEEDLING (brainstorm)${OPS_RESET}
__mint__	${OPS_OK}＋  MINT a new backlog task${OPS_RESET}
__backlog__	${OPS_WARN}📋  BACKLOG: ready to dispatch, for me, in flight${OPS_RESET}
__refresh__	${OPS_ACCENT}♻   REFRESH stale backlog rows${OPS_RESET}
__terminal__	${OPS_FOREGROUND}⌨   TERMINAL: the Ops pane's shell${OPS_RESET}
__batch__	${OPS_BRIGHT_SPINNER}🧭  PROGRAMS: status and run history${OPS_RESET}
__mq__	${OPS_INFO}🚦  MERGE QUEUE: prepares, the queue and an advisory${OPS_RESET}
__memory__	${OPS_SPINNER_COLOR}🧠  MEMORY: consolidate, review and swap${OPS_RESET}
__diagrams__	${OPS_INFO}🗺   DIAGRAMS: architecture, checked against the code${OPS_RESET}
ROWS
  # Cache-backed labels are grouped by menu_sections.mjs after the shell renders them.
  printf '%s\t  %s\n' __tokens__ "$tokrow"
  loadrow='LOAD: machine load'
  if [ -n "$cache" ] && [ -r "$cache/load.row" ]; then read -r loadrow < "$cache/load.row"; fi
  printf '%s\t  💻  %s\n' __load__ "$loadrow"
  awakerow='KEEP AWAKE · Unknown'
  if [ -n "$cache" ] && [ -r "$cache/keep-awake.row" ]; then IFS= read -r awakerow < "$cache/keep-awake.row" || :; fi
  printf '%s\t  %s\n' __keep_awake__ "$awakerow"
  unblockrow='UNBLOCK: ranked holds and dry run'
  if [ -n "$cache" ] && [ -r "$cache/unblock.row" ]; then read -r unblockrow < "$cache/unblock.row"; fi
  unavailable=''
  if [ -n "$cache" ] && [ -r "$cache/unavailable" ]; then
    while IFS='	' read -r unavailable_key unavailable_value; do
      [ "$unavailable_key" != __unblock__ ] || { unavailable=$unavailable_value; break; }
    done < "$cache/unavailable"
  fi
  if [ -z "$unavailable" ] || [ -f "$cache/show-unavailable" ]; then
    [ -z "$unavailable" ] || unblockrow="$unblockrow · unavailable: $unavailable"
    printf '%s\t  🔓  %s\n' __unblock__ "$unblockrow"
  fi
  # DRAIN (no key): from <cache>/drain.row ("<level><TAB><label>", drain_view.mjs pane --row-file). A drain that
  # needs you (ended not complete, stalled, unreadable) uses input red, as PROGRAMS's does; holding or stopping bold yellow; working or
  # waiting in the spinner colour; none, or only complete ones, plain.
  drainlevel=idle drainrow='DRAIN: an initiative, unattended'
  if [ -n "$cache" ] && [ -r "$cache/drain.row" ]; then IFS='	' read -r drainlevel drainrow < "$cache/drain.row" || :; fi
  unavailable=''
  if [ -n "$cache" ] && [ -r "$cache/unavailable" ]; then
    while IFS='	' read -r unavailable_key unavailable_value; do
      [ "$unavailable_key" != __drain__ ] || { unavailable=$unavailable_value; break; }
    done < "$cache/unavailable"
  fi
  if [ -z "$unavailable" ] || [ -f "$cache/show-unavailable" ]; then
    case "$drainlevel" in
      needs) drainrow="${OPS_BOLD_INPUT}🌀  $drainrow ${OPS_RESET}" ;;
      holding|stopping) drainrow="${OPS_BOLD_WARN}🌀  $drainrow${OPS_RESET}" ;;
      live) drainrow="${OPS_BOLD_SPINNER}🌀  $drainrow${OPS_RESET}" ;;
      *) drainrow="🌀  $drainrow" ;;
    esac
    [ -z "$unavailable" ] || drainrow="$drainrow · unavailable: $unavailable"
    printf '%s\t  %s\n' __drain__ "$drainrow"
  fi
  # EINSTEIN (no key): from <cache>/einstein.row ("<live|idle><TAB><text>[<TAB><start epoch>]", _ops_einstein_put),
  # in the spinner colour while a run is live
  einstate=idle einrow='EINSTEIN: run now and qualify proposals'
  if [ -n "$cache" ] && [ -r "$cache/einstein.row" ]; then
    IFS='	' read -r einstate einrow _einstart < "$cache/einstein.row"
  fi
  if [ "$einstate" = live ]; then printf "%s\t  ${OPS_BOLD_SPINNER}🔬  %s${OPS_RESET}\n" __einstein__ "$einrow"
  else printf '%s\t  🔬  %s\n' __einstein__ "$einrow"; fi
  printf '%s\t  🧠  ARISTOTLE: open a teaching session\n' __aristotle__
  # MORSE (no key): from <cache>/morse.row ("<level><TAB><label>", ops/morse_row.mjs through the menu publisher). A dead
  # host or a question for you uses input red; a running host the spinner colour; stopped, or before the journal is
  # read, plain. Without morse.enabled the row is unavailable (ops_menu.zsh, _ops_capabilities) and hidden until u.
  morselevel=idle morserow='MORSE · reading the journal'
  if [ -n "$cache" ] && [ -r "$cache/morse.row" ]; then IFS='	' read -r morselevel morserow < "$cache/morse.row" || :; fi
  unavailable=''
  if [ -n "$cache" ] && [ -r "$cache/unavailable" ]; then
    while IFS='	' read -r unavailable_key unavailable_value; do
      [ "$unavailable_key" != __morse__ ] || { unavailable=$unavailable_value; break; }
    done < "$cache/unavailable"
  fi
  if [ -z "$unavailable" ] || [ -f "$cache/show-unavailable" ]; then
    case "$morselevel" in
      needs) morserow="${OPS_BOLD_INPUT}📨  $morserow ${OPS_RESET}" ;;
      live) morserow="${OPS_BOLD_SPINNER}📨  $morserow${OPS_RESET}" ;;
      *) morserow="📨  $morserow" ;;
    esac
    [ -z "$unavailable" ] || morserow="$morserow · unavailable: $unavailable"
    printf '%s\t  %s\n' __morse__ "$morserow"
  fi
  if [ "$stranded" -gt 0 ] 2>/dev/null; then
    noun=tasks; [ "$stranded" -eq 1 ] && noun=task
    printf '%s\t  %s\n' __stranded__ "${OPS_BOLD_WARN}📤  $stranded $noun not landed${OPS_RESET}"
  fi
  # YOLO (no key): the toggle, from <cache>/yolo.row (orbit yolo status). It always shows once the status is read;
  # where the repository does not allow yolo it says so, and its pane says how to allow it.
  if [ -n "$cache" ] && [ -r "$cache/yolo.row" ]; then
    read -r yolo < "$cache/yolo.row"
    case "$yolo" in
      on\ *) ceiling=${yolo##*up to } ceiling=${ceiling%)}
             yolorow="${OPS_REVERSE_FAIL}🔥  YOLO · on · migrations up to $ceiling ${OPS_RESET}" ;;
      off\ *|off) yolorow="${OPS_FAIL}🔥  YOLO · off: agents ask before they land${OPS_RESET}" ;;
      *) yolorow="${OPS_DIM_FAIL}🔥  YOLO · not allowed here${OPS_RESET}" ;;
    esac
    printf '%s\t  %s\n' __yolo__ "$yolorow"
  fi
  if [ -n "$cache" ] && [ -r "$cache/update.row" ]; then
    read -r update_behind update_blocked _update_checked update_previous < "$cache/update.row"
    if [ "$update_behind" -gt 0 ] 2>/dev/null; then
      note=''
      if [ "$update_blocked" = 1 ]; then
        note='update refused: local changes or commits; see AGENTS.md'
        # "   ⬆  UPDATE Orbit · N behind" is 28 columns and N, then " · " and the note
        for short in 'update refused; see AGENTS.md' 'refused'; do
          [ -z "$width" ] || [ $(( 31 + ${#update_behind} + ${#note} )) -le "$width" ] || note=$short
        done
        note=" · $note"
      fi
      printf "%s\t  ${OPS_BOLD_WARN}⬆   UPDATE Orbit · %s behind%s${OPS_RESET}\n" __update__ "$update_behind" "$note"
    fi
    # ROLL BACK: the eligible version before the installed copy's, when the check named one and update would run
    if [ "$update_blocked" = 0 ] && printf '%s\n' "$update_previous" | grep -Eq '^[0-9]{4}\.[0-9]{2}\.[0-9]{2}-[1-9][0-9]*$'; then
      printf "%s\t  ${OPS_DIM}⬇   ROLL BACK Orbit · to %s${OPS_RESET}\n" __rollback__ "$update_previous"
    fi
  fi
}

rows() {
  raw_rows "$@" | node "$(dirname "$0")/menu_sections.mjs" group "${10:-}"
}

pick() {
  node "$(dirname "$0")/menu_sections.mjs" pick "$1" "$2" '' '' "${3:-}"
}

navigate() {
  node "$(dirname "$0")/menu_sections.mjs" navigate "$@"
}

# focus <cache> <id> <pos> [snapshot]: fzf's focus binding, run on every cursor move. Nothing on an action row (so
# an unavailable row stays inspectable); on a divider or spacer, pos(<n>) of the nearest action row the way the cursor
# moved ($FZF_ACTION: up, prev or backward is up, anything else down), then the other way: the rule menu_sections.mjs
# navigation keeps for enter and the reload's restore, over fzf's displayed snapshot. In sh and awk alone: fzf holds
# the input while a transform runs, and a node start per arrow key cost 97 ms (docs/research/ops-latency.md).
focus() {
  case $2 in __sep_*|__spacer_*) ;; *) return 0 ;; esac
  focus_dir=1
  case ${FZF_ACTION:-} in *up*|*prev*|*backward*) focus_dir=-1 ;; esac
  awk -F '\t' -v p="${3:-1}" -v d="$focus_dir" '
    function ok(i) { return (i in id) && id[i] !~ /^__(sep|spacer)_/ }
    { id[NR] = $1 }
    END {
      for (i = p; i >= 1 && i <= NR; i += d) if (ok(i)) { print "pos(" i ")"; exit }
      for (i = p - d; i >= 1 && i <= NR; i -= d) if (ok(i)) { print "pos(" i ")"; exit }
    }' "${4:-$1/menu.on}"
}

# Save only the target ID as data. fzf's load event resolves it against the new
# displayed snapshot; chaining pos after reload-sync can move in the old list.
prepare_reload() {
  if [ -z "${3:-}" ]; then rm -f "$1/menu.restore"; return 0; fi
  # the same ids in the same order (PULL's flash frames differ in styling alone): the focused row survives the
  # reload, so there is nothing to restore and no node to start
  if [ "$(cut -f1 "$3")" = "$(cut -f1 "$1/menu.on" 2>/dev/null)" ]; then rm -f "$1/menu.restore"; return 0; fi
  target=$(node "$(dirname "$0")/menu_sections.mjs" reload-target "$1" "$2" '' '' "$3") || return 1
  if [ -n "$target" ]; then
    restore_tmp=$(mktemp "$1/.restore.XXXXXX") || return 1
    printf '%s\n' "$target" > "$restore_tmp" && mv -f "$restore_tmp" "$1/menu.restore"
  else rm -f "$1/menu.restore"; fi
  return 0
}

restore() {
  # no target to restore (most reloads: PULL's flash, a redrawn count): only the divider guard, without node
  if [ ! -f "$1/menu.restore" ]; then focus "$1" "${2:-}" "${3:-1}" "${4:-}"; return $?; fi
  navigate "$1" restore "${2:-}" "${3:-1}" "${4:-}"
  restore_status=$?
  rm -f "$1/menu.restore"
  return "$restore_status"
}

keys() {
  node "$(dirname "$0")/menu_sections.mjs" keys "${1:-}" "${2:-0}"
}

name() {
  case $1 in
    __home__) echo HOME ;; __keep_awake__) echo 'KEEP AWAKE' ;;
    __pull__) echo "PULL $(base_name "${2:-}")" ;; __worktrees__) echo WORKTREES ;; __brainstorm__) echo 'SEEDLING (brainstorm)' ;;
    __mint__) echo MINT ;; __backlog__) echo BACKLOG ;; __refresh__) echo REFRESH ;;
    __terminal__) echo TERMINAL ;; __batch__) echo PROGRAMS ;; __drain__) echo DRAIN ;; __mq__) echo 'MERGE QUEUE' ;; __memory__) echo MEMORY ;; __diagrams__) echo DIAGRAMS ;;
    __einstein__) echo EINSTEIN ;; __aristotle__) echo ARISTOTLE ;; __morse__) echo MORSE ;; __unblock__) echo UNBLOCK ;; __load__) echo LOAD ;; __tokens__) echo TOKENS ;; __stranded__) echo 'NOT LANDED' ;; __update__) echo 'UPDATE Orbit' ;; __rollback__) echo 'ROLL BACK Orbit' ;; __yolo__) echo YOLO ;;
    *) echo "$1" ;;
  esac
}

pane() {
  cache=$1 key=$2
  [ "$key" != __for_you_drain__ ] || key=__drain__   # FOR YOU's DRAIN row previews DRAIN's own pane
  # The builder fits attention panes to the last observed fzf dimensions. A resize is picked up by its tick.
  size="${FZF_PREVIEW_COLUMNS:-80} ${FZF_PREVIEW_LINES:-24}"
  seen_size=''
  if [ -r "$cache/pane.size" ]; then IFS= read -r seen_size < "$cache/pane.size"; fi
  if [ "$seen_size" != "$size" ]; then
    printf '%s\n' "$size" > "$cache/pane.size.$$" && mv -f "$cache/pane.size.$$" "$cache/pane.size"
  fi
  case "$key" in
    __keep_awake__)
      [ ! -e "$cache/loading" ] || rm -f "$cache/loading"
      if [ -r "$cache/gen.$key" ]; then cp "$cache/gen.$key" "$cache/seen.$key" 2>/dev/null; fi
      if [ -r "$cache/pane.$key" ]; then cat "$cache/pane.$key"
      else printf 'KEEP AWAKE · Unknown; waiting for a local refresh.\n'; fi
      return $? ;;
    __home__)
      [ ! -e "$cache/loading" ] || rm -f "$cache/loading"
      if [ -r "$cache/gen.$key" ]; then cp "$cache/gen.$key" "$cache/seen.$key" 2>/dev/null; fi
      if [ -r "$cache/pane.$key" ]; then cat "$cache/pane.$key"
      else printf 'HOME overview unavailable.\n'; fi
      return $? ;;
    __for_you_agent_*__|__for_you_mq__|__for_you_memory__)
      [ ! -e "$cache/loading" ] || rm -f "$cache/loading"
      if [ -r "$cache/pane.$key" ]; then cat "$cache/pane.$key"
      elif [ -r "$cache/pane.unavailable" ]; then cat "$cache/pane.unavailable"
      else printf 'Attention snapshot unavailable; waiting for a local refresh.\n'; fi
      return $? ;;
  esac
  case "$key" in
    __backlog__|__worktrees__|__memory__)
      if [ -s "$cache/unavailable.$key" ]; then
        [ ! -e "$cache/loading" ] || rm -f "$cache/loading"
        cat "$cache/unavailable.$key"
        return $?
      fi ;;
  esac
  if [ -f "$cache/pane.$key" ]; then
    [ ! -e "$cache/loading" ] || rm -f "$cache/loading"
    if [ -r "$cache/gen.$key" ]; then cp "$cache/gen.$key" "$cache/seen.$key" 2>/dev/null; fi   # a live pane: this generation is shown
    if [ -r "$cache/anim.$key" ]; then
      # shellcheck source=ops/style.sh
      . "$(dirname "$0")/style.sh"
      # a pane animated in place (EINSTEIN while a run is live): {{spin}} turns on the shared cycle and {{elapsed}}
      # counts from the start epoch in anim.<key>, redrawn by the tick without rebuilding the pane
      n=$(cat "$cache/frame" 2>/dev/null) || n=0
      n=$(( ${n:-0} + 1 ))
      echo "$n" >"$cache/frame" 2>/dev/null
      t0=$(cat "$cache/anim.$key" 2>/dev/null) || t0=''
      e=0; [ -n "$t0" ] && e=$(( $(date +%s) - t0 ))
      sed -e "s/{{spin}}/$(frame "$n")/g" -e "s/{{elapsed}}/$(secs "$e")/g" "$cache/pane.$key"
    elif [ "$key" = __batch__ ]; then
      zsh -f "$(dirname "$0")/program_viewport.zsh" render "$cache" || return $?
    else
      cat "$cache/pane.$key"
    fi
    return 0
  fi
  # Built panes carry their own styling; only a loader or animation needs the shell palette.
  # shellcheck source=ops/style.sh
  . "$(dirname "$0")/style.sh"
  : >"$cache/loading" 2>/dev/null
  n=$(cat "$cache/frame" 2>/dev/null) || n=0
  n=$(( ${n:-0} + 1 ))
  echo "$n" >"$cache/frame" 2>/dev/null
  t0=$(cat "$cache/started" 2>/dev/null) || t0=''
  secs=0; [ -n "$t0" ] && secs=$(( $(date +%s) - t0 ))
  msg="building the $(name "$key" "$cache") preview  ${secs}s"
  lines=${FZF_PREVIEW_LINES:-20} cols=${FZF_PREVIEW_COLUMNS:-60}
  top=$(( (lines - 3) / 2 )); [ "$top" -lt 0 ] && top=0
  while [ "$top" -gt 0 ]; do echo; top=$(( top - 1 )); done
  # widths: the spinner and its gap are 3 columns; msg is ASCII
  printf "%s${OPS_SPINNER_COLOR}%s${OPS_RESET}  %s\n\n" "$(spaces $(( (cols - ${#msg} - 3) / 2 )))" "$(frame "$n")" "$msg"
}

spaces() {
  i=$1; while [ "$i" -gt 0 ]; do printf ' '; i=$(( i - 1 )); done
}

tick() {
  cache=$1 key=${2:-} acts=''
  [ -d "$cache" ] || return 0
  if [ -f "$cache/menu.flash" ]; then
    if [ -f "$cache/flash.lit" ]; then rm -f "$cache/flash.lit"; acts="reload-sync(cat '$cache/menu.off')"
    else : >"$cache/flash.lit"; acts="reload-sync(cat '$cache/menu.on')"; fi
    cp "$cache/menu.gen" "$cache/menu.seen" 2>/dev/null
  else
    gen=$(cat "$cache/menu.gen" 2>/dev/null) || gen=''
    seen=$(cat "$cache/menu.seen" 2>/dev/null) || seen=''
    if [ "$gen" != "$seen" ]; then
      echo "$gen" >"$cache/menu.seen"
      acts="reload-sync(cat '$cache/menu.on')"
    fi
  fi
  # a reload re-runs the preview anyway; otherwise redraw a loader until its pane is built, and the focused
  # row's pane once it was rebuilt since it was shown (the chain watch republishes PROGRAMS's tiles)
  if [ -n "$acts" ] && [ -n "$key" ]; then
    prepare_reload "$cache" "$key" "${3:-}"
  fi
  [ -z "$acts" ] && [ -f "$cache/loading" ] && acts=refresh-preview
  if [ -z "$acts" ] && [ -n "$key" ] && [ -f "$cache/gen.$key" ] &&
     [ "$(cat "$cache/gen.$key")" != "$(cat "$cache/seen.$key" 2>/dev/null)" ]; then
    acts=refresh-preview
  fi
  # an animated pane (anim.<key>) redraws on every tick while its row is focused
  [ -z "$acts" ] && [ -n "$key" ] && [ -f "$cache/anim.$key" ] && acts=refresh-preview
  [ -n "$acts" ] && printf '%s\n' "$acts"
  return 0
}

secs() {
  if [ "$1" -ge 60 ]; then printf '%dm %ds' $(( $1 / 60 )) $(( $1 % 60 )); else printf '%ds' "$1"; fi
}

toast() {
  label=$1 rc=$2 s=$(secs "${3:-0}") result=${4:-} outcome=${5:-}
  echo
  if [ "$rc" -ne 0 ] || [ "$outcome" = failed ]; then
    printf "${OPS_FAIL}▌${OPS_RESET} ${OPS_BOLD_FAIL}✗ %s FAILED${OPS_RESET}  ${OPS_FAIL}exit %s${OPS_RESET} ${OPS_DIM}· %s${OPS_RESET}\n" "$label" "$rc" "$s"
    [ -n "$result" ] && printf "${OPS_FAIL}▌${OPS_RESET} %s\n" "$result"
  elif [ "$result" = cancelled ] || [ "$outcome" = cancelled ]; then
    printf "${OPS_DIM}▌ ↩ %s · cancelled · %s${OPS_RESET}\n" "$label" "$s"
  elif [ "$outcome" = not-performed ]; then
    printf "${OPS_WARN}▌ ○ %s · %s · %s${OPS_RESET}\n" "$label" "${result:-not performed}" "$s"
  else
    printf "${OPS_OK}▌${OPS_RESET} ${OPS_BOLD_OK}✓ %s${OPS_RESET}  %s ${OPS_DIM}· %s${OPS_RESET}\n" "$label" "${result:-done}" "$s"
  fi
}

# rule <label> <HH:MM:SS> [width]: the line before an action's output. The ─ and · are one column each; the
# label is ASCII (a row's name), so ${#label} is its width. ${ru_tail}─ keeps its braces: macOS sh (bash 3.2)
# dropped the ─'s first byte after a bare $ru_tail.
rule() {
  ru_head="── $2 · $1 " ru_n=$(( ${3:-80} - 7 - ${#2} - ${#1} )) ru_tail=''
  while [ "$ru_n" -gt 0 ]; do ru_tail="${ru_tail}─" ru_n=$(( ru_n - 1 )); done
  printf "${OPS_DIM}%s%s${OPS_RESET}\n" "$ru_head" "$ru_tail"
}

last() {
  label=$1 rc=$2 s=$(secs "${3:-0}") result=${4:-} outcome=${5:-} at=${6:-}
  if [ "$rc" -ne 0 ] || [ "$outcome" = failed ]; then
    printf "${OPS_BOLD_FAIL}✗ %s FAILED${OPS_RESET} ${OPS_FAIL}· exit %s%s${OPS_RESET}" "$label" "$rc" "${result:+ · $result}"
  elif [ "$result" = cancelled ] || [ "$outcome" = cancelled ]; then
    printf "${OPS_DIM}↩ %s · cancelled${OPS_RESET}" "$label"
  elif [ "$outcome" = not-performed ]; then
    printf "${OPS_WARN}○ %s · %s${OPS_RESET}" "$label" "${result:-not performed}"
  else
    printf "${OPS_BOLD_OK}✓ %s${OPS_RESET} · %s" "$label" "${result:-done}"
  fi
  printf " ${OPS_DIM}· %s · %s   a: history${OPS_RESET}\n" "$s" "$at"
}

# activity.mjs reads project/action records as well as legacy start/output/end logs.
log() {
  node "$(dirname "$0")/activity.mjs" pane "$@"
}

# regen <cache>: the BACKLOG view's tick. Its live scan bumps <cache>/gen after redrawing <cache>/rows and
# <cache>/header for the lens on screen; show them once per generation.
regen() {
  cache=$1
  gen=$(cat "$cache/gen" 2>/dev/null) || return 0
  [ "$gen" = "$(cat "$cache/seen" 2>/dev/null)" ] && return 0
  echo "$gen" >"$cache/seen"
  printf "transform-header(cat '%s/header')+reload-sync(cat '%s/rows')\n" "$cache" "$cache"
}

# lens <cache> <next|prev>: BACKLOG's and MEMORY's tab and shift-tab. Each view draws every lens with each draw
# (rows.<lens> and header.<lens>, beside rows and header for the lens on screen), so a lens key only steps
# <cache>/lens and prints the actions that show the drawn files: a node start per key cost 134 ms
# (docs/research/ops-latency.md). The order and wrap are nextLens's: BACKLOG's fixed order here, MEMORY's as its draw
# left it in <cache>/lenses (one per line; Proposal only while an index waits). Exit 1 before writing anything when
# the lens is not drawn yet (a cache from before this draw), so the binding falls back to the view's draw.
lens() {
  case $2 in next|prev|ready|me|flight|blocked|map|all) ;; *) echo "usage: sh ops_view.sh lens <cache> next|prev|<lens>" >&2; return 2 ;; esac
  lens_now=$(cat "$1/lens" 2>/dev/null) || lens_now=ready
  if [ "$2" != next ] && [ "$2" != prev ]; then
    lens_to=$2   # a lens by name: a click on the lens bar (lens_at)
  elif [ -s "$1/lenses" ]; then
    lens_to=$(awk -v now="$lens_now" -v how="$2" '{ l[NR] = $0 } END { i = 1; for (k = 1; k <= NR; k++) if (l[k] == now) i = k
      if (how == "next") i = i % NR + 1; else i = (i + NR - 2) % NR + 1; print l[i] }' "$1/lenses")
  elif [ "$2" = next ]; then
    case $lens_now in me) lens_to=flight ;; flight) lens_to=blocked ;; blocked) lens_to=map ;; map) lens_to=all ;; all) lens_to=ready ;; *) lens_to=me ;; esac
  else
    case $lens_now in me) lens_to=ready ;; flight) lens_to=me ;; blocked) lens_to=flight ;; map) lens_to=blocked ;; all) lens_to=map ;; *) lens_to=all ;; esac
  fi
  [ -n "$lens_to" ] && [ -r "$1/rows.$lens_to" ] && [ -r "$1/header.$lens_to" ] || return 1
  printf '%s\n' "$lens_to" > "$1/lens"
  printf "transform-header(cat '%s/header.%s')+reload-sync(cat '%s/rows.%s')+refresh-preview\n" "$1" "$lens_to" "$1" "$lens_to"
}

# lens_at <cache> <line> <word> [column]: a click on BACKLOG's lens bar (fzf's click-header, its first header line): the
# clicked lens name, as the lens keys would show it, through the same lens transform. fzf names the clicked word, but
# under a --delimiter (BACKLOG's tab) its "word" is the whole field, so then the column says which label was clicked:
# the lens bar's labels are separated by two spaces in the current header (header.<lens>, colour removed). A click
# anywhere else in the header, or between names, does nothing.
lens_at() {
  [ "${2:-}" = 1 ] || return 0
  word=${3:-}
  case $word in
    *' '*)
      lens_now=$(cat "$1/lens" 2>/dev/null) || lens_now=ready
      word=$(head -n 1 "$1/header.$lens_now" 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | awk -v col="${4:-0}" '
        { line = $0; if (col < 1 || col > length(line) || substr(line, col, 1) == " ") exit
          start = col; while (start > 1 && substr(line, start - 1, 2) != "  ") start--
          seg = substr(line, start); sub(/^ +/, "", seg); split(seg, w, " "); print w[1] }') ;;
  esac
  case $(printf '%s' "$word" | tr '[:upper:]' '[:lower:]') in
    ready) lens "$1" ready ;; for|me) lens "$1" me ;; in|flight) lens "$1" flight ;;
    blocked) lens "$1" blocked ;; map) lens "$1" map ;; all) lens "$1" all ;; *) return 0 ;;
  esac
}

# task <cache> <id> <width>: BACKLOG's and MEMORY's preview of a row, from the same draw: on the map lens the blocker
# map with the row marked (map.<id>, for a row the map holds), else the row's preview (preview.<id>), both drawn for
# the pane width in <cache>/pwidth. Nothing and exit 1 when the width or the file does not match (a resize before the
# next draw, a row with no detail, a cache from before this draw), so the binding falls back to the view's preview
# command, which cost a node start per row (132 ms, docs/research/ops-latency.md). An id is a file name here: one with a
# slash or a leading dot is left to the fallback.
task() {
  case $2 in ''|*/*|.*) return 1 ;; esac
  [ "$(cat "$1/pwidth" 2>/dev/null)" = "${3:-}" ] || return 1
  if [ "$(cat "$1/lens" 2>/dev/null)" = map ] && [ -r "$1/map.$2" ]; then cat "$1/map.$2"; return 0; fi
  [ -r "$1/preview.$2" ] || return 1
  cat "$1/preview.$2"
}

cmd=$1; shift
case $cmd in
  rows|header|toast|rule|last)
    # shellcheck source=ops/style.sh
    . "$(dirname "$0")/style.sh"
    "$cmd" "$@" ;;
  pane) pane "$@" ;;
  raw_rows) raw_rows "$@" ;; # the builder already exports style.sh
  pick|focus|navigate|prepare_reload|restore|tick|log|regen|keys|lens|task) "$cmd" "$@" ;;
  lens-at) lens_at "$@" ;;
  *) echo "usage: sh ops_view.sh rows|header|pane|pick|focus|tick|toast|rule|last|log|regen|lens|lens-at|task ..." >&2; exit 2 ;;
esac
