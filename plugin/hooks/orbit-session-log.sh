#!/usr/bin/env bash
# orbit-session-log.sh: Claude Code Stop hook wrapper (the Orbit plugin). Never blocks.
# Logs every session, adopted repository or not: the log is the machine's, not a project's
# (~/.claude/logs/orbit-sessions.jsonl; orbit sessions rolls it up).
PY="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}/hooks/orbit-session-log.py"
if [ -f "$PY" ] && command -v python3 >/dev/null 2>&1; then
  python3 "$PY" || true
else
  cat >/dev/null 2>&1 || true
fi
exit 0
