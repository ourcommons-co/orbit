#!/usr/bin/env bash
# worktree-isolation-guard.sh: Claude Code SessionStart hook (the Orbit plugin). Never blocks.
#
# The harness rule "cwd already under .claude/worktrees/ means isolated, skip EnterWorktree" cannot
# tell a session's OWN worktree from another lane's: background jobs launched with their cwd inside
# another lane's worktree skip isolation, and are safe only while their briefs name the real worktree
# and every command uses an absolute cd.
#
# A session owns an unheld linked worktree it starts in: the claim hook locks it at SessionStart, even
# when its launcher is outside Orbit. Report it as its own whichever hook runs first. A lock already
# belonging to this session (orbit:session=<id>[@<pid>]), a launch reservation (orbit:launch=), or a claimable
# session lock (its pid is this Claude process, or has ended) is also its own. A held or foreign worktree
# keeps the launch notice. A repository without an Orbit config is left alone.
#
# Set ORBIT_WORKTREE_GUARD_SKIP=1 when launching into a worktree on purpose.
# Spec: tests/hooks/worktree-isolation-guard.test.sh

PAYLOAD="$(cat 2>/dev/null || true)"   # only session_id is read from it
SID="$(printf '%s' "$PAYLOAD" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("session_id") or "")' 2>/dev/null || true)"
[ "${ORBIT_WORKTREE_GUARD_SKIP:-}" = "1" ] && exit 0

LAUNCH="${CLAUDE_PROJECT_DIR:-$PWD}"
ROOT="$(git -C "$LAUNCH" rev-parse --show-toplevel 2>/dev/null)" || exit 0
[ -f "$ROOT/.orbit/config.json" ] || exit 0
GIT_DIR_ABS="$(cd "$ROOT" && cd "$(git rev-parse --git-dir 2>/dev/null)" 2>/dev/null && pwd -P)"
COMMON_ABS="$(cd "$ROOT" && cd "$(git rev-parse --git-common-dir 2>/dev/null)" 2>/dev/null && pwd -P)"
# The main checkout is not a linked worktree: nothing to say.
[ -n "$GIT_DIR_ABS" ] && [ -n "$COMMON_ABS" ] && [ "$GIT_DIR_ABS" != "$COMMON_ABS" ] || exit 0

ROOT_ABS="$(cd "$ROOT" && pwd -P)"
BRANCH="$(git -C "$ROOT" branch --show-current 2>/dev/null)"
[ -n "$BRANCH" ] || BRANCH="detached HEAD"
LOCK="$(git -C "$ROOT" worktree list --porcelain 2>/dev/null | awk -v wt="$ROOT_ABS" '
  $1 == "worktree" { cur = substr($0,10) }
  $1 == "locked" && cur == wt { $1 = ""; sub(/^ /, ""); print (length($0) ? $0 : "(no reason)"); exit }')"

# The Claude process this hook runs under: the parent, or past a shell that did not exec this script.
CPID="$PPID"
case "$(LC_ALL=C ps -o comm= -p "$CPID" 2>/dev/null)" in
  sh|bash|zsh|dash|ksh|-sh|-bash|-zsh|*/sh|*/bash|*/zsh|*/dash|*/ksh) CPID="$(ps -o ppid= -p "$CPID" 2>/dev/null | tr -d ' ')" ;;
esac
# An Orbit session lock: orbit:session=<id>[@<pid>] (plugin/lib/worktree-owner.mjs).
LOCK_SID=""; LOCK_PID=""
case "$LOCK" in
  orbit:session=*)
    LOCK_SID="${LOCK#orbit:session=}"
    case "${LOCK_SID##*@}" in
      "$LOCK_SID"|""|0*|*[!0-9]*) ;;
      *) LOCK_PID="${LOCK_SID##*@}"; LOCK_SID="${LOCK_SID%@*}" ;;
    esac ;;
esac
# An unheld start worktree, one locked to this session (worktree-claim.mjs), reserved by its launcher, or claimable
# (locked by this Claude process before /clear, or by one that has ended; the claim hook takes it over) is its own.
if [ -z "$LOCK" ] || { [ -n "$SID" ] && [ -n "$LOCK_SID" ] && [ "$LOCK_SID" = "$SID" ]; } || [ "${LOCK#orbit:launch=}" != "$LOCK" ] ||
   { [ -n "$LOCK_PID" ] && { [ "$LOCK_PID" = "$CPID" ] || ! ps -p "$LOCK_PID" >/dev/null 2>&1; }; }; then
  MSG="WORKTREE: this session works in its own worktree, $ROOT_ABS (branch '$BRANCH'), locked to it by Orbit. Work here."
  if command -v python3 >/dev/null 2>&1; then
    MSG="$MSG" python3 -c 'import json,os; print(json.dumps({"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":os.environ["MSG"]}}))' 2>/dev/null || true
  fi
  exit 0
fi

MSG="WORKTREE LAUNCH NOTICE: this session was launched inside an existing linked worktree, $ROOT_ABS (branch '$BRANCH'), which this session did not create. \
A working directory under .claude/worktrees/ is NOT proof that you are isolated: it may be another lane's worktree. \
Unless your task explicitly names this worktree or branch as yours, create your own (EnterWorktree, or the project's own worktree script) before editing, and never commit, stash or switch branches here."
if [ -n "$LOCK" ]; then
  MSG="$MSG This worktree is LOCKED ($LOCK): another session has claimed it."
fi
MSG="$MSG (Orbit's worktree-isolation guard; set ORBIT_WORKTREE_GUARD_SKIP=1 for a deliberate launch here.)"

if command -v python3 >/dev/null 2>&1; then
  MSG="$MSG" python3 - <<'PY' 2>/dev/null || true
import json, os
print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": os.environ["MSG"]}}))
PY
else
  ESC="$(printf '%s' "$MSG" | sed 's/\\/\\\\/g; s/"/\\"/g')"
  printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"%s"}}\n' "$ESC"
fi
exit 0
