#!/usr/bin/env bash
# orbit-notify.sh: the Codex `notify` program Orbit installs at ~/.codex/orbit-notify.sh.
#
# Codex calls the notify program with ONE trailing JSON argument on `agent-turn-complete`.
# This script appends that payload, tagged `engine: codex`, to the same log the Orbit plugin's
# Claude Code Stop hook writes: ~/.claude/logs/orbit-sessions.jsonl (orbit sessions rolls it up,
# lib/session-rollup.mjs). Only the first user message is kept (200 chars); the
# assistant message is dropped. Append-only; never blocks; always exits 0.
# Each line carries the rollout's latest cumulative token counts when available,
# in four disjoint buckets. Subscription tokens are never priced as dollars.
#
# Chaining: Codex allows a single notify program. Pass `--chain <prog> [args...]` before the
# JSON and this script exec's that program afterwards with the same trailing JSON, so an
# existing notifier (the Codex Computer Use client, say) keeps working. install.sh writes the
# line, with your home folder spelled out because Codex does not expand ~ or $HOME:
#
#   notify = ["<home>/.codex/orbit-notify.sh", "--chain", "<prog>", "turn-ended"]
LOG="$HOME/.claude/logs/orbit-sessions.jsonl"
CHAIN=()
if [ "${1:-}" = "--chain" ]; then
  shift
  while [ $# -gt 1 ]; do CHAIN+=("$1"); shift; done
fi
PAYLOAD="${1:-}"
# A seedling launch names its note and recorder. Keep the normal session log and chained notifier below.
if [ -n "${ORBIT_SEEDLING_RECORDER:-}" ] && [ -n "${ORBIT_SEEDLING_NOTE:-}" ]; then
  node "$ORBIT_SEEDLING_RECORDER" record-session "$PAYLOAD" >/dev/null 2>&1 || true
fi
if [ -n "$PAYLOAD" ] && command -v python3 >/dev/null 2>&1; then
  mkdir -p "$(dirname "$LOG")"
  RECORD_LIB="$(cd "$(dirname "$0")" && pwd)/orbit-session-record.py"
  [ -f "$RECORD_LIB" ] || RECORD_LIB="$(dirname "$0")/../plugin/lib/session_record.py"
  PAYLOAD="$PAYLOAD" LOG="$LOG" RECORD_LIB="$RECORD_LIB" python3 - <<'PY' 2>/dev/null || true
import json, os, datetime, subprocess, runpy, re
append_record = runpy.run_path(os.environ['RECORD_LIB'])['append_record']

def codex_tokens(counts):
    # Match chain/codex.mjs: cached input is included in input_tokens.
    if not isinstance(counts, dict):
        return None
    incoming, outgoing = counts.get('input_tokens'), counts.get('output_tokens')
    cached = counts.get('cached_input_tokens')
    if cached is None:
        cached = counts.get('cache_read_input_tokens')
    if cached is None:
        cached = 0
    if not all(type(v) in (int, float) and v >= 0 and v % 1 == 0 for v in (incoming, outgoing, cached)) or cached > incoming:
        return None
    return {'input': incoming - cached, 'output': outgoing, 'cache_read': cached, 'cache_create': 0}

def rollout_usage(session):
    # Exact thread only, with the same root overrides as chain/codex.mjs.
    if not isinstance(session, str) or not re.fullmatch(r'[0-9a-fA-F-]{36}', session):
        return None, 'usage_export_unavailable'
    root = os.environ.get('OPS_CODEX_SESSIONS') or os.path.join(
        os.environ.get('CODEX_HOME') or os.path.join(os.environ['HOME'], '.codex'), 'sessions')
    for directory, _, names in os.walk(root):
        for name in names:
            if not name.endswith('-' + session + '.jsonl'):
                continue
            tokens = None
            try:
                with open(os.path.join(directory, name), encoding='utf-8') as rollout:
                    for line in rollout:
                        try:
                            event = json.loads(line)
                        except ValueError:
                            continue # partial tail must not discard earlier counts
                        if not isinstance(event, dict) or event.get('type') != 'event_msg':
                            continue
                        payload = event.get('payload')
                        if not isinstance(payload, dict) or payload.get('type') != 'token_count':
                            continue
                        info = payload.get('info')
                        counts = codex_tokens(info.get('total_token_usage')) if isinstance(info, dict) else None
                        if counts is not None:
                            tokens = counts # cumulative snapshots, never sum them
            except (OSError, UnicodeError):
                pass # absent/unreadable usage must not lose the notification
            return tokens, name if tokens is not None else 'usage_export_unavailable'
    return None, 'usage_export_unavailable'

p = json.loads(os.environ["PAYLOAD"])
if isinstance(p, dict) and p.get("type") == "agent-turn-complete":
    cwd = p.get("cwd") or ""
    branch = None
    try:
        branch = subprocess.run(["git", "-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"], capture_output=True, text=True, timeout=5).stdout.strip() or None
    except Exception:
        pass
    msgs = p.get("input-messages") or []
    first = (msgs[0] if msgs else "") or ""
    tokens, usage_export = rollout_usage(p.get('thread-id'))
    rec = {"engine": "codex", "session_id": p.get("thread-id"), "turn_id": p.get("turn-id"),
           "start": None, "end": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "cwd": cwd, "branch": branch, "first_prompt": first, "turns": 1,
           "tool_calls": None, "tokens": tokens, "usage_export": usage_export}
    append_record(os.environ["LOG"], rec)
PY
fi
if [ ${#CHAIN[@]} -gt 0 ]; then
  exec "${CHAIN[@]}" "$PAYLOAD"
fi
exit 0
