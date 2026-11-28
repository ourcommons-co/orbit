#!/usr/bin/env zsh
# Ops PROGRAMS reads the builder's width-fitted pane. Only movement/clamping writes scroll state and takes
# a flock; focus reads a complete state file and pane without locking or starting a renderer. Browser views
# still use preview_scroll.mjs because their selected-row producer must wrap fresh content.
emulate -L zsh
setopt no_unset

action=${1:-} cache=${2:-} key=${3:-__batch__} move=${4:-}
if [[ $action == move && $key != __batch__ ]]; then
  case $move in wheel-up) move=up ;; wheel-down) move=down ;; esac
  print -r -- "preview-$move"
  exit 0
fi
[[ -d $cache ]] || exit 1
state=$cache/scroll.programs.ops
pane=$cache/pane.__batch__

# The two integers are data, never shell code. Moves publish them by atomic rename, so readers cannot see
# a partial offset/pin pair. Keep this lock separate from the immutable pane read on the focus path.
if [[ $action == move || $action == clamp ]]; then
  zmodload zsh/system || exit 2
  : >> "$state.lock" || exit 2
  zsystem flock -t 2 -i 0.01 -f viewport_lock "$state.lock" || exit 2
fi
offset=0 bottom=0
if [[ -r $state ]]; then
  read -r offset bottom < "$state"
  if [[ $offset != <-> || $bottom != [01] ]]; then
    print -u2 'program_viewport: malformed viewport state'; exit 2
  fi
fi
height=${FZF_PREVIEW_LINES:-0}
if [[ $action != render && -r $cache/pane.size ]]; then
  read -r width height < "$cache/pane.size"
fi
[[ $height == <-> ]] || height=0

if [[ $action == render ]]; then
  (( height >= 2 )) || { cat "$pane"; exit $?; }
  # Replay SGR codes preceding the visible slice: a tile can open a colour before the current viewport.
  # Everything else is already laid out by the builder. awk does no character-level wrapping.
  colour=0
  if [[ -z ${NO_COLOR:-} && ${FORCE_COLOR:-} != 0 ]] && { (( ${+FORCE_COLOR} )) || [[ -t 1 ]]; }; then colour=1; fi
  exec awk -v offset="$offset" -v bottom="$bottom" -v rows="$(( height - 1 ))" -v colour="$colour" '
    { lines[NR] = $0 }
    END {
      max = NR > rows ? NR - rows : 0
      if (bottom || offset > max) offset = max
      end = offset + rows < NR ? offset + rows : NR
      reset = colour ? sprintf("%c[0m", 27) : ""
      dim = colour ? sprintf("%c[38;2;115;122;162m", 27) : ""
      printf "%s", reset
      for (i = 1; i <= offset; i++) {
        line = lines[i]
        while (match(line, /\033\[[0-9;]*m/)) {
          printf "%s", substr(line, RSTART, RLENGTH)
          line = substr(line, RSTART + RLENGTH)
        }
      }
      for (i = offset + 1; i <= end; i++) printf "%s%s", lines[i], (i < end ? "\n" : "")
      printf "%s", reset
      if (NR > rows) printf "\n%s%d–%d / %d%s%s", dim, offset + 1, end, NR, (bottom ? " · following" : ""), reset
      printf "\n"
    }
  ' "$pane"
elif [[ $action == move || $action == clamp ]]; then
  (( height >= 2 )) || height=24
  rows=$(( height - 1 ))
  total=$(awk 'END { print NR }' "$pane") || exit 1
  max=$(( total > rows ? total - rows : 0 ))
  (( bottom || offset > max )) && offset=$max
  if [[ $action == move ]]; then
    delta=0
    case $move in
      up) delta=-1 ;; down) delta=1 ;; wheel-up) delta=-3 ;; wheel-down) delta=3 ;;
      page-up) delta=$(( -rows )) ;; page-down) delta=$rows ;;
      top) offset=0 ;; bottom) offset=$max ;;
      *) print -u2 'program_viewport: unknown movement'; exit 2 ;;
    esac
    offset=$(( offset + delta ))
    (( offset < 0 )) && offset=0
    (( offset > max )) && offset=$max
    bottom=0
    [[ $move == bottom ]] || (( delta > 0 && offset == max )) && bottom=1
  fi
  print -r -- "$offset $bottom" > "$state.$$" && mv -f "$state.$$" "$state" || exit 1
  [[ $action == move ]] && print -r -- 'refresh-preview'
else
  print -u2 'usage: program_viewport.zsh render|clamp|move <cache> [key movement]'
  exit 2
fi
exit 0
