# shellcheck shell=bash
# shellcheck disable=SC1091,SC3054
if [ -n "${BASH_VERSION:-}" ]; then
  OPS_FZF_HELP_VIEW="$(dirname "${BASH_SOURCE[0]}")/help_view.mjs"
  . "$(dirname "${BASH_SOURCE[0]}")/style.sh"
elif [ -n "${ZSH_VERSION:-}" ]; then
  eval 'OPS_FZF_HELP_VIEW="${${(%):-%x}:A:h}/help_view.mjs"'
  eval '. "${${(%):-%x}:A:h}/style.sh"'
else
  OPS_FZF_HELP_VIEW="${OPS_DIR:-${ORBIT_OPS:?set OPS_DIR when sourcing from plain sh}}/help_view.mjs"
  . "${OPS_DIR:-${ORBIT_OPS:?set OPS_DIR when sourcing from plain sh}}/style.sh"
fi
# A clicked key hint runs its key (fzf_click.sh, beside the help view).
OPS_FZF_CLICK="${OPS_FZF_HELP_VIEW%/*}/fzf_click.sh"

# fzf_style.sh: the one shared fzf style for every Ops picker
# Sourced by ops/agents.zsh (zsh) and by a project's own bash pickers (bash 3.2: its refresh command), so it only uses
# shell that both read the same way. A picker never passes layout, colour, border, header, key-hint
# or preview-window flags to fzf itself: it calls ops_fzf with its content, and
# tests/ops-ui.test.mjs fails if one sets those itself (docs/OPS-MENU.md).
#
#   ops_fzf [style options] -- [behaviour flags]      (--opt value and --opt=value both work)
#     --title T     what the picker lists, on the top border
#     --prompt P    prompt word; the style adds " › "
#     --header H    context above the list (several lines and ANSI colour are fine)
#     --keys K      this picker's own keys, comma separated "key action" pairs; the style adds the
#                   keys its mode shares (↑↓ move, type to filter, tab mark, ...) and draws the line
#                   File-backed views pass "o open file" here and bind o without accepting or aborting.
#     --preview C   command for the preview pane
#     --size S      preview pane: wide | half (default) | narrow | tip (a bar under the list)
#     --wrap W      preview lines: yes (default; fzf cuts a long line anywhere and continues it after ↳) |
#                   no (the preview wraps its own text at $FZF_PREVIEW_COLUMNS, as Program status does)
#     --mode M      pick (default) | multi (tab marks rows) | view (read only, no input line)
#                   | menu (no input line: rows are picked with the arrows and enter, or number keys the
#                   picker binds after --) | input (a text box with no list; prints what was typed)
#   After --, only behaviour flags: --delimiter, --with-nth, --no-sort, --track, --bind, --ghost, ...
#   Needs fzf 0.73 or later: --gutter is 0.66, and the wt picker's --id-nth and every(N) are 0.71 and 0.73.
#   An older fzf exits 2 on an unknown option; ops_fzf then says so rather than leaving a blank menu.

# Colours: the Ghostty theme (theme = TokyoNight Night in the Ghostty config); the border is
# its split-divider-color. bg:-1 keeps each pane's AGENT_TINT showing through.

# Every picker starts with exactly these flags (no typeset/local: agents.zsh is sourced inside
# functions, where either would make this local to them).
[ -z "${NO_COLOR:-}" ] || OPS_FZF_COLORS=bw
OPS_FZF_STYLE=(
  --ansi --layout=reverse --height=100% --border=rounded --border-label-pos=3
  --info=inline-right "--pointer=$OPS_GLYPH_POINTER" "--marker=$OPS_GLYPH_OK" --highlight-line --footer-border=line
  "--gutter= "   # blank: fzf's default ▌ would draw a bar down every row over the transparent bg
  "--color=$OPS_FZF_COLORS"
)

