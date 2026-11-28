# shellcheck shell=bash
# shellcheck disable=SC1091,SC3054
if [ -n "${BASH_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/style.sh"
elif [ -n "${ZSH_VERSION:-}" ]; then
  eval '. "${${(%):-%x}:A:h}/style.sh"'
else
  . "${OPS_DIR:-${ORBIT_OPS:?set OPS_DIR when sourcing from plain sh}}/style.sh"
fi

# progress.sh: phase progress for the long Ops actions, PULL, CLEAN UP, REFRESH and install.sh
# Sourced by ops/agents.zsh (zsh), install.sh and a project's own bash scripts (bash 3.2, set -euo pipefail),
# like fzf_style.sh, so it only uses shell that both read the same way. Every line it prints goes to
# stdout, where the Ops activity log also keeps it; a spinner's frames go only to the terminal
# (/dev/tty, or the file OPS_PROGRESS_TTY names), so no log fills with redraws.
#
#   ops_phase <n> <N> <label>          a phase heading: "▸ n of N · label"
#   ops_count <i> <total>              the counter that starts one item's line: "[ 3/31  10%] " (no newline)
#   ops_spin [--out FILE] <label> <command...>
#                                      run a step whose length is unknown: a spinner and the seconds so far
#                                      on the terminal while it runs, then "✓ label  4s" or
#                                      "✗ label  exit 1 · 4s" and what it printed. --out sends its stdout to
#                                      FILE instead (for a caller that parses it). Returns its exit code.
#   ops_result <text>                  what the Ops completion toast names as the result (written to
#                                      OPS_RESULT_FILE, which the menu sets around each action)

ops_phase() {
  printf "\n${OPS_BOLD}▸ %s of %s · %s${OPS_RESET}\n" "$1" "$2" "$3"
}

ops_count() {
  local i=$1 total=$2 pct=0
  [ "$total" -gt 0 ] && pct=$(( i * 100 / total ))
  printf "${OPS_DIM}[%*d/%d %3d%%]${OPS_RESET} " "${#total}" "$i" "$total" "$pct"
}

ops_spin() (
  local outfile='' label out rc=0 t0 pid tty i=0 f cleanup
  if [ "${1:-}" = --out ]; then outfile=$2; shift 2; fi
  label=$1; shift
  # Isolated options/traps; the animation is backgrounded, never the command. Bash otherwise
  # makes asynchronous commands ignore Ctrl-C, leaving an install running after its caller exits.
  if [ -n "${ZSH_VERSION:-}" ]; then setopt localoptions nomonitor nonotify; fi
  out=$(mktemp "${TMPDIR:-/tmp}/ops-spin.XXXXXX") || return 1
  tty=${OPS_PROGRESS_TTY:-/dev/tty}
  { : >>"$tty"; } 2>/dev/null || tty=''
  t0=$(date +%s)
  (
    while sleep 0.15; do
      [ -n "$tty" ] || continue
      f=$(ops_frame "$i")
      printf "\r${OPS_CLEAR_LINE}  ${OPS_SPINNER_COLOR}%s${OPS_RESET} %s  ${OPS_DIM}%ss${OPS_RESET}" "$f" "$label" "$(( $(date +%s) - t0 ))" >>"$tty"
      i=$(( i + 1 ))
    done
  ) &
  pid=$!
  # Bash 3.2 unwinds locals before EXIT on a signal. Snapshot shell-quoted cleanup arguments
  # rather than asking the trap to read locals that may no longer exist.
  cleanup="kill $pid 2>/dev/null || :; wait $pid 2>/dev/null || :; rm -f -- $(printf '%q' "$out")"
  if [ -n "$tty" ]; then cleanup="$cleanup; printf '\\r%s' $(printf '%q' "$OPS_CLEAR_LINE") >>$(printf '%q' "$tty")"; fi
  # shellcheck disable=SC2064 # expansion now intentionally preserves locals across signal unwinding
  trap "$cleanup" EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  if [ -n "$outfile" ]; then "$@" >"$outfile" 2>"$out" || rc=$?
  else "$@" >"$out" 2>&1 || rc=$?; fi
  kill "$pid" 2>/dev/null || :
  wait "$pid" 2>/dev/null || :
  [ -z "$tty" ] || printf "\r${OPS_CLEAR_LINE}" >>"$tty"
  # shellcheck disable=SC2064 # snapshot the shell-quoted path before locals unwind
  trap "rm -f -- $(printf '%q' "$out")" EXIT
  if [ "$rc" -eq 0 ]; then
    printf "  ${OPS_OK}✓${OPS_RESET} %s  ${OPS_DIM}%ss${OPS_RESET}\n" "$label" "$(( $(date +%s) - t0 ))"
  else
    printf "  ${OPS_FAIL}✗${OPS_RESET} %s  ${OPS_FAIL}exit %s${OPS_RESET} ${OPS_DIM}· %ss${OPS_RESET}\n" "$label" "$rc" "$(( $(date +%s) - t0 ))"
  fi
  [ -s "$out" ] && cat "$out"
  return "$rc"
)

ops_result() {
  local outcome=''
  if [ "${1:-}" = --outcome ]; then
    outcome=${2:-}; shift 2
    case "$outcome" in completed|cancelled|not-performed|failed) ;;
      *) printf 'ops_result: unknown outcome %s\n' "$outcome" >&2; return 2 ;; esac
  fi
  if [ -n "${OPS_RESULT_FILE:-}" ]; then
    if [ -n "$outcome" ]; then printf '%s\t%s\n' "$outcome" "$*" >"$OPS_RESULT_FILE"
    else printf '%s\n' "$*" >"$OPS_RESULT_FILE"; fi
  fi
  return 0
}
