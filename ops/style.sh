# shellcheck shell=sh
# Shared TokyoNight palette and terminal vocabulary. Source from sh, bash 3.2 or zsh.
OPS_HEX_ACCENT='#7dcfff'
OPS_HEX_OK='#9ece6a'
OPS_HEX_WARN='#e0af68'
OPS_HEX_FAIL='#ff9e64'
OPS_HEX_INPUT='#f7768e'
OPS_HEX_INFO='#7aa2f7'
OPS_HEX_DIM='#737aa2'
OPS_HEX_FOREGROUND='#c0caf5'
OPS_HEX_SECONDARY='#a9b1d6'
export OPS_HEX_SECONDARY
OPS_HEX_SELECTED='#292e42'
OPS_HEX_SPINNER='#bb9af7'
OPS_HEX_BORDER='#3b4261'
# A background band (the Morse console's NOW strip and question events, ops/morse_home.mjs onBackground).
OPS_HEX_BAND='#16161e'
OPS_FZF_COLORS='fg:#c0caf5,bg:-1,hl:#ff9e64,fg+:#c0caf5,bg+:#292e42,hl+:#ff9e64,gutter:-1,query:#c0caf5:regular,prompt:#7dcfff,pointer:#7dcfff,marker:#9ece6a,spinner:#bb9af7,info:#737aa2,header:#7aa2f7,border:#3b4261,label:#7aa2f7,scrollbar:#3b4261,separator:#3b4261,preview-border:#3b4261,preview-label:#7aa2f7,footer:#737aa2,footer-border:#3b4261,ghost:#737aa2'

# Colour follows ops/style.mjs: a nonempty NO_COLOR turns it off, FORCE_COLOR=0 off and any other FORCE_COLOR on,
# else stdout being a terminal decides. Read once, here: the $(ops_sgr ...) substitutions below always write to a pipe.
OPS_COLOR=
if [ -z "${NO_COLOR:-}" ] && [ "${FORCE_COLOR:-}" != 0 ]; then
  if [ -n "${FORCE_COLOR+set}" ] || [ -t 1 ]; then OPS_COLOR=1; fi
fi
# git --color for the previews follows the same decision, so an unforced pipe gets no git colour either; a picker's
# preview child sources this again under ops_fzf's FORCE_COLOR and keeps it.
OPS_GIT_COLOR=never
[ -z "$OPS_COLOR" ] || OPS_GIT_COLOR=always

ops_sgr() {
  [ -n "$OPS_COLOR" ] && printf '\033[%sm' "$1"
  return 0
}