ops_fzf() {
  local title='' word='' header='' keys='' preview='' size=half mode=pick hints='' pw='' wrap=yes wr   # word, not prompt: zsh's $prompt is PS1
  local opt val
  # fzf draws on the terminal, but its reloads, previews and footers write to it through pipes: they keep the
  # styles unless the caller chose otherwise (FORCE_COLOR=0, or NO_COLOR, which still wins).
  local -x FORCE_COLOR=${FORCE_COLOR-1}
  while [ $# -gt 0 ]; do
    case $1 in
      --) shift; break ;;
      --title=*|--prompt=*|--header=*|--keys=*|--preview=*|--size=*|--mode=*|--wrap=*)
        opt=${1%%=*}; val=${1#*=}; shift ;;
      --title|--prompt|--header|--keys|--preview|--size|--mode|--wrap)
        [ $# -ge 2 ] || { printf 'ops_fzf: %s needs a value\n' "$1" >&2; return 2; }
        opt=$1; val=$2; shift 2 ;;
      *) printf 'ops_fzf: unknown style option %s (behaviour flags go after --)\n' "$1" >&2; return 2 ;;
    esac
    case $opt in
      --title) title=$val ;; --prompt) word=$val ;; --header) header=$val ;; --keys) keys=$val ;;
      --preview) preview=$val ;; --size) size=$val ;; --mode) mode=$val ;; --wrap) wrap=$val ;;
    esac
  done

  local -a args help_binds
  help_binds=()
  args=("${OPS_FZF_STYLE[@]}" "--prompt=${word:+$word }› ")
  case $mode in
    pick)  hints='↑↓ move · type to filter' ;;
    multi) hints='↑↓ move · type to filter · tab mark · ctrl-a mark all'
           args+=(--multi --bind=ctrl-a:select-all) ;;
    view)  hints='↑↓ move'; args+=(--no-input) ;;
    menu)  hints='↑↓ move'; args+=(--no-input) ;;
    input) hints=''; args+=(--no-info --bind=enter:print-query) ;;
    *) printf 'ops_fzf: unknown mode %s\n' "$mode" >&2; return 2 ;;
  esac
  keys=${keys//, /,}
  [ -n "$keys" ] && hints="${hints:+$hints · }${keys//,/ · }"
  # Help is the last hint we drop, even when movement hints cannot fit. Keep it on resize too.
  case ",$keys," in
    *',? '*|*',?,'*)
      local -x OPS_HELP_VIEW="$OPS_FZF_HELP_VIEW" OPS_HELP_HINTS="${hints// · /,}"
      local -x OPS_HELP_SIZE=none
      [ -z "$preview" ] || OPS_HELP_SIZE=$size
      local help_width=${FZF_COLUMNS:-${COLUMNS:-0}}
      hints=$(node "$OPS_HELP_VIEW" footer "$help_width" "$OPS_HELP_HINTS" "$OPS_HELP_SIZE")
      help_binds+=('--bind=resize:+transform-footer:node "$OPS_HELP_VIEW" footer "$FZF_COLUMNS" "$OPS_HELP_HINTS" "$OPS_HELP_SIZE"') ;;
  esac
  [ -n "$title" ] && args+=("--border-label= $title ")
  [ -n "$header" ] && args+=("--header=$header")
  [ -n "$hints" ] && args+=("--footer=$hints")
  # Every hint is clickable: a click on a hint's word does what its key does (fzf_click.sh prints trigger(<key>)), and a
  # hint with no key of its own does nothing. The hints go to the click handler in the environment, as fzf shows them.
  local -x OPS_FZF_HINTS="$hints"
  [ -n "$hints" ] && args+=("--bind=click-footer:transform:sh '$OPS_FZF_CLICK'")
  if [ -n "$preview" ]; then
    case $wrap in
      yes) wr=wrap ;; no) wr=nowrap ;;
      *) printf 'ops_fzf: unknown preview wrap %s\n' "$wrap" >&2; return 2 ;;
    esac
    case $size in
      wide)   pw="right,62%,$wr,border-left" ;;
      half)   pw="right,50%,$wr,border-left" ;;
      narrow) pw="right,40%,$wr,border-left" ;;
      tip)    pw="bottom,7,$wr,border-top" ;;
      *) printf 'ops_fzf: unknown preview size %s\n' "$size" >&2; return 2 ;;
    esac
    # a side pane under 40 columns (a narrow split, like the Ops dev pane) drops under the list
    [ "$size" = tip ] || pw="$pw,<40(down,50%,$wr,border-top)"
    args+=("--preview=$preview" "--preview-window=$pw")
  fi

  # Personal FZF_DEFAULT_OPTS never restyle an Ops picker. An input box has no list to read.
  # help_binds is empty without a ? key, and bash 3.2 under a caller's set -u calls that unbound: expand it guarded.
  local rc=0
  if [ "$mode" = input ]; then
    FZF_DEFAULT_OPTS='' FZF_DEFAULT_OPTS_FILE='' fzf "${args[@]}" "$@" ${help_binds[@]+"${help_binds[@]}"} </dev/null || rc=$?
  else
    FZF_DEFAULT_OPTS='' FZF_DEFAULT_OPTS_FILE='' fzf "${args[@]}" "$@" ${help_binds[@]+"${help_binds[@]}"} || rc=$?
  fi
  [ "$rc" -eq 2 ] && printf 'ops_fzf: fzf %s failed; the Ops pickers need fzf 0.73 or later (brew upgrade fzf)\n' \
    "$(fzf --version 2>/dev/null | cut -d' ' -f1)" >&2
  return "$rc"
}
