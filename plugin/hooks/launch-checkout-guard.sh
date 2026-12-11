#!/usr/bin/env bash
# launch-checkout-guard.sh: Claude Code SessionStart hook (the Orbit plugin). Never blocks.
#
# Claude Code reads .claude/settings.json and .claude/hooks/* from the checkout a session is
# LAUNCHED in, at whatever commit that checkout sits on. If a project's main checkout is left on a
# stale branch, every session started there silently runs without the hooks merged to its base
# branch since.
#
# This hook is the missing alarm. When the launch checkout is the MAIN checkout (not a linked
# worktree) of a repository that has adopted Orbit, and it is either off the project's base branch
# (branches.base in .orbit/config.json) or behind origin/<base>, it injects a loud warning into the
# session's context. It fixes nothing itself: switching branches from a hook could clobber
# uncommitted work.
#
# Linked worktrees are exempt: they are supposed to be on feature branches. A repository without an
# Orbit config is left alone. Set ORBIT_LAUNCH_GUARD_SKIP=1 for a deliberate off-base launch.
#
# Spec: tests/hooks/launch-checkout-guard.test.sh.

cat >/dev/null 2>&1 || true   # drain the hook payload; nothing in it is needed

[ "${ORBIT_LAUNCH_GUARD_SKIP:-}" = "1" ] && exit 0
# A cloud Claude Code session works on its own session branch by design (plugin/lib/cloud.mjs, docs/CLOUD.md).
[ "${ORBIT_CLOUD:-}" = "1" ] && exit 0
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && [ "${ORBIT_CLOUD:-}" != "0" ] && exit 0

# Repo top level, not the session launch directory (which may be a subdirectory).
ROOT="$(git -C "${CLAUDE_PROJECT_DIR:-$PWD}" rev-parse --show-toplevel 2>/dev/null || printf %s "${CLAUDE_PROJECT_DIR:-$PWD}")"
git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

# Linked worktree? Its --git-dir lives under the main checkout's --git-common-dir.
GIT_DIR_REL="$(git -C "$ROOT" rev-parse --git-dir 2>/dev/null)" || exit 0
COMMON_REL="$(git -C "$ROOT" rev-parse --git-common-dir 2>/dev/null)" || exit 0
GIT_DIR_ABS="$(cd "$ROOT" && cd "$GIT_DIR_REL" 2>/dev/null && pwd -P)"
COMMON_ABS="$(cd "$ROOT" && cd "$COMMON_REL" 2>/dev/null && pwd -P)"
[ -n "$GIT_DIR_ABS" ] && [ -n "$COMMON_ABS" ] && [ "$GIT_DIR_ABS" != "$COMMON_ABS" ] && exit 0

# Only an adopted repository has a base branch to be on.
[ -f "$ROOT/.orbit/config.json" ] || exit 0
PLUGIN="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
EXPECTED="${ORBIT_LAUNCH_GUARD_BRANCH:-$(node "$PLUGIN/lib/config.mjs" get base "$ROOT" 2>/dev/null)}"
[ -n "$EXPECTED" ] || exit 0
UPSTREAM="${ORBIT_LAUNCH_GUARD_UPSTREAM:-origin/$EXPECTED}"

BRANCH="$(git -C "$ROOT" branch --show-current 2>/dev/null)"
BEHIND=0
if git -C "$ROOT" rev-parse --verify -q "$UPSTREAM" >/dev/null 2>&1; then
  BEHIND="$(git -C "$ROOT" rev-list --count "HEAD..$UPSTREAM" 2>/dev/null || echo 0)"
fi
case "$BEHIND" in ''|*[!0-9]*) BEHIND=0 ;; esac

if [ "$BRANCH" = "$EXPECTED" ] && [ "$BEHIND" -eq 0 ]; then
  exit 0
fi

WHERE="$BRANCH"
[ -n "$WHERE" ] || WHERE="detached HEAD"
HEAD_SHA="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null)"
HEAD_DATE="$(git -C "$ROOT" log -1 --format=%cs HEAD 2>/dev/null)"

MSG="LAUNCH CHECKOUT WARNING: $ROOT is on '$WHERE' at $HEAD_SHA ($HEAD_DATE), $BEHIND commit(s) behind $UPSTREAM. \
Claude Code loaded .claude/settings.json and .claude/hooks/* from THIS checkout at THIS commit, so any hook, guard or rule merged to $EXPECTED since is NOT active in this session. \
Worktrees created with worktree.baseRef=head also fork from this commit. \
Tell the user at the start of your first reply. Recovery, from a session that is NOT inside a worktree job and only if the checkout is clean: git -C $ROOT checkout $EXPECTED && git -C $ROOT pull --ff-only origin $EXPECTED . \
Set ORBIT_LAUNCH_GUARD_SKIP=1 only for a deliberate non-$EXPECTED launch."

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