OPS_CLEAR_LINE=$(printf '\033[K')
# XTWINOPS 16, the cell size in pixels (the answer is ESC[6;<height>;<width>t): Ops sizes the Morse split by it.
# shellcheck disable=SC2034 # read by ops/ops_menu.zsh _ops_morse_split, which sources this file
OPS_QUERY_CELL_SIZE=$(printf '\033[16t')
OPS_SGR_0=$(ops_sgr "0")
OPS_SGR_1=$(ops_sgr "1")
OPS_SGR_1_32=$(ops_sgr "1;32")
OPS_SGR_1_33=$(ops_sgr "1;33")
OPS_SGR_1_35=$(ops_sgr "1;35")
OPS_SGR_1_36=$(ops_sgr "1;36")
OPS_SGR_1_7_35=$(ops_sgr "1;7;35")
OPS_SGR_1_7_36=$(ops_sgr "1;7;36")
OPS_SGR_2=$(ops_sgr "2")
OPS_SGR_22=$(ops_sgr "22")
OPS_SGR_32=$(ops_sgr "32")
OPS_SGR_33=$(ops_sgr "33")
OPS_SGR_34=$(ops_sgr "34")
OPS_SGR_35=$(ops_sgr "35")
OPS_SGR_36=$(ops_sgr "36")
OPS_SGR_37=$(ops_sgr "37")
OPS_SGR_7=$(ops_sgr "7")
OPS_SGR_93=$(ops_sgr "93")
OPS_SGR_95=$(ops_sgr "95")
OPS_SGR_96=$(ops_sgr "96")
OPS_ACCENT=$OPS_SGR_36
OPS_OK=$OPS_SGR_32
OPS_WARN=$(ops_sgr "38;2;224;175;104")
OPS_FAIL=$(ops_sgr "38;2;255;158;100")
OPS_INPUT=$(ops_sgr "38;2;247;118;142")
OPS_BOLD_INPUT=$(ops_sgr "1;38;2;247;118;142")
OPS_INFO=$OPS_SGR_34
# Semantic secondary text has an explicit foreground; OPS_SGR_2 remains literal faint.
OPS_DIM=$(ops_sgr "38;2;115;122;162")
OPS_BOLD=$OPS_SGR_1
OPS_REVERSE=$OPS_SGR_7
OPS_RESET=$OPS_SGR_0
OPS_UNDIM=$(ops_sgr "22;39")
OPS_SPINNER_COLOR=$OPS_SGR_35
OPS_FOREGROUND=$OPS_SGR_37
OPS_BRIGHT_WARN=$OPS_WARN
OPS_BRIGHT_SPINNER=$OPS_SGR_95
OPS_BRIGHT_ACCENT=$OPS_SGR_96
OPS_BOLD_FAIL=$(ops_sgr "1;38;2;255;158;100")
OPS_BOLD_OK=$OPS_SGR_1_32
OPS_BOLD_WARN=$(ops_sgr "1;38;2;224;175;104")
OPS_BOLD_SPINNER=$OPS_SGR_1_35
OPS_BOLD_ACCENT=$OPS_SGR_1_36
OPS_REVERSE_FAIL=$(ops_sgr "1;7;38;2;255;158;100")
OPS_REVERSE_SPINNER=$OPS_SGR_1_7_35
OPS_REVERSE_ACCENT=$OPS_SGR_1_7_36
OPS_DIM_FAIL=$(ops_sgr "2;38;2;255;158;100")
OPS_MUTED=$(ops_sgr "90")
OPS_GLYPH_PHASE='▸'
OPS_GLYPH_OK='✓'
OPS_GLYPH_FAIL='✗'
OPS_GLYPH_IDLE='○'
OPS_GLYPH_WARN='⚠'
OPS_GLYPH_POINTER='▶'
OPS_SPINNER='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
ops_frame() {
  case $(( $1 % 10 )) in
    0) printf '⠋' ;; 1) printf '⠙' ;; 2) printf '⠹' ;; 3) printf '⠸' ;; 4) printf '⠼' ;;
    5) printf '⠴' ;; 6) printf '⠦' ;; 7) printf '⠧' ;; 8) printf '⠇' ;; *) printf '⠏' ;;
  esac
}
export OPS_ACCENT OPS_OK OPS_WARN OPS_FAIL OPS_INFO OPS_DIM OPS_BOLD OPS_REVERSE OPS_RESET OPS_UNDIM OPS_FZF_COLORS OPS_SPINNER OPS_GLYPH_PHASE OPS_GLYPH_OK OPS_GLYPH_FAIL OPS_GLYPH_IDLE OPS_GLYPH_WARN OPS_GLYPH_POINTER
export OPS_HEX_ACCENT OPS_HEX_OK OPS_HEX_WARN OPS_HEX_FAIL OPS_HEX_INFO OPS_HEX_DIM OPS_HEX_FOREGROUND OPS_HEX_SELECTED OPS_HEX_SPINNER OPS_HEX_BORDER OPS_HEX_BAND OPS_FZF_COLORS OPS_CLEAR_LINE OPS_SGR_0 OPS_SGR_1 OPS_SGR_1_32 OPS_SGR_1_33 OPS_SGR_1_35 OPS_SGR_1_36 OPS_SGR_1_7_35 OPS_SGR_1_7_36 OPS_SGR_2 OPS_SGR_22 OPS_SGR_32 OPS_SGR_33 OPS_SGR_34 OPS_SGR_35 OPS_SGR_36 OPS_SGR_37 OPS_SGR_7 OPS_SGR_93 OPS_SGR_95 OPS_SGR_96 OPS_ACCENT OPS_OK OPS_WARN OPS_FAIL OPS_INFO OPS_DIM OPS_BOLD OPS_REVERSE OPS_RESET OPS_UNDIM OPS_GLYPH_PHASE OPS_GLYPH_OK OPS_GLYPH_FAIL OPS_GLYPH_IDLE OPS_GLYPH_WARN OPS_GLYPH_POINTER OPS_SPINNER
export OPS_RESET OPS_BOLD OPS_DIM OPS_UNDIM OPS_FAIL OPS_OK OPS_WARN OPS_INFO OPS_SPINNER_COLOR OPS_ACCENT OPS_FOREGROUND OPS_REVERSE OPS_BRIGHT_WARN OPS_BRIGHT_SPINNER OPS_BRIGHT_ACCENT OPS_BOLD_FAIL OPS_BOLD_OK OPS_BOLD_WARN OPS_BOLD_SPINNER OPS_BOLD_ACCENT OPS_REVERSE_FAIL OPS_REVERSE_SPINNER OPS_REVERSE_ACCENT OPS_DIM_FAIL OPS_MUTED
export OPS_GIT_COLOR

# The terminal hint keeps its legacy prompt-coded text; styling still goes through these shared roles.
ops_prompt() {
  printf '%s\n' "$1" | sed -e "s/%F{green}/$OPS_OK/g" -e "s/%F{8}/$OPS_MUTED/g" -e "s/%f/$OPS_RESET/g"
}

# ops_wordmark [columns]: no trailing newline, omitted if it cannot fit. Plain sh callers supply OPS_DIR
# (ops_view.sh can use its own directory); bash and zsh locate this module even outside the checkout.
ops_wordmark() (
  if [ -n "${BASH_VERSION:-}" ]; then
    # shellcheck disable=SC3028,SC3054
    wordmark_dir=$(dirname "${BASH_SOURCE[0]}")
  elif [ -n "${ZSH_VERSION:-}" ]; then
    eval 'wordmark_dir=${${(%):-%x}:A:h}'
  else
    wordmark_dir=${OPS_DIR:-${ORBIT_OPS:-$(dirname "$0")}}
  fi
  wordmark_text=$(cat "$wordmark_dir/../assets/wordmark.txt") || return 1
  if [ -n "${1:-}" ]; then
    # All asset glyphs occupy one cell. Remove UTF-8 continuation bytes so this also works in the C locale.
    wordmark_width=$(printf '%s\n' "$wordmark_text" | LC_ALL=C tr -d '\200-\277' | awk 'length > w { w = length } END { print w }')
    [ "$1" -ge "$wordmark_width" ] || return 0
  fi
  printf '%s%s%s' "$OPS_ACCENT" "$wordmark_text" "$OPS_RESET"
)

export OPS_INPUT OPS_BOLD_INPUT OPS_HEX_INPUT
