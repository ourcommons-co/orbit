#!/usr/bin/env bash
# memory-index-lint.sh: Claude Code SessionStart hook (the Orbit plugin, docs/MEMORY.md).
# Prints ONE line about the auto-memory index so a session knows when rows are being silently
# dropped by the 25 KB / 200-line loader cap. Never blocks. Only in a repository that has adopted
# Orbit. Full report: orbit memory lint
cat >/dev/null 2>&1 || true   # drain hook stdin
# Repo top level, not the session launch directory: CLAUDE_PROJECT_DIR is wherever the session was
# started, which may be a subdirectory.
ROOT="$(git -C "${CLAUDE_PROJECT_DIR:-$PWD}" rev-parse --show-toplevel 2>/dev/null || printf %s "${CLAUDE_PROJECT_DIR:-$PWD}")"
[ -f "$ROOT/.orbit/config.json" ] || exit 0
LINT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}/scripts/memory-index-lint.mjs"
[ -f "$LINT" ] || exit 0
command -v node >/dev/null 2>&1 || exit 0
(cd "$ROOT" && node "$LINT" --one-line 2>/dev/null) || true
exit 0
