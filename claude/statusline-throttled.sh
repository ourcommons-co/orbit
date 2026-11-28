#!/bin/bash
# Throttled wrapper around `ccusage statusline` (measurements: 2026-11-26).
# Orbit installs it at ~/.claude/statusline-throttled.sh and sets statusLine.command.
# ccusage 20.0.26 over 1.06 GB in 538 transcripts: 1.06 s wall, 116 MB peak RSS,
# 15.7 MB launcher footprint; nine sessions saw eight 0.5-1.9 s runs in 20 minutes.
# The earlier report's minutes-long runs were not reproduced, but slow runs must
# not restart continuously as different sessions' 300-second caches expire.
# Serve each session's last line while one machine-wide lock refreshes in the
# background. After a completed run of R seconds, machine-wide spacing from its
# end is min(3600, max(0, 10*R - 300)) seconds: the normal TTL absorbs quick runs,
# a 200 s run waits 1700 s (about 11% duty), and spacing never exceeds one hour.
# Above the ceiling, duty can exceed a tenth; the ceiling bounds added staleness,
# not tool runtime or how long a session waits for a draw and the shared lock.
# An unrecorded crash retains only the existing 600-second stale-lock recovery.
#
# Revert: set statusLine.command back to "ccusage statusline" in
# ~/.claude/settings.json.

umask 077
TTL=300
INPUT=$(cat)

# Save the plan's rate limits Claude Code hands the status line (5-hour and 7-day windows, used percentage and
# reset), for Ops → TOKENS (ops/tokens.mjs): nowhere else on disk holds them.
LIMITS="$HOME/.cache/orbit/claude-rate-limits.json"
if RL=$(printf '%s' "$INPUT" | jq -ce 'select(.rate_limits != null) | {at: (now | floor), rate_limits}' 2>/dev/null); then
  if [ ! -L "${LIMITS%/*}" ] && mkdir -p "${LIMITS%/*}"; then
    RATE_TMP=$(mktemp "${LIMITS%/*}/.rate.XXXXXX") || exit 1
    if printf '%s\n' "$RL" > "$RATE_TMP"; then mv -f "$RATE_TMP" "$LIMITS"; else rm -f "$RATE_TMP"; fi
  fi
fi
SID=$(printf '%s' "$INPUT" | jq -r '.session_id // "default"' 2>/dev/null)
case "$SID" in *[!a-zA-Z0-9_-]*|'') SID=default ;; esac
[ ${#SID} -le 128 ] || SID=default
DIR="$HOME/.cache/orbit-statusline"
umask 077
[ ! -L "$DIR" ] || exit 1
mkdir -p "$DIR" || exit 1
chmod 700 "$DIR" || exit 1
CACHE="$DIR/$SID.txt"
LOCK="$DIR/refresh.lock"
STAMP="$DIR/refresh.duration"
NOW=$(date +%s)

# Try GNU first: failed BSD-style stat on GNU can emit filesystem data to stdout.
mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1"; }
age_of() { [ -e "$1" ] && echo $(( NOW - $(mtime "$1") )) || echo 999999; }

# A malformed or missing completion record must not suppress refreshes.
spacing_ready() {
  local duration spacing age
  duration=$(cat "$STAMP" 2>/dev/null) || return 0
  case "$duration" in *[!0-9]*|'') return 0 ;; esac
  [ ${#duration} -le 8 ] || return 0
  spacing=$(( 10 * 10#$duration - TTL ))
  [ "$spacing" -gt 0 ] || return 0
  [ "$spacing" -le 3600 ] || spacing=3600
  age=$(age_of "$STAMP")
  # A clock rollback must not extend the ceiling.
  [ "$age" -lt 0 ] || [ "$age" -ge "$spacing" ]
}

# A refresh that died without releasing its lock must not block refreshes forever.
[ "$(age_of "$LOCK")" -gt 600 ] && rmdir "$LOCK" 2>/dev/null

if [ "$(age_of "$CACHE")" -ge "$TTL" ] && spacing_ready && mkdir "$LOCK" 2>/dev/null; then
  (
    trap 'rmdir "$LOCK" 2>/dev/null' EXIT
    # Another draw may have read the old stamp just before the previous lock released.
    NOW=$(date +%s)
    spacing_ready || exit 0
    STARTED=$(date +%s)
    TEMP=$(mktemp "$DIR/refresh.XXXXXX") || exit 1
    if printf '%s' "$INPUT" | ccusage statusline > "$TEMP" 2>/dev/null && [ -s "$TEMP" ]; then
      mv "$TEMP" "$CACHE"
    else
      rm -f "$TEMP"
    fi
    # Failed commands also consumed resources; publish only after the command ends,
    # atomically and while holding the lock. A killed wrapper leaves no new stamp.
    ELAPSED=$(( $(date +%s) - STARTED ))
    [ "$ELAPSED" -ge 0 ] || ELAPSED=0
    STAMP_TMP=$(mktemp "$DIR/duration.XXXXXX") || exit 1
    if printf '%s\n' "$ELAPSED" > "$STAMP_TMP"; then
      mv -f "$STAMP_TMP" "$STAMP"
    else
      rm -f "$STAMP_TMP"
    fi
  ) </dev/null >/dev/null 2>&1 &
  disown 2>/dev/null
fi

if [ -s "$CACHE" ]; then cat "$CACHE"; else echo "ccusage: computing..."; fi

# The durable plan segment (docs/OPS-MENU.md, "PLAN: the agent tab's durable plan"): the worktree's plan record
# rendered on every draw (ops/durable_plan_view.mjs --once --compact: a bounded local read, no observer, no gh),
# outside the ccusage cache above, so a plan revision shows at the next draw while usage keeps its TTL. Nothing is
# printed for a worktree without a plan, and no node starts on a machine that never made one. Orbit is found
# through ORBIT_HOME (the ~/.zshrc block) or the plugin marketplace. ORBIT_PLAN_STATUSLINE=0 leaves it out.
plan_segment() {
  [ "${ORBIT_PLAN_STATUSLINE:-1}" != 0 ] || return 0
  [ -d "$HOME/.local/state/orbit/plans" ] || return 0
  local cwd orbit
  cwd=$(printf '%s' "$INPUT" | jq -r '.workspace.current_dir // .cwd // empty' 2>/dev/null)
  [ -n "$cwd" ] && [ -d "$cwd" ] || return 0
  orbit=${ORBIT_HOME:-}
  [ -f "$orbit/ops/durable_plan_view.mjs" ] || orbit=$(jq -r '.orbit.source.path // empty' "$HOME/.claude/plugins/known_marketplaces.json" 2>/dev/null)
  [ -f "$orbit/ops/durable_plan_view.mjs" ] || return 0
  node "$orbit/ops/durable_plan_view.mjs" --once --compact --no-pr --cwd "$cwd" --width "${COLUMNS:-120}" 2>/dev/null
  return 0
}
plan_segment
